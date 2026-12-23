import { DEFAULT_EXPORT_SETTINGS, hasUnsupportedCaptionControls, resolveExportSettings, type ExportSettings, type Project } from "@ve/schema";
import { convertFrames, framesToSeconds, secondsToFrames } from "./time.js";
import { baseVideoFrames, timelineHasClips } from "./renderPlan.js";
import { transcriptFromTracks } from "./transcript.js";
import { timedTextTracks, type TimedTextTrack } from "./timedText.js";
import { canSerializeSrtText, dialogueMilliseconds, formatSrtTime, serializeSrtEntries } from "./srt.js";
import { dialogueGeometry, dialogueSurfaceSize, planSubtitleStack, subtitleBoundaries } from "./subtitleStack.js";

type TrackRef = { kind: "title" | "dialogue"; trackId: string };
type EntryRef = TrackRef & { id: string };
export type SubtitleOutputChoices = {
  video: boolean;
  burnCaptions: boolean;
  frameRate?: ExportSettings["frameRate"];
  srt: "off" | "combined" | "per-track";
  overrides?: readonly (
    | { kind: "dialogue"; trackId: string; burn?: boolean; srt?: boolean }
    | { kind: "title"; trackId: string; srt: boolean }
  )[];
};

type OutputIssue = {
  severity: "info" | "warning" | "error";
  output: "video" | "srt" | "delivery";
  code: "NO_OUTPUT" | "EMPTY_VIDEO" | "EMPTY_SRT" | "NO_VIDEO_FRAME" | "INVALID_SRT_INTERVAL" |
    "INVALID_SRT_TEXT" | "SRT_OVERLAP" | "INVALID_VIDEO_TEXT";
  entry?: EntryRef;
} | {
  severity: "warning";
  output: "video";
  code: "FRAME_RATE_LOSS";
  entries: EntryRef[];
  message: string;
  entry?: never;
};
type SubtitleFile = {
  track: TrackRef | null;
  entries: (EntryRef & { startTime: string; endTime: string; text: string })[];
};
const key = (row: TrackRef) => JSON.stringify([row.kind, row.trackId]);

/** Resolve per-track preferences before the global MP4, burn-in and SRT switches. */
export function textOutputPreference(row: TimedTextTrack, override?: NonNullable<SubtitleOutputChoices["overrides"]>[number]) {
  if (override && (override.kind !== row.kind || override.trackId !== row.id)) {
    throw new Error("Output selection is stale. Review the tracks again.");
  }
  return {
    burn: row.video === "optional" && ((override?.kind === "dialogue" ? override.burn : undefined) ?? row.burn),
    srt: override?.srt ?? row.srt,
  };
}

/** Internal delivery snapshot. The caller supplies a validated, confirmed project. */
export function planSubtitleOutput(project: Project, choices: SubtitleOutputChoices) {
  const fps = project.settings.fps;
  const outputFps = resolveExportSettings(project.settings, {
    ...DEFAULT_EXPORT_SETTINGS, frameRate: choices.frameRate ?? "project",
  }).fps;
  const issues: OutputIssue[] = [];
  const tracks = new Map<string, ReturnType<typeof textOutputPreference>>();
  const styled = new Set<string>();
  const rows = timedTextTracks(project);
  const overrides = new Map((choices.overrides ?? []).map(override => [key(override), override]));
  if (overrides.size !== (choices.overrides?.length ?? 0)) {
    throw new Error("Output selection is stale or duplicated. Review the tracks again.");
  }
  for (const row of rows) {
    const id = key({ kind: row.kind, trackId: row.id });
    tracks.set(id, textOutputPreference(row, overrides.get(id)));
    overrides.delete(id);
    if (row.video === "optional") {
      for (const clip of row.clips) if (row.style || clip.style) styled.add(clip.id);
    }
  }
  if (overrides.size) throw new Error("Output selection is stale. Review the tracks again.");

  const baseEnd = choices.video ? baseVideoFrames(project) : 0;
  if (choices.video) {
    if (!timelineHasClips(project)) issues.push({ output: "video", severity: "error", code: "EMPTY_VIDEO" });
  } else if (choices.srt === "off") {
    issues.push({ output: "delivery", severity: "error", code: "NO_OUTPUT" });
  }

  const burned: (EntryRef & { start: number; end: number; text: string; styled?: true })[] = [];
  const files = new Map<string, SubtitleFile>();
  const latestEnd = new Map<string, bigint>();
  const overlappingFiles = new Set<string>();
  let totalFrames = baseEnd;
  for (const entry of transcriptFromTracks(rows)) {
    const { kind, trackId, id, text } = entry;
    const ref = { kind, trackId, id };
    const selected = tracks.get(key(ref))!;
    if (choices.video && choices.burnCaptions && selected.burn) {
      if (entry.start === entry.end) {
        issues.push({ output: "video", severity: choices.srt !== "off" && selected.srt ? "info" : "warning", code: "NO_VIDEO_FRAME", entry: ref });
      } else {
        if (hasUnsupportedCaptionControls(text)) {
          issues.push({ output: "video", severity: "error", code: "INVALID_VIDEO_TEXT", entry: ref });
        }
        burned.push({ ...ref, start: entry.start, end: entry.end, text, ...(styled.has(id) ? { styled: true } : {}) });
        totalFrames = Math.max(totalFrames, entry.end);
      }
    }
    if (choices.srt === "off" || !selected.srt) continue;
    const combined = choices.srt === "combined";
    const fileId = combined ? "combined" : key(ref);
    const file: SubtitleFile = files.get(fileId) ?? { track: combined ? null : { kind, trackId }, entries: [] };
    const startOffset = entry.kind === "dialogue" ? entry.startOffset : undefined;
    const endOffset = entry.kind === "dialogue" ? entry.endOffset : undefined;
    const start = dialogueMilliseconds(entry.start, fps, startOffset);
    const end = dialogueMilliseconds(entry.end, fps, endOffset);
    if (start >= end) issues.push({ output: "srt", severity: "error", code: "INVALID_SRT_INTERVAL", entry: ref });
    if (!canSerializeSrtText(text)) {
      issues.push({ output: "srt", severity: "error", code: "INVALID_SRT_TEXT", entry: ref });
    }
    const previous = latestEnd.get(fileId) ?? 0n;
    if (start < previous && !overlappingFiles.has(fileId)) {
      issues.push({ output: "srt", severity: "warning", code: "SRT_OVERLAP", entry: ref });
      overlappingFiles.add(fileId);
    }
    if (end > previous) latestEnd.set(fileId, end);
    file.entries.push({ ...ref, text, startTime: formatSrtTime(start),
      endTime: formatSrtTime(end) });
    files.set(fileId, file);
  }
  if (choices.srt !== "off" && !files.size) issues.push({ output: "srt", severity: "error", code: "EMPTY_SRT" });
  if (burned.length && outputFps.num * fps.den < fps.num * outputFps.den) {
    // Match exportArgs' fps rounding and final trim. The padded last picture
    // can still supply the minimum one output frame on very short timelines.
    const limit = Math.max(1, secondsToFrames(framesToSeconds(totalFrames, fps), outputFps));
    const entries: EntryRef[] = [];
    for (const { start, end, kind, trackId, id } of burned) {
      const after = end === totalFrames ? limit : Math.min(limit, convertFrames(end, fps, outputFps));
      if (convertFrames(start, fps, outputFps) >= after) entries.push({ kind, trackId, id });
    }
    if (entries.length) issues.push({
      severity: "warning", output: "video", code: "FRAME_RATE_LOSS", entries,
      message: `${entries.length} burned-in caption${entries.length === 1 ? "" : "s"} may disappear at this frame rate. Use the project frame rate to keep them or continue with this setting.`,
    });
  }
  return {
    video: choices.video ? {
      fps: { ...fps }, outputFps, width: project.settings.width, height: project.settings.height, totalFrames, burned,
    } : null,
    subtitles: [...files.values()], issues,
  };
}

