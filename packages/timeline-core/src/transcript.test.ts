import { describe, expect, it } from "vitest";
import type { TextClip, TextTrack } from "@ve/schema";
import { buildTranscript } from "./transcript.js";

const clip: TextClip = {
  id: "shared", text: "Title", timelineStart: 10, durationFrames: 20, width: 0.8,
  style: { fontFamily: "Arial", fontSize: 32, color: "#ffffff", bold: true, italic: false, align: "center" },
  transform: { x: 0.5, y: 0.5, scale: 1, opacity: 1 },
};
const track: TextTrack = { id: "t", name: "Titles", order: 4, visible: false, locked: true, clips: [clip] };
const cue = { id: "shared", start: 10, end: 18, text: "Jo: Hi\nSam: Hello" };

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
