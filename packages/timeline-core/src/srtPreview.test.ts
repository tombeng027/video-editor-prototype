import { describe, expect, it } from "vitest";
import { toStoredProject } from "@ve/schema";
import { createEmptyProject } from "./project.js";
import { parseDialogueSrt } from "./srt.js";
import { previewDialogueImport, previewSrtImport, type PreviewDestination } from "./srtPreview.js";

const cues = ["Jo: One", "Lee: Two", "Jo: Three", "Lee: Four", "Hello", "Sam: Hi"]
  .map((text, i) => Object.freeze({ id: String(i), start: 10 * i, end: 10 * i + 10, text }));
const track = { id: "file", name: "Talk", locked: false, occupied: [
  { id: "later", start: 30, end: 40 }, { id: "title", start: 5, end: 15 },
] };
const options = { fileName: "Talk.SRT", tracks: [track] };
const existing = { kind: "existing", id: track.id } as const;
const preview = (overrides: Map<string, PreviewDestination>) =>
  previewSrtImport(cues, { ...options, bySpeaker: true, overrides });

describe("Dialogue import impact", () => {
  const fps = { num: 30, den: 1 };
  const fileName = "Dialogue.srt";
  function fixture() {
    const project = createEmptyProject({ id: "p", name: "Edit", fps: { ...fps }, width: 640, height: 360 });
    project.captionCues = [{ id: "old", text: "Corrected", start: 30, end: 60 }];
    project.textTracks = [{ id: "title", name: "Title", locked: true, order: 0, visible: true, clips: [{
      id: "manual", timelineStart: 60, durationFrames: 30, text: "Manual", width: 0.8,
      style: { fontFamily: "Arial", fontSize: 32, color: "#ffffff", bold: true, italic: false, align: "center" },
      transform: { x: 0.5, y: 0.5, scale: 1, opacity: 1 },
    }] }];
    project.tracks = [{ id: "v", kind: "video", order: 0, locked: false, muted: false, clips: [{
      id: "clip", assetId: "asset", timelineStart: 0, sourceIn: 0, sourceOut: 180, speed: 1, audioLinked: false,
    }] }];
    let id = 0;
    const result = parseDialogueSrt([
      "00:00:01,001 --> 00:00:01,002\nJo: Short",
      "00:00:00,000 --> 00:00:05,010\nJo: Long",
      "00:00:02,000 --> 00:00:03,000\nSam: Uncertain",
    ].join("\n\n"), fps, () => String(++id));
    if (!result.ok) throw new Error(result.message);
    return { project, parsed: result };
  }

  it("reports the complete nested span, exact changes and concurrent content without replacing it", () => {
    const { project, parsed } = fixture();
    const before = JSON.stringify([project, parsed.cues, [...parsed.sourceTimes]]);
    const result = previewDialogueImport(parsed, project, { fileName });
    expect(result).toMatchObject({
      blocked: false, reviewOnly: true, outputWarning: expect.stringContaining("export"),
      sourceSpan: { startMs: 0, endMs: 5010 }, timingChanges: 1, srtOnlyCount: 1,
      concurrentWithDialogue: ["2", "1"], concurrentWithTitles: ["2", "3"],
      impact: { newRows: 1, existingRowsReceivingCues: 0, addedCues: 3, modifiedEntries: 0, removedEntries: 0,
        preservedDialogue: 1, preservedTitles: 1, preservedMediaClips: 1 },
    });
    expect(result.timing[0]).toMatchObject({ id: "2", endMs: 5010, proposedEndMs: 5000 });
    expect(result.overlappingCueIds.sort()).toEqual(["1", "2", "3"]);
    expect(result.rows[0]?.cues[1]).toMatchObject({ startOffset: 30, endOffset: 60 });
    result.rows[0]!.cues[0]!.text = "Discard";
    result.timing[0]!.startMs = 50;
    expect(JSON.stringify([project, parsed.cues, [...parsed.sourceTimes]])).toBe(before);
    const grouped = previewDialogueImport(parsed, project, { fileName, bySpeaker: true });
    expect(grouped.rows.map(row => [row.name, row.cues.map(c => c.text)])).toEqual([
      ["Jo", ["Jo: Long", "Jo: Short"]], ["Unassigned", ["Sam: Uncertain"]],
    ]);
    expect(grouped.impact.newRows).toBe(2);
    expect(grouped.analysis.review).toMatchObject([{ cueId: "3", reason: "single" }]);
  });

  it("blocks explicit destinations with locks or sub-frame collisions while allowing adjacency", () => {
    const { project, parsed } = fixture();
    const stored = toStoredProject(project);
    const row = stored.dialogueTracks[0]!;
    const overrides = new Map([["1", { kind: "existing" as const, id: row.id }]]);
    const inspect = () => previewDialogueImport(parsed, stored, { fileName, overrides });
    row.cues[0] = { id: "old", start: 30, end: 30, endOffset: 30, text: "Existing" };
    expect(inspect().blocked).toBe(false);
    row.locked = true;
    expect(inspect().blocked).toBe(true);
    row.locked = false;
    row.cues[0].endOffset = 60;
    expect(inspect().blocked).toBe(true);
    expect(inspect().rows.flatMap(r => r.conflicts)).toMatchObject([{ cueId: "1", occupied: { id: "old" } }]);
  });

  it("requires a fresh parse after a frame rate change or ID collision", () => {
    const { project, parsed } = fixture();
    project.settings.fps.num = 24;
    expect(() => previewDialogueImport(parsed, project, { fileName })).toThrow(/Frame rate/);
    project.settings.fps.num = 30;
    project.captionCues[0]!.id = "1";
    expect(() => previewDialogueImport(parsed, project, { fileName })).toThrow(/duplicate/);
  });

  it("rechecks the current project even when the frame rate stays the same", () => {
    const { project, parsed } = fixture();
    const stored = toStoredProject(project);
    const row = stored.dialogueTracks[0]!;
    const overrides = new Map([["3", { kind: "existing" as const, id: row.id }]]);
    const first = previewDialogueImport(parsed, stored, { fileName, overrides });
    expect(first.blocked).toBe(false);
    row.cues[0]!.end = 61;
    const refreshed = previewDialogueImport(parsed, stored, { fileName, overrides });
    expect(refreshed.blocked).toBe(true);
    expect(first.blocked).toBe(false);
    expect(refreshed.concurrentWithDialogue).toContain("3");
  });
});

