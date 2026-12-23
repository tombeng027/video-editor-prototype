import { link, open as openFile, rm, stat } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { ExportSettingsSchema, resolveExportSettings, type ExportSettings, type ResolvedExportSettings,
  type ExportState, type OfflineAsset, type Project } from "@ve/schema";
import type { DeliveryReview } from "./deliveryReview.js";
import { dialogueStream } from "./dialogueStream.js";
import { buildMediaPlan, serializePlannedSrt, assetDurationInProjectFrames, buildRenderPlan, framesToSeconds, planAssetIds } from "@ve/timeline-core";
import type { EngineConfig } from "./config.js";
import { buildExportCommand, ExportPlanError, type ExportAsset } from "./exportArgs.js";
import { runFfmpeg, type FfmpegRun } from "./ffmpegRun.js";
import { resolveAssetPath } from "./importer.js";
import { probeFile, type MediaInfo } from "./media.js";
import { SessionError, type ProjectSession } from "./session.js";
import { reportDiagnostic } from "./diagnostics.js";
import { captionAss } from "./captionAss.js";

export type ExportRunner = (input: FfmpegRun) => Promise<void>;
export type ExportFileRemover = typeof rm;
/** Facts read from the finished output, before publication. */
export type DurationProbe = (file: string) => Promise<Pick<MediaInfo, "durationSeconds" | "width" | "height" | "fps" | "videoCodec" | "audioCodec">>;

class ExportDurationError extends Error {}
class ExportSettingsMismatchError extends Error {}

export class ExportError extends Error {
  constructor(
    readonly code: "EMPTY_TIMELINE" | "OFFLINE_MEDIA" | "EXPORT_BUSY" | "TOO_MANY_CUTS" | "MISSING_ASSET" | "EXPORT_CANCELLED" | "INVALID_EXPORT_SETTINGS",
    message: string,
  ) {
    super(message);
  }
}

const isFile = (p: string) => stat(p).then((s) => s.isFile(), () => false);

/** Assets whose original file can no longer be found (K7). */
export async function findOfflineAssets(folder: string, project: Project): Promise<OfflineAsset[]> {
  const offline: OfflineAsset[] = [];
  for (const asset of project.assets) {
    const file = resolveAssetPath(folder, asset);
    if (!(await isFile(file))) offline.push({ assetId: asset.id, name: asset.name, path: file });
  }
  return offline;
}

export function exportFileName(projectName: string, now: Date): string {
  const safe = projectName.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "export";
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `${safe}-${stamp}.mp4`;
}

/** A finished file may differ from the plan by a couple of frames (container rounding) but not more. */
export function durationMatches(actualSeconds: number, expectedSeconds: number, frameSeconds: number): boolean {
  return Math.abs(actualSeconds - expectedSeconds) <= Math.max(0.1, frameSeconds * 2);
}

/** Runs one export at a time for the open project. */
export class Exporter {
  private current: ExportState = { state: "idle", percent: 0 };
  private active: AbortController | null = null;
  private done: Promise<void> = Promise.resolve();
  private epoch = 0;

  constructor(
    private readonly session: ProjectSession,
    private readonly config: EngineConfig,
    private readonly runner: ExportRunner = runFfmpeg,
    private readonly probeDuration: DurationProbe = (file) => probeFile(config.ffprobePath, file),
    private readonly now: () => Date = () => new Date(),
    private readonly removeFile: ExportFileRemover = rm,
  ) {}

  get state(): ExportState {
    return this.current;
  }

  private report(state: ExportState, attemptId?: string) {
    this.current = { ...state, ...(this.current.settings ? { settings: this.current.settings } : {}),
      ...(attemptId ? { attemptId } : {}) };
  }

  /** Resolves when the running export (if any) has settled. */
  settled(): Promise<void> {
    return this.done;
  }

