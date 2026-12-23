import type { Rational } from "@ve/schema";
import { resolveTimedTextStyle, timedTextTracks, type TimedTextSource, type TimedTextTrack } from "./timedText.js";

/** Use kind, trackId and id together for navigation. */
export type TranscriptEntry = Readonly<{
  id: string;
  start: number;
  end: number;
  text: string;
  color?: string;
  unsupportedStyle?: true;
} & (
  | { kind: "title"; trackId: string; locked: boolean }
  | { kind: "dialogue"; trackId: string; locked: boolean; speakerName?: string; startOffset?: number; endOffset?: number }
)>;

/** Project confirmed entries only. Filter or style the result in the caller. */
export function buildTranscript(project: TimedTextSource): readonly TranscriptEntry[] {
  return transcriptFromTracks(timedTextTracks(project));
}

export function transcriptFromTracks(tracks: readonly TimedTextTrack[]): readonly TranscriptEntry[] {
  const order = { title: new Map<string, number>(), dialogue: new Map<string, number>() };
  const entries: TranscriptEntry[] = [];
  for (const track of tracks) {
    const { kind, id: trackId, locked } = track;
    order[kind].set(trackId, track.order);
    for (const clip of track.clips) {
      const { id, text, start, end, speakerName, startOffset, endOffset } = clip;
      const common = { trackId, locked, id, text, start, end };
      const appearance = kind === "dialogue" && (track.style || clip.style)
        ? resolveTimedTextStyle({}, track.style, clip.style) : undefined;
      entries.push(kind === "title" ? { kind, ...common } : {
        kind, ...common,
        ...(appearance?.color && { color: appearance.color }),
        ...(appearance && Object.keys(appearance).some(key => key !== "color") && { unsupportedStyle: true as const }),
        ...(speakerName && { speakerName }),
        ...(startOffset !== undefined && { startOffset }),
        ...(endOffset !== undefined && { endOffset }),
      });
    }
  }
  // At equal starts follow title row order, then dialogue row order.
  const rowOrder = (a: TranscriptEntry, b: TranscriptEntry) => {
    if (a.kind !== b.kind) return a.kind === "title" ? -1 : 1;
    if (a.trackId === b.trackId) return 0;
    return order[a.kind].get(a.trackId)! - order[b.kind].get(b.trackId)!;
  };
  const offset = (entry: TranscriptEntry) => entry.kind === "dialogue" ? entry.startOffset ?? 0 : 0;
  return entries.sort((a, b) => a.start - b.start || offset(a) - offset(b) || rowOrder(a, b)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

type DialogueEntry = Extract<TranscriptEntry, { kind: "dialogue" }>;

/** Chronological spans and minimum must use the same time unit. */
export function overlappingCueIds(spans: readonly { entry: { id: string }; start: bigint; end: bigint }[], minimum: bigint) {
  const marked = new Set<string>();
  let longest: typeof spans[number] | undefined;
  // Earlier eligible spans still covering this start already overlap one another.
  // Marking the furthest end suffices even for deeply nested intervals.
  for (const span of spans) {
    if (span.end - span.start < minimum) continue;
    if (longest && longest.end > span.start && longest.end - span.start >= minimum) {
      marked.add(longest.entry.id);
      marked.add(span.entry.id);
    }
    if (!longest || longest.end < span.end) longest = span;
  }
  return marked;
}

/** Validated project cues have unique IDs across rows. Keep exact ticks until display. */
export function analyzeDialogueOverlaps(entries: readonly DialogueEntry[], fps: Rational, minimumMs: number) {
  const unit = 1000n * BigInt(fps.den);
  const rate = BigInt(fps.num);
  const spans = entries.map(entry => ({
    entry,
    start: BigInt(entry.start) * unit + BigInt(entry.startOffset ?? 0),
    end: BigInt(entry.end) * unit + BigInt(entry.endOffset ?? 0),
  })).sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : 0);
  const marked = overlappingCueIds(spans, BigInt(minimumMs) * rate);
  // Only materialize pairs for the selected cue, including sub-threshold matches.
  function details(id: string) {
    const selected = spans.find(span => span.entry.id === id);
    const matches: { entry: DialogueEntry; milliseconds: number }[] = [];
    if (!selected) return matches;
    for (const span of spans) {
      if (span.start >= selected.end) break;
      if (span === selected || span.end <= selected.start) continue;
      const duration = (span.end < selected.end ? span.end : selected.end)
        - (span.start > selected.start ? span.start : selected.start);
      matches.push({ entry: span.entry, milliseconds: Number(duration) / fps.num });
    }
    return matches;
  }
  return { marked, details };
}
