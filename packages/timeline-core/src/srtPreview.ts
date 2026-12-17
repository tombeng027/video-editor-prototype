import { captionCuesError, type CaptionCue } from "@ve/schema";
import { analyzeSpeakerLabels } from "./speakerLabels.js";

type Interval = Pick<CaptionCue, "id" | "start" | "end">;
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
  cues: CaptionCue[];
  conflicts: { cueId: string; occupied: Interval }[];
};

/** Disposable projection of parsed SRT. Cancel by dropping it. Never a save command. */
export function previewSrtImport(source: readonly CaptionCue[], options: PreviewOptions) {
  const cues = source.map(cue => ({ ...cue })).sort((a, b) => a.start - b.start);
  const problem = captionCuesError(cues);
  if (problem || !cues.length) throw new Error(problem ?? "No cues to preview.");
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
    for (const item of [...track.occupied].sort((a, b) => a.start - b.start)) {
      while (first < row.cues.length && row.cues[first]!.end <= item.start) first++;
      for (let i = first; i < row.cues.length && row.cues[i]!.start < item.end; i++) {
        row.conflicts.push({ cueId: row.cues[i]!.id, occupied: { id: item.id, start: item.start, end: item.end } });
      }
    }
  }
  const proposed = [...rows.values()];
  return {
    count: cues.length, start: cues[0]!.start, end: cues[cues.length - 1]!.end,
    analysis, rows: proposed,
    blocked: proposed.some(row => row.locked || row.conflicts.length > 0),
  };
}
