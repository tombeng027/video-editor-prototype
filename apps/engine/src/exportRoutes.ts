import type { FastifyInstance } from "fastify";
import { dialogueRows, type Delivery, ExportReviewDialogSchema, ExportReviewOpenSchema, ExportReviewRequestSchema, ReviewedStartSchema,
  StartExportRequestSchema, type ApiError, type ExportReview, type ExportSettings } from "@ve/schema";
import { OutputReviewError } from "@ve/timeline-core";
import { DeliveryReview, ReviewExpired } from "./deliveryReview.js";
import { ExportError, findOfflineAssets, type Exporter } from "./exporter.js";
import { SessionError, type ProjectSession } from "./session.js";

const apiError = (code: string, message: string): ApiError => ({ error: { code, message } });

const EXPORT_STATUS = {
  EMPTY_TIMELINE: 422,
  OFFLINE_MEDIA: 422,
  TOO_MANY_CUTS: 422,
  MISSING_ASSET: 422,
  EXPORT_BUSY: 409,
  EXPORT_CANCELLED: 409,
  INVALID_EXPORT_SETTINGS: 422,
} as const;

export function registerExportRoutes(
  app: FastifyInstance,
  session: ProjectSession,
  exporter: Exporter,
  checkOfflineAssets: typeof findOfflineAssets = findOfflineAssets,
) {
  // K7: report source files that are gone so the UI can flag them and export can refuse.
  app.get("/project/media-status", async (_req, reply) => {
    const open = session.open;
    if (!open) return reply.code(409).send(apiError("NO_PROJECT", "No project is open."));
    const version = session.version;
    const offline = await checkOfflineAssets(open.folder, open.project);
    try {
      session.assertVersion(version);
    } catch (error) {
      if (error instanceof SessionError) return reply.code(409).send(apiError(error.code, error.message));
      throw error;
    }
    const current = session.open;
    if (!current || current.project.id !== open.project.id || current.folder !== open.folder ||
      current.project.updatedAt !== open.project.updatedAt) {
      return reply.code(409).send(apiError("PROJECT_CHANGED", "Project media changed while its status was being checked. Refresh media status."));
    }
    return { projectId: open.project.id, offline };
  });

  app.get("/project/export", async () => exporter.state);

  const guard = new DeliveryReview(session);
  const draft = (settings: ExportSettings, delivery?: Delivery) => ({ video: true, srt: "off" as const, ...delivery, settings });
  let issued = 0, opened = 0, generation = -1;
  const expired = () => apiError("REVIEW_REQUIRED", "Review the current project and settings again.");
  const invalid = () => apiError("INVALID_REQUEST", "Invalid export review request.");
  // Allocating a ticket cannot invalidate another dialog. Only a mounted
  // client proceeds to open, and an older open cannot replace a newer one.
  app.post("/project/export/ticket", async () => ({ generation: session.version, sequence: ++issued }));
  app.post("/project/export/open", async (req, reply) => {
    const parsed = ExportReviewOpenSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send(invalid());
    const input = parsed.data;
    try {
      return await session.withConfirmedExport((project, folder) => {
        if (input.generation !== session.version || input.sequence <= opened || input.sequence > issued ||
            project.id !== input.projectId || folder !== input.folder) throw new ReviewExpired();
        opened = input.sequence;
        generation = input.generation;
        return { dialogId: guard.reopen() };
      });
    } catch (error) {
      if (error instanceof SessionError || error instanceof ReviewExpired) return reply.code(409).send(expired());
      throw error;
    }
  });
  app.post("/project/export/close", async (req, reply) => {
    const parsed = ExportReviewDialogSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send(invalid());
    guard.close(parsed.data.dialogId);
    return parsed.data;
  });
  app.post("/project/export/review", async (req, reply) => {
    const parsed = ExportReviewRequestSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send(invalid());
    const { dialogId, revision, settings } = parsed.data;
    try {
      return await session.withConfirmedExport((project): ExportReview => {
        if (generation !== session.version) throw new ReviewExpired();
        const { plan, token } = guard.review(dialogId, revision, draft(settings, parsed.data.delivery));
        const video = plan.video;
        const errors = new Set(plan.issues.filter(i => i.severity === "error").map(i => String(i.code)));
        if (video?.burned.some(entry => entry.styled)) errors.add("CUSTOM_STYLE");
        if ("dialogueTracks" in project && video?.burned.length && !process.connected) errors.add("DESKTOP_REQUIRED");
        const warnings = [...new Set(plan.issues.filter(i => i.severity === "warning" && i.code !== "FRAME_RATE_LOSS").map(i => i.code))];
        const files = plan.subtitles.map(({ track, entries }) => ({
          name: track ? (track.kind === "title" ? project.textTracks : dialogueRows(project))
            .find(row => row.id === track.trackId)?.name ?? track.trackId : "Combined",
          count: entries.length,
        }));
        const loss = plan.issues.find(issue => issue.code === "FRAME_RATE_LOSS");
        const ids = new Set(loss?.entries.map(entry => entry.id));
        return { dialogId, revision, token, totalFrames: video?.totalFrames ?? 0, outputFps: video?.outputFps ?? project.settings.fps,
          captionCount: video?.burned.length ?? 0,
          missed: (video?.burned ?? []).filter(cue => ids.has(cue.id)).map(({ id, start }) => ({ id, start })),
          blocked: errors.size > 0, files, warnings, errors: [...errors] };
      });
    } catch (error) {
      if (error instanceof SessionError || error instanceof ReviewExpired) return reply.code(409).send(expired());
      throw error;
    }
  });
  app.post("/project/export/reviewed-start", async (req, reply) => {
    const parsed = ReviewedStartSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send(invalid());
    const { token, action, settings, attemptId } = parsed.data;
    try {
      const { started } = await session.withConfirmedExport(() => {
        const accepted = guard.consume(token, draft(settings, parsed.data.delivery), action);
        // Reserve synchronously, release the session queue before media I/O.
        return { started: exporter.start(attemptId, accepted.draft.settings, accepted) };
      });
      return reply.code(202).send(await started);
    } catch (error) {
      if (error instanceof ReviewExpired || error instanceof OutputReviewError) return reply.code(409).send(expired());
      if (error instanceof ExportError) return reply.code(EXPORT_STATUS[error.code]).send(apiError(error.code, error.message));
      if (error instanceof SessionError) return reply.code(409).send(apiError(error.code, error.message));
      throw error;
    }
  });

  app.post("/project/export", async (req, reply) => {
    const parsed = StartExportRequestSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      const settingsInvalid = parsed.error.issues.some((issue) => issue.path[0] === "settings");
      return reply.code(400).send(apiError(settingsInvalid ? "INVALID_EXPORT_SETTINGS" : "INVALID_REQUEST",
        settingsInvalid ? "Choose supported export frame rate, resolution and quality settings." : "Invalid export attempt."));
    }
    try {
      return reply.code(202).send(await exporter.start(parsed.data.attemptId, parsed.data.settings));
    } catch (e) {
      if (e instanceof ExportError) return reply.code(EXPORT_STATUS[e.code]).send(apiError(e.code, e.message));
      if (e instanceof SessionError) return reply.code(409).send(apiError(e.code, e.message));
      throw e;
    }
  });

  app.post("/project/export/cancel", async () => exporter.cancel());
  return () => guard.close(guard.dialogId);
}
