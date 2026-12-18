import { describe, expect, it } from "vitest";
import type { TextClip, TextTrack } from "@ve/schema";
import { analyzeDialogueOverlaps, buildTranscript } from "./transcript.js";

const clip: TextClip = {
  id: "shared", text: "Title", timelineStart: 10, durationFrames: 20, width: 0.8,
  style: { fontFamily: "Arial", fontSize: 32, color: "#ffffff", bold: true, italic: false, align: "center" },
  transform: { x: 0.5, y: 0.5, scale: 1, opacity: 1 },
};
const track: TextTrack = { id: "t", name: "Titles", order: 4, visible: false, locked: true, clips: [clip] };
const cue = { id: "shared", start: 10, end: 18, text: "Jo: Hi\nSam: Hello" };

describe("Dialogue overlap analysis", () => {
  const fps = { num: 30, den: 1 };
  const line = (id: string, start: number, end: number) => ({
    kind: "dialogue" as const, trackId: "row", locked: false, text: id, id, start, end,
  });
  it("marks identical and nested spans across locks without linking neighbors that only touch", () => {
    const entries = [line("inner", 3, 6), line("later", 6, 9), line("outer", 0, 10),
      { ...line("same", 3, 6), locked: true, trackId: "other" }, line("adjacent", 10, 20)];
    const before = entries.map(entry => ({ ...entry }));
    const result = analyzeDialogueOverlaps(entries, fps, 100);
    expect(result.marked).toEqual(new Set(["inner", "same", "outer", "later"]));
    expect(result.details("inner").map(m => m.entry.id)).toEqual(["outer", "same"]);
    expect(result.details("adjacent")).toEqual([]);
    expect(entries).toEqual(before);
  });
  it.each([-30, 0, 30, 2999, 3000])("uses exact signed offsets at the threshold (%i ticks)", ticks => {
    const frames = Math.round(ticks / 1000);
    const residual = ticks - frames * 1000;
    const result = analyzeDialogueOverlaps([
      { ...line("a", 0, 30 + frames), ...(residual && { endOffset: residual }) },
      line("b", 30, 40),
    ], fps, 100);
    expect(result.marked.size).toBe(ticks >= 3000 ? 2 : 0);
    expect(result.details("a").map(m => m.milliseconds)).toEqual(ticks > 0 ? [ticks / 30] : []);
  });
  it("orders same-frame starts by their original timing and detects a one millisecond overlap", () => {
    const entries = buildTranscript({ textTracks: [], speakers: [], dialogueTracks: [{
      id: "r", name: "Dialogue", order: 0, locked: false, burn: true, srt: true,
      cues: [{ ...cue, id: "a" }, { ...cue, id: "z", startOffset: -30000, end: 10, endOffset: 30000 }],
    }] }).filter(entry => entry.kind === "dialogue");
    expect(entries.map(e => e.id)).toEqual(["z", "a"]);
    const result = analyzeDialogueOverlaps(entries, { num: 30000, den: 1001 }, 100);
    expect(result.details("a")[0]?.milliseconds).toBe(1);
    expect(result.marked.size).toBe(0);
  });
});

describe("chronological transcript", () => {
  it("adds no placeholder rows to an empty project", () => {
    expect(buildTranscript({ textTracks: [], captionCues: [] })).toEqual([]);
  });

  it("preserves simultaneous entries, hidden locked titles and IDs shared across kinds", () => {
    const project = { textTracks: [track], captionCues: [cue] };
    const before = JSON.stringify(project);
    expect(buildTranscript(project)).toEqual([
      { kind: "title", trackId: "t", locked: true, id: "shared", start: 10, end: 30, text: "Title" },
      { kind: "dialogue", trackId: "legacy-dialogue", locked: false, ...cue },
    ]);
    expect(JSON.stringify(project)).toBe(before);
  });

  it("orders by start then row without changing source order or depending on names", () => {
    const first = { ...track, id: "first", order: 0, clips: [{ ...clip, id: "z" }] };
    const project = { textTracks: [track, first], captionCues: [cue, { ...cue, id: "early", start: 0, end: 10 }] };
    const before = JSON.stringify(project);
    const entries = buildTranscript(project);
    expect(entries.map(item => item.trackId)).toEqual(["legacy-dialogue", "first", "t", "legacy-dialogue"]);
    expect(entries.map(item => item.id)).toEqual(["early", "z", "shared", "shared"]);
    expect(JSON.stringify(project)).toBe(before);
  });

  it("keeps overlapping input intact in the projection without assigning speakers", () => {
    const nested = { id: "a", start: 10, end: 12, text: "Reply" };
    const entries = buildTranscript({ textTracks: [], captionCues: [cue, nested] });
    expect(entries).toMatchObject([nested, cue]);
    expect(entries[0]).not.toBe(nested);
  });
});