  /** Validates, then starts in the background; throws `ExportError` when export cannot begin. */
  start(attemptId?: string, requestedSettings?: ExportSettings, reviewed?: ReturnType<DeliveryReview["consume"]>): Promise<ExportState> {
    const open = this.session.open;
    if (!open) return Promise.reject(new SessionError("NO_PROJECT", "No project is open."));
    const advanced = "dialogueTracks" in open.project;
    if ((advanced && !reviewed) || (reviewed && reviewed.project !== open.project)) return Promise.reject(new ExportError("INVALID_EXPORT_SETTINGS",
      "Review the current project before exporting advanced dialogue."));
    if (this.active) return Promise.reject(new ExportError("EXPORT_BUSY", "An export is already running or settling."));
    const parsed = ExportSettingsSchema.safeParse(requestedSettings === undefined ? {} : requestedSettings);
    if (!parsed.success) return Promise.reject(new ExportError("INVALID_EXPORT_SETTINGS", "Choose supported export frame rate, resolution and quality settings."));
    const settings = resolveExportSettings(open.project.settings, parsed.data);

    const video = !reviewed || !!reviewed.plan.video;
    const burned = reviewed?.plan.video?.burned;
    const plan = advanced ? buildMediaPlan(open.project, burned?.length ? reviewed?.plan.video?.totalFrames : 0)
      : buildRenderPlan(open.project, burned ? !!burned.length : settings.burnCaptions);
    if (video && plan.segments.length === 0) return Promise.reject(new ExportError("EMPTY_TIMELINE", "The timeline is empty. Add a clip before exporting."));

    const outFile = path.join(open.folder, "exports", exportFileName(open.project.name, this.now()).replace(/\.mp4$/, `-${randomUUID()}.mp4`));
    const part = `${outFile}.part`;
    const subtitles = reviewed ? serializePlannedSrt(reviewed.plan, reviewed).map(({ content }, index) => ({
      content, file: outFile.slice(0, -4) + (reviewed.draft.srt === "per-track" ? "-" + (index + 1) : "") + ".srt",
    })) : [];
    let stream: Awaited<ReturnType<typeof dialogueStream>> | undefined;
    const captionFile = plan.captionCues?.length || plan.textClips?.length ? `${part}.ass` : undefined;
    const graphFile = `${part}.ffgraph`;
    const renderFiles: string[] = [];
    const controller = new AbortController();
    const epoch = this.epoch;
    const version = this.session.version;
    this.active = controller;
    this.current = { state: "running", percent: 0, settings, ...(attemptId ? { attemptId } : {}) };
    const assertCurrent = () => {
      if (controller.signal.aborted || epoch !== this.epoch) {
        throw new ExportError("EXPORT_CANCELLED", "Export was cancelled before completion.");
      }
      this.session.assertVersion(version);
    };
    const writeRenderFile = async (file: string, content: string) => {
      const handle = await openFile(file, "wx");
      renderFiles.push(file);
      try {
        await handle.writeFile(content);
      } finally {
        await handle.close();
      }
      assertCurrent();
    };
    const publishSubtitles = async () => {
      for (const { file, content } of subtitles) {
        assertCurrent();
        const temporary = file + ".part";
        await writeRenderFile(temporary, content);
        await link(temporary, file);
        renderFiles.push(file);
        await this.removeFile(temporary);
        renderFiles.splice(renderFiles.indexOf(temporary), 1);
        assertCurrent();
      }
      return subtitles.map(item => item.file);
    };
    return new Promise<ExportState>((resolve, reject) => {
      this.done = (async () => {
        try {
          if (!video) {
            resolve(this.current);
            const paths = await publishSubtitles();
            assertCurrent();
            this.report({ state: "done", percent: 100, outputPath: paths[0], outputPaths: paths }, attemptId);
            return;
          }
          const used = new Set(planAssetIds(plan));
          const offline = (await findOfflineAssets(open.folder, open.project)).filter((a) => used.has(a.assetId));
          assertCurrent();
          if (offline.length) {
            throw new ExportError("OFFLINE_MEDIA", `These source files are missing: ${offline.map((a) => `${a.name} (${a.path})`).join("; ")}. Restore them and try again.`);
          }
          const assets = new Map<string, ExportAsset>(
            open.project.assets.map((a) => [
              a.id,
              {
                path: resolveAssetPath(open.folder, a),
                hasAudio: a.hasAudio,
                kind: a.kind === "image" ? "image" : "video",
                durationFrames: assetDurationInProjectFrames(a, open.project.settings.fps),
              },
            ]),
          );
          if (advanced && reviewed && burned?.length) {
            resolve(this.current);
            stream = await dialogueStream(reviewed.plan, controller.signal, assertCurrent);
            assertCurrent();
          }
          const { args, filterGraph } = buildExportCommand(plan, assets, part, settings,
            captionFile && path.basename(captionFile), graphFile, stream?.rect);
          if (captionFile) await writeRenderFile(captionFile, captionAss(plan.captionCues ?? [], plan.width, plan.height, plan.textClips));
          if (filterGraph) await writeRenderFile(graphFile, filterGraph);
          resolve(this.current);
          await this.execute({
            frames: stream?.frames, publishSubtitles,
            args, part, outFile, controller, epoch, assertCurrent, attemptId, settings, renderFiles,
            expectedSeconds: framesToSeconds(plan.totalFrames, plan.fps),
            frameSeconds: settings.fps.den / settings.fps.num,
          });
        } catch (error) {
          const failure = error instanceof ExportPlanError ? new ExportError(error.code, error.message) : error;
          let cleanupFailed = false;
          let cleanupDiagnosticId: string | undefined;
          for (const file of renderFiles) {
            try { await this.removeFile(file, { force: true }); }
            catch (cleanupError) {
              cleanupFailed = true;
              cleanupDiagnosticId = reportDiagnostic("BACKGROUND_JOB_FAILED", cleanupError, { route: "export render file cleanup" });
            }
          }
          if (epoch === this.epoch) {
            const diagnosticId = cleanupDiagnosticId ?? (controller.signal.aborted || failure instanceof ExportError || failure instanceof SessionError
              ? undefined
              : reportDiagnostic("BACKGROUND_JOB_FAILED", failure, { method: "POST", route: "/project/export" }));
            this.report(controller.signal.aborted && !cleanupFailed
              ? { state: "cancelled", percent: 0 }
              : {
                state: "failed",
                percent: 0,
                code: cleanupFailed ? "EXPORT_CLEANUP_FAILED" : "EXPORT_FAILED",
                message: cleanupFailed ? "Temporary rendering file cleanup failed. Check engine diagnostics."
                  : failure instanceof Error ? failure.message : "Export failed.",
                ...(diagnosticId ? { diagnosticId } : {}),
              }, attemptId);
          }
          reject(failure);
        } finally {
          stream?.close();
          if (this.active === controller) this.active = null;
        }
      })();
    });
  }

