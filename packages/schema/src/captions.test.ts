import { describe, expect, it } from "vitest";
import { CaptionCueSchema, captionCuesError } from "./captions.js";
import { parseStoredProject, ProjectSchema, SCHEMA_VERSION, TextClipSchema, type TextClip } from "./project.js";
import { textRuns, withTextRuns } from "./text.js";
import { CommandSchema } from "./commands.js";

const cue = { id: "cue", start: 0, end: 30, text: "Hello\nworld!" };
const legacy = {
  schemaVersion: 1, id: "p", name: "Legacy",
  settings: { fps: { num: 30000, den: 1001 }, width: 1920, height: 1080, fpsFromFirstImport: false },
  assets: [], tracks: [], createdAt: "created", updatedAt: "updated",
};

describe("caption cue schema", () => {
  it("preserves plain text, Unicode, whitespace and exclusive frame endpoints", () => {
    const value = { ...cue, text: "  Hello\n\u4e16\u754c <literal text>  " };
    expect(CaptionCueSchema.parse(value)).toEqual(value);
    expect(captionCuesError([cue, { ...cue, id: "next", start: 30, end: 60 }])).toBeNull();
    expect(captionCuesError([{ ...cue, id: "next", start: 30, end: 60 }, cue])).toBeNull();
  });
  it.each([
    { start: -1 }, { start: 0.1 }, { start: NaN }, { end: Infinity }, { end: Number.MAX_SAFE_INTEGER + 1 },
    { end: 0 }, { start: 30 }, { text: "" }, { text: " \n\t" }, { text: "x".repeat(2001) }, { id: "" },
  ])("rejects invalid cues %j", (change) => {
    expect(CaptionCueSchema.safeParse({ ...cue, ...change }).success).toBe(false);
    expect(CommandSchema.safeParse({ type: "AddCaptionCue", cue: { ...cue, ...change } }).success).toBe(false);
  });
  it("rejects overlap and duplicate IDs without mutating cue ordering", () => {
    const cues = [{ ...cue, id: "later", start: 20, end: 60 }, cue];
    const original = cues.map((item) => ({ ...item }));
    expect(captionCuesError(cues)).toContain("overlap");
    expect(captionCuesError([cue, { ...cue, start: 30, end: 60 }])).toContain("unique");
    expect(cues).toEqual(original);
  });
  it("validates all command shapes and optional exact-order restoration", () => {
    for (const command of [
      { type: "AddCaptionCue", cue }, { type: "AddCaptionCue", cue, index: 0 },
      { type: "SetCaptionCue", cue: { ...cue, text: "Edited", start: 1 } }, { type: "RemoveCaptionCue", cueId: "cue" },
    ]) expect(CommandSchema.parse(command)).toEqual(command);
    expect(CommandSchema.safeParse({ type: "AddCaptionCue", cue, index: -1 }).success).toBe(false);
  });
});

