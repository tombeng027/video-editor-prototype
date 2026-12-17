import { describe, expect, it } from "vitest";
import { previewSrtImport, type PreviewDestination } from "./srtPreview.js";

const cues = ["Jo: One", "Lee: Two", "Jo: Three", "Lee: Four", "Hello", "Sam: Hi"]
  .map((text, i) => Object.freeze({ id: String(i), start: 10 * i, end: 10 * i + 10, text }));
const track = { id: "file", name: "Talk", locked: false, occupied: [
  { id: "later", start: 30, end: 40 }, { id: "title", start: 5, end: 15 },
] };
const options = { fileName: "Talk.SRT", tracks: [track] };
const existing = { kind: "existing", id: track.id } as const;
const preview = (overrides: Map<string, PreviewDestination>) =>
  previewSrtImport(cues, { ...options, bySpeaker: true, overrides });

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