type OutputPlan = ReturnType<typeof planSubtitleOutput>;

export class OutputReviewError extends Error {}

export function requireReviewedOutput(plan: OutputPlan, options: { acceptWarnings?: boolean }) {
  const error = plan.issues.find(issue => issue.severity === "error");
  if (error) throw new OutputReviewError(`Resolve the export issue before generating files: ${error.code}`);
  if (!options.acceptWarnings && plan.issues.some(issue => issue.severity === "warning")) {
    throw new OutputReviewError("Review and accept the export warnings before generating files.");
  }
}

export type DialogueDeliveryOptions = { maxActiveBytes: number; acceptWarnings?: boolean };

/** Check eligibility before starting any asynchronous measurement work. */
export function reviewedDialogueVideo(plan: OutputPlan, options: DialogueDeliveryOptions) {
  requireReviewedOutput(plan, options);
  if (!plan.video?.burned.length) return null;
  if (plan.video.burned.some(cue => cue.styled)) {
    throw new Error("Custom Dialogue styling is not supported for burn-in.");
  }
  if (!Number.isSafeInteger(options.maxActiveBytes) || options.maxActiveBytes <= 0) {
    throw new RangeError("Invalid Dialogue pixel budget.");
  }
  return plan.video;
}

/** Measurements describe wrapped layout boxes. Charge shadow padding only
 * to the active RGBA budget so it cannot move cues or change wrapping. */
export function prepareDialogueDelivery(
  plan: OutputPlan,
  measure: (cue: Parameters<typeof planSubtitleStack>[0][number],
    area: Readonly<ReturnType<typeof dialogueGeometry>>) => { width: number; height: number },
  options: DialogueDeliveryOptions,
) {
  const video = reviewedDialogueVideo(plan, options);
  if (!video) return null;
  const { width, height, fps, totalFrames, burned } = video;
  const area = Object.freeze(dialogueGeometry({ width, height }));
  const cues = burned.map(cue => Object.freeze({ ...cue }));
  const stack = planSubtitleStack(cues, area, cue => measure(cue, area));
  if (stack.overflow.length) return { ok: false as const, reason: "overflow" as const, overflow: stack.overflow };
  const events = subtitleBoundaries(stack);
  let activeBytes = 0, peakBytes = 0;
  for (const event of events) {
    for (const box of event.remove) activeBytes -= dialogueSurfaceSize(box).bytes;
    for (const box of event.add) {
      activeBytes += dialogueSurfaceSize(box).bytes;
      if (activeBytes > options.maxActiveBytes) {
        return { ok: false as const, reason: "budget" as const, frame: event.frame };
      }
    }
    peakBytes = Math.max(peakBytes, activeBytes);
  }
  return { ok: true as const, area, fps: { ...fps }, totalFrames, events, peakBytes };
}

/** Materialize the whole reviewed set in memory. Naming and publication belong to the engine. */
export function serializePlannedSrt(plan: OutputPlan, options: { acceptWarnings?: boolean } = {}) {
  requireReviewedOutput(plan, options);
  return plan.subtitles.map(({ track, entries }) => {
    if (!entries.length) throw new Error("An empty subtitle track cannot be exported.");
    return { track: track && { ...track }, content: serializeSrtEntries(entries) };
  });
}
