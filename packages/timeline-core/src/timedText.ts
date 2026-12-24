import { dialogueRows, type SingleLaneProject, type StoredProject, type TextClip } from "@ve/schema";

export type TimedTextSource = Pick<SingleLaneProject, "textTracks" | "captionCues"> |
  Pick<StoredProject, "textTracks" | "dialogueTracks" | "speakers">;
type Style = StoredProject["dialogueTracks"][number]["style"];

/** Resolve whole effects, never individual shadow/outline fields. Null switches
 * an effect off, while absent (including undefined) inherits the parent value.
 * Keep the saved overrides intact so a reset can reveal the track style. */
export function resolveTimedTextStyle(defaults: NonNullable<Style>, track?: Style, clip?: Style): NonNullable<Style> {
  const resolved = { ...defaults };
  for (const layer of [track, clip]) {
    if (!layer) continue;
    for (const [key, value] of Object.entries(layer)) {
      if (value !== undefined) Object.assign(resolved, { [key]: value });
    }
  }
  return resolved;
}

/** Exclusive end. Equal frame numbers can still span a positive interval via offsets. */
export type TimedTextClip = Readonly<{
  id: string;
  text: string;
  start: number;
  end: number;
  startOffset?: number;
  endOffset?: number;
  speakerId?: string;
  speakerName?: string;
  style?: Style;
  runs?: readonly NonNullable<TextClip["runs"]>[number][];
  transform?: TextClip["transform"];
  width?: number;
}>;

type Interval = Pick<TimedTextClip, "start" | "end" | "startOffset" | "endOffset">;

/** Draft a single interval. Track locks and destination conflicts remain command checks. */
export function retimeText(interval: Interval, operation: "move" | "start" | "end", delta: number): Interval {
  const { start, end, startOffset, endOffset } = interval;
  if (operation === "move") {
    // A negative residual at frame zero would precede the project.
    const shift = Math.max(delta, ((startOffset ?? 0) < 0 ? 1 : 0) - start);
    return { start: start + shift, end: end + shift, startOffset, endOffset };
  }
  // A cue shorter than one frame may expand, but an inward drag cannot invert it.
  const minimum = Math.min(1, end - start);
  if (operation === "start") {
    const next = Math.max(0, Math.min(start + delta, end - minimum));
    return { start: next, end, startOffset: next === start ? startOffset : undefined, endOffset };
  }
  const next = Math.max(start + minimum, end + delta);
  return { start, end: next, startOffset, endOffset: next === end ? endOffset : undefined };
}

export type TimedTextTrack = Readonly<{
  // Keep the storage namespace until existing command and selection IDs are migrated.
  kind: "title" | "dialogue";
  id: string;
  name: string;
  order: number;
  locked: boolean;
  style?: Style;
  video: "visible" | "hidden" | "optional";
  burn: boolean;
  srt: boolean;
  clips: readonly TimedTextClip[];
}>;

/** Read-only projection. Never persist it or infer original timing from display lanes. */
export function timedTextTracks(project: TimedTextSource): readonly TimedTextTrack[] {
  const names = new Map("speakers" in project ? project.speakers.map(s => [s.id, s.name] as const) : []);
  const tracks: TimedTextTrack[] = [];
  for (const row of dialogueRows(project)) {
    tracks.push({
      kind: "dialogue", id: row.id, name: row.name, order: row.order, locked: row.locked,
      style: row.style, video: "optional", burn: row.burn, srt: row.srt,
      clips: row.cues.map(cue => cue.speakerId === undefined ? cue
        : { ...cue, speakerName: names.get(cue.speakerId) }),
    });
  }
  for (const row of project.textTracks) {
    tracks.push({
      kind: "title", id: row.id, name: row.name, order: row.order, locked: row.locked,
      style: "style" in row ? row.style : undefined,
      video: row.visible ? "visible" : "hidden", burn: false, srt: "srt" in row && row.srt === true,
      clips: row.clips.map(({ timelineStart, durationFrames, ...clip }) => ({
        ...clip, start: timelineStart, end: timelineStart + durationFrames,
      })),
    });
  }
  return tracks;
}
