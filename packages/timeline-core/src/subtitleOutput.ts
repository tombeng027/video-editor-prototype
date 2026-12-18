import { dialogueRows, hasUnsupportedCaptionControls, type Project } from "@ve/schema";
import { baseVideoFrames, timelineHasClips } from "./renderPlan.js";
import { canSerializeSrtText, dialogueMilliseconds, formatSrtTime, serializeSrtEntries } from "./srt.js";
import { buildTranscript } from "./transcript.js";
import { dialogueGeometry, dialogueSurfaceSize, planSubtitleStack, subtitleBoundaries } from "./subtitleStack.js";

type TrackRef = { kind: "title" | "dialogue"; trackId: string };
type EntryRef = TrackRef & { id: string };
export type SubtitleOutputChoices = {
  video: boolean;
  burnCaptions: boolean;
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
};
type SubtitleFile = {
  track: TrackRef | null;
  entries: (EntryRef & { startTime: string; endTime: string; text: string })[];
};
const key = (row: TrackRef) => JSON.stringify([row.kind, row.trackId]);

/** Internal delivery snapshot. The caller supplies a validated, confirmed project. */
export function planSubtitleOutput(project: Project, choices: SubtitleOutputChoices) {
  const fps = project.settings.fps;
  const issues: OutputIssue[] = [];
  const tracks = new Map<string, { burn: boolean; srt: boolean }>();
  const styled = new Set<string>();
  for (const row of dialogueRows(project)) {
    tracks.set(key({ kind: "dialogue", trackId: row.id }), { burn: row.burn, srt: row.srt });
    for (const cue of row.cues) {
      if (row.style || cue.style) styled.add(cue.id);
    }
  }
  for (const row of project.textTracks) {
    tracks.set(key({ kind: "title", trackId: row.id }), { burn: false, srt: "srt" in row && row.srt === true });
  }
  const seen = new Set<string>();
  for (const override of choices.overrides ?? []) {
    const id = key(override);
    const track = tracks.get(id);
    if (!track || seen.has(id)) throw new Error("Output selection is stale or duplicated. Review the tracks again.");
    seen.add(id);
    if (override.kind === "dialogue") track.burn = override.burn ?? track.burn;
    track.srt = override.srt ?? track.srt;
  }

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
  for (const entry of buildTranscript(project)) {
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
  return {
    video: choices.video ? {
      fps: { ...fps }, width: project.settings.width, height: project.settings.height, totalFrames, burned,
    } : null,
    subtitles: [...files.values()], issues,
  };
}

type OutputPlan = ReturnType<typeof planSubtitleOutput>;

function requireReviewedOutput(plan: OutputPlan, options: { acceptWarnings?: boolean }) {
  const error = plan.issues.find(issue => issue.severity === "error");
  if (error) throw new Error(`Resolve the export issue before generating files: ${error.code}`);
  if (!options.acceptWarnings && plan.issues.some(issue => issue.severity === "warning")) {
    throw new Error("Review and accept the export warnings before generating files.");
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