  cancel(): ExportState {
    this.active?.abort();
    return this.current;
  }

  private async execute(job: {
    frames?: AsyncIterable<Uint8Array>;
    publishSubtitles: () => Promise<string[]>;
    settings: ResolvedExportSettings;
    renderFiles: string[];
    attemptId?: string;
    args: string[];
    part: string;
    outFile: string;
    controller: AbortController;
    epoch: number;
    assertCurrent: () => void;
    expectedSeconds: number;
    frameSeconds: number;
  }): Promise<void> {
    const epoch = job.epoch;
    let published = false;
    let last = -1;
    try {
      await this.runner({
        ffmpegPath: this.config.ffmpegPath,
        args: job.args, frames: job.frames,
        ...(job.renderFiles.length ? { cwd: path.dirname(job.part) } : {}),
        durationSeconds: job.expectedSeconds,
        signal: job.controller.signal,
        onProgress: (fraction) => {
          const percent = Math.min(99, Math.floor(fraction * 100));
          if (percent !== last && epoch === this.epoch && !job.controller.signal.aborted) {
            last = percent;
            this.report({ state: "running", percent }, job.attemptId);
          }
        },
      });
      job.assertCurrent();
      while (job.renderFiles.length) {
        await this.removeFile(job.renderFiles.at(-1)!, { force: true });
        job.renderFiles.pop();
      }
      job.assertCurrent();
      const actual = await this.probeDuration(job.part);
      job.assertCurrent();
      if (!durationMatches(actual.durationSeconds, job.expectedSeconds, job.frameSeconds)) {
        throw new ExportDurationError(
          `The exported file is ${actual.durationSeconds.toFixed(2)}s long but the timeline is ${job.expectedSeconds.toFixed(2)}s. The file was discarded.`,
        );
      }
      if (actual.width !== job.settings.width || actual.height !== job.settings.height ||
        actual.videoCodec !== "h264" || actual.audioCodec !== "aac" || !actual.fps ||
        actual.fps.num * job.settings.fps.den !== job.settings.fps.num * actual.fps.den) {
        throw new ExportSettingsMismatchError("The rendered codec, dimensions or frame rate did not match the requested export settings. The file was discarded.");
      }
      // Linking publishes without replacing an existing output; both paths are on the same volume.
      const paths = await job.publishSubtitles();
      job.assertCurrent();
      await link(job.part, job.outFile);
      published = true;
      job.assertCurrent();
      await rm(job.part);
      job.assertCurrent();
      this.report({ state: "done", percent: 100, outputPath: job.outFile,
        ...(paths.length ? { outputPaths: [job.outFile, ...paths] } : {}) }, job.attemptId);
    } catch (e) {
      const cleanupErrors: unknown[] = [];
      for (const file of [...(published ? [job.part, job.outFile] : [job.part]), ...job.renderFiles]) {
        try { await this.removeFile(file, { force: true }); }
        catch (error) { cleanupErrors.push(error); }
      }
      if (cleanupErrors.length) {
        const diagnosticId = reportDiagnostic("BACKGROUND_JOB_FAILED", cleanupErrors[0], { route: "export cleanup" });
        if (epoch === this.epoch) this.report({
          state: "failed",
          percent: 0,
          code: "EXPORT_CLEANUP_FAILED",
          message: "Export cleanup failed. Check engine diagnostics using the diagnostic ID.",
          diagnosticId,
        }, job.attemptId);
      } else if (epoch === this.epoch) {
        const diagnosticId = job.controller.signal.aborted || e instanceof ExportError || e instanceof SessionError
          ? undefined
          : reportDiagnostic("BACKGROUND_JOB_FAILED", e, { method: "POST", route: "/project/export" });
        this.report(job.controller.signal.aborted
          ? { state: "cancelled", percent: 0 }
          : {
            state: "failed",
            percent: 0,
            code: e instanceof ExportDurationError ? "EXPORT_DURATION_MISMATCH"
              : e instanceof ExportSettingsMismatchError ? "EXPORT_SETTINGS_MISMATCH" : "EXPORT_FAILED",
            message: e instanceof Error ? e.message : "Export failed.",
            ...(diagnosticId ? { diagnosticId } : {}),
          }, job.attemptId);
      }
    }
  }

  /** Cancels any export and forgets its result; used when the project changes. */
  reset() {
    this.epoch++;
    this.active?.abort();
    this.current = { state: "idle", percent: 0 };
  }
}