describe("disposable SRT preview", () => {
  it("defaults to a fresh file row even with identical existing name and ID", () => {
    const result = previewSrtImport([...cues].reverse(), options);
    expect(result).toMatchObject({ count: 6, start: 0, end: 60, blocked: false });
    expect(result.rows).toMatchObject([{ name: "Talk", destination: { kind: "new" }, cues }]);
  });

  it("keeps every cue exactly once, including uncertain and unlabelled dialogue", () => {
    const result = preview(new Map());
    expect(result.rows.map(row => [row.name, row.cues.map(c => c.id)])).toEqual([
      ["Jo", ["0", "2"]], ["Lee", ["1", "3"]], ["Unassigned", ["4", "5"]],
    ]);
    expect(result.analysis.review[0]?.cueId).toBe("5");
  });

  it("combines and renames suggestions in time order", () => {
    const group = { kind: "new", id: "pair", name: "Hosts" } as const;
    const result = preview(new Map(cues.slice(0, 4).map(c => [c.id, group])));
    expect(result.rows.map(row => row.name)).toEqual(["Hosts", "Unassigned"]);
    expect(result.rows[0]?.cues).toEqual(cues.slice(0, 4));
  });

  it("reports all intersections after remapping, allowing adjacent boundaries", () => {
    const result = preview(new Map(cues.map(c => [c.id, existing])));
    expect(result.blocked).toBe(true);
    expect(result.rows[0]?.conflicts.map(c => [c.cueId, c.occupied.id])).toEqual([
      ["0", "title"], ["1", "title"], ["3", "later"],
    ]);
    expect(preview(new Map([["2", existing]])).blocked).toBe(false);
  });

  it("blocks locked rows even without collisions", () => {
    const result = previewSrtImport(cues, { ...options, tracks: [{ ...track, locked: true }],
      overrides: new Map([["2", existing]]) });
    expect(result.blocked).toBe(true);
    expect(result.rows[1]).toMatchObject({ locked: true, conflicts: [] });
  });

  it("isolates edited and discarded previews from the next preview and source", () => {
    const before = JSON.stringify({ cues, options });
    const overrides = new Map([["0", existing]]);
    const row = preview(overrides).rows[0]!;
    row.cues[0]!.text = "changed";
    row.conflicts[0]!.occupied.start = 0;
    row.destination.id = "other";
    expect(JSON.stringify({ cues, options })).toBe(before);
    expect(preview(overrides).rows[0]?.cues[0]?.text).toBe("Jo: One");
  });

  it("rejects stale mappings, duplicate IDs and overlapping input", () => {
    expect(() => preview(new Map([["old", existing]]))).toThrow(/missing cue/);
    expect(() => preview(new Map([["0", { ...existing, id: "missing" }]]))).toThrow(/destination/);
    expect(() => previewSrtImport([...cues, cues[0]!], options)).toThrow(/unique/);
    expect(() => previewSrtImport([...cues, { ...cues[0]!, id: "extra" }], options)).toThrow(/overlap/);
  });
});
