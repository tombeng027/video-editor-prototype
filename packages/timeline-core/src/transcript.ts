import type { Project } from "@ve/schema";

/** The legacy caption lane has no stored track ID or lock. */
export type TranscriptEntry = Readonly<{
  id: string;
  start: number;
  end: number;
  text: string;
} & (
  | { kind: "title"; trackId: string; locked: boolean }
  | { kind: "dialogue"; trackId: null; locked: false }
)>;

/** Project confirmed entries only. Filter or style the result in the caller. */
export function buildTranscript(project: Pick<Project, "textTracks" | "captionCues">): readonly TranscriptEntry[] {
  const order = new Map(project.textTracks.map(track => [track.id, track.order]));
  const entries: TranscriptEntry[] = [];
  for (const track of project.textTracks) {
    for (const clip of track.clips) {
      entries.push({
        kind: "title", trackId: track.id, locked: track.locked, id: clip.id,
        start: clip.timelineStart, end: clip.timelineStart + clip.durationFrames, text: clip.text,
      });
    }
  }
  for (const cue of project.captionCues) {
    entries.push({
      kind: "dialogue", trackId: null, locked: false, id: cue.id,
      start: cue.start, end: cue.end, text: cue.text,
    });
  }
  // At equal starts follow Text row order, then the single caption lane.
  const rowOrder = (a: TranscriptEntry, b: TranscriptEntry) => {
    if (a.trackId === b.trackId) return 0;
    if (a.trackId === null) return 1;
    if (b.trackId === null) return -1;
    return order.get(a.trackId)! - order.get(b.trackId)!;
  };
  return entries.sort((a, b) => a.start - b.start || rowOrder(a, b)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
