import { captionCuesError, dialogueRows, TrackNameSchema, type CaptionCue, type Project } from "@ve/schema";
import { analyzeSpeakerLabels } from "./speakerLabels.js";
import { dialogueMilliseconds, type DialogueCandidate, type ParsedDialogue } from "./srt.js";
import { overlappingCueIds } from "./transcript.js";

type Interval = Omit<DialogueCandidate, "text">;
const byStart = (a: Interval, b: Interval) => a.start - b.start || (a.startOffset ?? 0) - (b.startOffset ?? 0);
// Validated nearest-frame residuals stay inside a single frame's half-open bounds.
const endsBefore = (a: Interval, b: Interval) => a.end < b.start ||
  (a.end === b.start && (a.endOffset ?? 0) <= (b.startOffset ?? 0));
export type PreviewTrack = {
  id: string;
  name: string;
  locked: boolean;
  occupied: readonly Interval[];
};
export type PreviewDestination =
  | { kind: "new"; id: string; name: string }
  | { kind: "existing"; id: string };

export type PreviewOptions = {
  fileName: string;
  bySpeaker?: boolean;
  tracks?: readonly PreviewTrack[];
  /** Apply to each cue ID in a suggestion to redirect the whole group. */
  overrides?: ReadonlyMap<string, PreviewDestination>;
};

type PreviewRow = {
  destination: PreviewDestination;
  name: string;
  locked: boolean;
  cues: DialogueCandidate[];
  conflicts: { cueId: string; occupied: Interval }[];
};

/** Disposable projection of parsed SRT. Cancel by dropping it. Never a save command. */
export function previewSrtImport(source: readonly CaptionCue[], options: PreviewOptions) {
  const problem = captionCuesError([...source]);
  if (problem) throw new Error(problem);
  return proposeRows(source, options);
}

function proposeRows(source: readonly DialogueCandidate[], options: PreviewOptions) {
  const cues = source.map(cue => ({ ...cue })).sort(byStart);
  if (!cues.length) throw new Error("No cues to preview.");
  const tracks = new Map(options.tracks?.map(track => [track.id, track]));
  if (tracks.size !== (options.tracks?.length ?? 0)) throw new Error("Duplicate track ID.");
  const analysis = analyzeSpeakerLabels(cues);
  const suggested = new Map<string, PreviewDestination>();
  if (options.bySpeaker) {
    for (const group of analysis.suggestions) {
      const destination = { kind: "new", id: "speaker:" + group.label, name: group.label } as const;
      for (const id of group.cueIds) suggested.set(id, destination);
    }
  }
  const fallback: PreviewDestination = options.bySpeaker
    ? { kind: "new", id: "unassigned", name: "Unassigned" }
    : { kind: "new", id: "file", name: options.fileName.replace(/\.srt$/i, "").trim() || "Subtitles" };

  const rows = new Map<string, PreviewRow>();
  let mapped = 0;
  for (const cue of cues) {
    const override = options.overrides?.get(cue.id);
    if (override) mapped++;
    const destination = override ?? suggested.get(cue.id) ?? fallback;
    const key = destination.kind + ":" + destination.id;
    const name = destination.kind === "new" ? destination.name.trim() : tracks.get(destination.id)?.name;
    if (!destination.id.trim() || !name) throw new Error("Missing destination or empty row name.");
    if (!TrackNameSchema.safeParse(name).success) throw new Error("Row names must be at most 80 characters.");
    let row = rows.get(key);
    if (!row) {
      row = { destination: { ...destination }, name, locked: false, cues: [], conflicts: [] };
      rows.set(key, row);
    }
    if (row.name !== name) throw new Error("Conflicting names for one row.");
    row.cues.push(cue);
  }
  if (mapped !== (options.overrides?.size ?? 0)) throw new Error("Mapping refers to a missing cue.");

  // Both lists are chronological. End frames are exclusive, so touching is safe.
  for (const row of rows.values()) {
    if (row.destination.kind === "new") continue;
    const track = tracks.get(row.destination.id)!;
    row.locked = track.locked;
    let first = 0;
    for (const item of [...track.occupied].sort(byStart)) {
      while (first < row.cues.length && endsBefore(row.cues[first]!, item)) first++;
      for (let i = first; i < row.cues.length && !endsBefore(item, row.cues[i]!); i++) {
        const cue = row.cues[i]!;
        if (!endsBefore(cue, item)) row.conflicts.push({ cueId: cue.id, occupied: { ...item } });
      }
    }
  }
  const proposed = [...rows.values()];
  return {
    count: cues.length, start: cues[0]!.start, end: cues.reduce((end, cue) => Math.max(end, cue.end), 0),
    analysis, rows: proposed,
    blocked: proposed.some(row => row.locked || row.conflicts.length > 0),
  };
}

