import { dialogueRows, type SingleLaneProject, type StoredProject } from "@ve/schema";

/** Use kind, trackId and id together for navigation. */
export type TranscriptEntry = Readonly<{
  id: string;
  start: number;
  end: number;
  text: string;
} & (
  | { kind: "title"; trackId: string; locked: boolean }
  | { kind: "dialogue"; trackId: string; locked: boolean }
)>;

/** Project confirmed entries only. Filter or style the result in the caller. */
export function buildTranscript(project: Pick<SingleLaneProject, "textTracks" | "captionCues"> |
  Pick<StoredProject, "textTracks" | "dialogueTracks">): readonly TranscriptEntry[] {
  const rows = dialogueRows(project);
  const order = {
    title: new Map(project.textTracks.map(track => [track.id, track.order])),
    dialogue: new Map(rows.map(track => [track.id, track.order])),
  };
  const entries: TranscriptEntry[] = [];
  for (const track of project.textTracks) {
    for (const clip of track.clips) {
      entries.push({
        kind: "title", trackId: track.id, locked: track.locked, id: clip.id,
        start: clip.timelineStart, end: clip.timelineStart + clip.durationFrames, text: clip.text,
      });
    }
  }
  for (const track of rows) {
    for (const cue of track.cues) {
      entries.push({
        kind: "dialogue", trackId: track.id, locked: track.locked, id: cue.id,
        start: cue.start, end: cue.end, text: cue.text,
      });
    }
  }
  // At equal starts follow title row order, then dialogue row order.
  const rowOrder = (a: TranscriptEntry, b: TranscriptEntry) => {
    if (a.kind !== b.kind) return a.kind === "title" ? -1 : 1;
    if (a.trackId === b.trackId) return 0;
    return order[a.kind].get(a.trackId)! - order[b.kind].get(b.trackId)!;
  };
  return entries.sort((a, b) => a.start - b.start || rowOrder(a, b)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