describe("saved project migration", () => {
  const clip: TextClip = { id: "text", timelineStart: 0, durationFrames: 30, text: "Hello world", width: 0.8,
    style: { fontFamily: "Arial", fontSize: 32, color: "#ffffff", bold: false, italic: false, align: "center" },
    transform: { x: 0.5, y: 0.5, scale: 1, opacity: 1 } };
  it("validates whole-text effects and rejects invalid colors, opacity, blur, widths and signed offsets", () => {
    const outline = { color: "#123456", width: 4.5 };
    const shadow = { color: "#654321", opacity: 0.5, blur: 12, offsetX: -200, offsetY: 200 };
    const background = { color: "#102030", opacity: 0.65, padding: 8 };
    const styled = { ...clip, style: { ...clip.style, outline, shadow, background } };
    expect(TextClipSchema.parse(styled)).toEqual(styled);
    for (const change of [
      { outline: { ...outline, width: -1 } }, { outline: { ...outline, width: 41 } }, { outline: { ...outline, color: "red" } },
      { shadow: { ...shadow, opacity: -0.1 } }, { shadow: { ...shadow, opacity: 1.1 } },
      { shadow: { ...shadow, blur: 81 } }, { shadow: { ...shadow, offsetX: -201 } }, { shadow: { ...shadow, offsetY: 201 } },
      { background: { ...background, color: "transparent" } }, { background: { ...background, opacity: 1.1 } },
      { background: { ...background, padding: -1 } }, { background: { ...background, padding: 81 } },
    ]) {
      const bad = { ...styled, style: { ...styled.style, ...change } };
      expect(TextClipSchema.safeParse(bad).success).toBe(false);
      expect(CommandSchema.safeParse({ type: "SetTextClip", trackId: "titles", clip: bad }).success).toBe(false);
    }
    const old = { ...legacy, schemaVersion: 4, captionCues: [], textTracks: [
      { id: "titles", name: "Titles", order: 0, visible: true, locked: false, clips: [clip] },
    ] };
    expect(parseStoredProject(old)).toMatchObject({ ok: true, migrated: true, project: { schemaVersion: SCHEMA_VERSION } });
    expect(parseStoredProject({ ...old, textTracks: [{ ...old.textTracks[0], clips: [styled] }] }))
      .toMatchObject({ ok: false, code: "CORRUPT" });
    const oldFive = { ...legacy, schemaVersion: 5, captionCues: [], textTracks: old.textTracks };
    expect(parseStoredProject(oldFive)).toMatchObject({ ok: true, migrated: true });
    expect(parseStoredProject({ ...oldFive, textTracks: [{ ...oldFive.textTracks[0], clips: [styled] }] }))
      .toMatchObject({ ok: false, code: "CORRUPT" });
  });
  it("round-trips validated bold/italic runs and rejects mismatched or unsupported formatted content", () => {
    const formatted = withTextRuns(clip, [
      { text: "Hello", bold: true, italic: false }, { text: " ", bold: false, italic: false }, { text: "world", bold: false, italic: true },
    ]);
    expect(TextClipSchema.parse(JSON.parse(JSON.stringify(formatted)))).toEqual(formatted);
    for (const runs of [[], [{ text: "Mismatch", bold: true, italic: false }],
      [{ text: "Hello world", bold: "yes", italic: false }], [{ text: "Hello\rworld", bold: true, italic: false }]]) {
      expect(TextClipSchema.safeParse({ ...clip, runs }).success).toBe(false);
    }
    expect(withTextRuns(clip, [{ text: "Hello ", bold: false, italic: false }, { text: "world", bold: false, italic: false }])).toEqual(clip);
    expect(textRuns(clip)).toEqual([{ text: clip.text, bold: false, italic: false }]);
  });
  it.each([3, 4, 5])("migrates v%s text unchanged in memory, while refusing newer fields mislabeled as that version", (version) => {
    const old = { ...legacy, schemaVersion: version, captionCues: [], textTracks: [
      { id: "titles", name: "Titles", order: 0, visible: true, locked: false, clips: [clip] },
    ] };
    const before = JSON.stringify(old);
    expect(parseStoredProject(old)).toEqual({ ok: true, migrated: true, project: { ...old, schemaVersion: SCHEMA_VERSION } });
    expect(JSON.stringify(old)).toBe(before);
    if (version === 3) {
      expect(parseStoredProject({ ...old, textTracks: [{ ...old.textTracks[0], clips: [{ ...clip, runs: textRuns(clip) }] }] }))
        .toMatchObject({ ok: false, code: "CORRUPT" });
    }
    if (version < 5) {
      expect(parseStoredProject({ ...old, textTracks: [{ ...old.textTracks[0], clips: [{ ...clip, style: { ...clip.style, outline: { color: "#000000", width: 2 } } }] }] }))
        .toMatchObject({ ok: false, code: "CORRUPT" });
    }
    expect(parseStoredProject({ ...old, textTracks: [{ ...old.textTracks[0], clips: [{ ...clip, style: { ...clip.style, background: { color: "#000000", opacity: 0.5, padding: 8 } } }] }] }))
      .toMatchObject({ ok: false, code: "CORRUPT" });
  });
  it("migrates v1, without modifying its input or timestamps", () => {
    const before = JSON.stringify(legacy);
    expect(parseStoredProject(legacy)).toEqual({ ok: true, migrated: true,
      project: { ...legacy, schemaVersion: SCHEMA_VERSION, captionCues: [], textTracks: [] } });
    expect(JSON.stringify(legacy)).toBe(before);
    expect(ProjectSchema.safeParse(legacy).success).toBe(false);
  });
  it("migrates v6 zoom to a smoothstep centered-focus range without modifying the saved input", () => {
    const clip = { id: "c", assetId: "a", timelineStart: 10, sourceIn: 0, sourceOut: 60, speed: 1, audioLinked: true,
      crop: { left: 0.1, right: 0, top: 0, bottom: 0 }, transform: { x: 0.6, y: 0.4, scale: 0.8, opacity: 0.7 },
      animations: { entrance: { id: "entrance.fade", version: 1, durationPercent: 20 } },
      zoom: { version: 1, startPercent: 0, endPercent: 100, startScale: 1, endScale: 2 } };
    const old = { ...legacy, schemaVersion: 6, captionCues: [], textTracks: [],
    assets: [{ id: "a", kind: "image", name: "Still", mediaMode: "reference", sourcePath: "test.png",
      contentHash: "fixture", durationFrames: 90, fps: null, width: 640, height: 360, hasAudio: false, proxyPath: null }],
    tracks: [{ id: "t", name: "Visual", kind: "video", order: 0, muted: false, locked: true, clips: [clip] }] };
    const before = JSON.stringify(old);
    const result = parseStoredProject(old);
    expect(result).toMatchObject({ ok: true });
    if (!result.ok) throw new Error(result.message);
    const { zoom, ...current } = clip;
    expect(result.project).toEqual({ ...old, schemaVersion: SCHEMA_VERSION,
      tracks: [{ ...old.tracks[0], clips: [{ ...current, zoomRanges: [{
        id: "legacy-c", ...zoom, easing: "smoothstep", focus: { x: 0.5, y: 0.5 },
      }] }] }] });
    expect(JSON.stringify(old)).toBe(before);
    const mislabeled = { ...old, tracks: [{ ...old.tracks[0]!, clips: [{
      ...clip, zoomRanges: [{ id: "new", version: 1, startPercent: 0, endPercent: 100,
        startScale: 1, endScale: 2, easing: "smoothstep", focus: { x: 0.5, y: 0.5 } }],
    }] }] };
    expect(parseStoredProject(mislabeled)).toMatchObject({ ok: false, code: "CORRUPT" });
  });
  it("migrates v2 captions and round-trips the current format without implicitly migrating API payloads", () => {
    const old = { ...legacy, schemaVersion: 2, captionCues: [cue] };
    const current = { ...old, schemaVersion: SCHEMA_VERSION, textTracks: [] };
    expect(parseStoredProject(old)).toEqual({ ok: true, migrated: true, project: current });
    expect(ProjectSchema.safeParse(old).success).toBe(false);
    expect(parseStoredProject(current)).toEqual({ ok: true, migrated: false, project: current });
    expect(ProjectSchema.parse(JSON.parse(JSON.stringify(current)))).toEqual(current);
    expect(ProjectSchema.safeParse({ ...current, captionCues: undefined }).success).toBe(false);
  });
  it.each([0, SCHEMA_VERSION + 1, 999])("rejects unsupported version %s explicitly", (schemaVersion) => {
    expect(parseStoredProject({ ...legacy, schemaVersion })).toMatchObject({ ok: false, code: "UNSUPPORTED_PROJECT_VERSION" });
  });
  it("does not conceal malformed legacy/current projects or caption data labelled as v1", () => {
    expect(parseStoredProject({ ...legacy, tracks: null })).toMatchObject({ ok: false, code: "CORRUPT" });
    expect(parseStoredProject({ ...legacy, captionCues: [cue] })).toMatchObject({ ok: false, code: "CORRUPT" });
    expect(parseStoredProject({ ...legacy, schemaVersion: 2, captionCues: [{ ...cue, end: 0 }] }))
      .toMatchObject({ ok: false, code: "CORRUPT" });
    expect(parseStoredProject({ ...legacy, schemaVersion: "1" })).toMatchObject({ ok: false, code: "CORRUPT" });
    expect(parseStoredProject({ ...legacy, textTracks: [] })).toMatchObject({ ok: false, code: "CORRUPT" });
    expect(parseStoredProject({ ...legacy, schemaVersion: 2, captionCues: [cue], textTracks: [] })).toMatchObject({ ok: false, code: "CORRUPT" });
  });
});