/** Concurrent content on a different row is informational. Only destination conflicts block. */
function concurrentCueIds(incoming: readonly Interval[], existing: Interval[]) {
  existing.sort(byStart);
  let first = 0;
  const ids: string[] = [];
  for (const cue of [...incoming].sort(byStart)) {
    while (first < existing.length && endsBefore(existing[first]!, cue)) first++;
    if (first < existing.length && !endsBefore(cue, existing[first]!)) ids.push(cue.id);
  }
  return ids;
}

/** Review-only. Rebuild against the current snapshot before any future import command. */
export function previewDialogueImport(parsed: Extract<ParsedDialogue, { ok: true }>, project: Project,
  options: Omit<PreviewOptions, "tracks">) {
  const { num, den } = project.settings.fps;
  if (num !== parsed.fps.num || den !== parsed.fps.den) throw new Error("Frame rate changed. Parse the file again.");
  const tracks = dialogueRows(project).map(row => ({
    id: row.id, name: row.name, locked: row.locked,
    occupied: row.cues.map(({ id, start, end, startOffset, endOffset }) => ({ id, start, end, startOffset, endOffset })),
  }));
  const ids = new Set(tracks.flatMap(track => track.occupied.map(cue => cue.id)));
  const proposedMs = (frame: number, offset = 0) => Number(dialogueMilliseconds(frame, parsed.fps, offset));
  const timing = parsed.cues.map(cue => {
    const original = parsed.sourceTimes.get(cue.id);
    if (!original || ids.has(cue.id)) throw new Error("Missing source timing or duplicate Dialogue cue ID.");
    ids.add(cue.id);
    return {
      id: cue.id, ...original, proposedStartMs: proposedMs(cue.start, cue.startOffset),
      proposedEndMs: proposedMs(cue.end, cue.endOffset), srtOnly: cue.start === cue.end,
    };
  }).sort((a, b) => a.startMs - b.startMs);
  if (timing.length !== parsed.sourceTimes.size) throw new Error("Source cues changed. Parse the file again.");
  const proposal = proposeRows(parsed.cues, { ...options, tracks });
  const overlaps = overlappingCueIds(timing.map(entry => ({
    entry, start: BigInt(entry.startMs), end: BigInt(entry.endMs),
  })), 0n);
  const newRows = proposal.rows.filter(row => row.destination.kind === "new").length;
  // A fresh named row is never a replacement for the default single lane.
  const needsNativeRows = "dialogueTracks" in project || newRows > 0 || overlaps.size > 0 ||
    parsed.cues.some(cue => cue.startOffset !== undefined || cue.endOffset !== undefined);
  const titles = project.textTracks.flatMap(row => row.clips.map(clip => ({
    id: clip.id, start: clip.timelineStart, end: clip.timelineStart + clip.durationFrames,
  })));
  return {
    ...proposal,
    reviewOnly: true as const,
    outputWarning: needsNativeRows
      ? "This proposal uses advanced Dialogue rows. Check overlapping cues in Preview and review export choices before delivery."
      : null,
    sourceSpan: { startMs: timing[0]!.startMs, endMs: timing.reduce((end, item) => Math.max(end, item.endMs), 0) },
    timing, overlappingCueIds: [...overlaps],
    concurrentWithDialogue: concurrentCueIds(parsed.cues, tracks.flatMap(track => track.occupied)),
    concurrentWithTitles: concurrentCueIds(parsed.cues, titles),
    timingChanges: timing.filter(t => t.startMs !== t.proposedStartMs || t.endMs !== t.proposedEndMs).length,
    srtOnlyCount: timing.filter(t => t.srtOnly).length,
    impact: {
      newRows, existingRowsReceivingCues: proposal.rows.length - newRows, addedCues: timing.length,
      modifiedEntries: 0, removedEntries: 0,
      preservedDialogue: tracks.reduce((count, row) => count + row.occupied.length, 0),
      preservedTitles: titles.length,
      preservedMediaClips: project.tracks.reduce((count, row) => count + row.clips.length, 0),
    },
  };
}
