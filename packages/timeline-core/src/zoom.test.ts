import { describe, expect, it } from "vitest";
import { ClipZoomsSchema, ProjectSchema, splitZooms, zoomStateAt, type ClipZoom, type Command, type Project } from "@ve/schema";
import { applyCommands, clipDuration, validateProject } from "./reducer.js";
import { createEmptyProject } from "./project.js";
import { buildRenderPlan } from "./renderPlan.js";

const first: ClipZoom = {
  id: "zoom-1", version: 1, startPercent: 25, endPercent: 50, startScale: 1, endScale: 1.5,
  easing: "smoothstep", focus: { x: 0.25, y: 0.6 },
};
const second: ClipZoom = {
  id: "zoom-2", version: 1, startPercent: 75, endPercent: 90, startScale: 1.5, endScale: 2,
  easing: "smoothstep", focus: { x: 0.75, y: 0.25 },
};
const zooms = [first, second];
const fixture = (): Project => ({
  ...createEmptyProject({ id: "p", name: "Zoom", fps: { num: 30, den: 1 }, width: 64, height: 64 }),
  assets: [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "test.mp4",
    contentHash: "a", durationFrames: 300, fps: { num: 30, den: 1 }, width: 64, height: 64, hasAudio: false, proxyPath: null }],
  tracks: [{ id: "t", kind: "video", order: 0, muted: false, locked: false, clips: [
    { id: "c", assetId: "a", timelineStart: 0, sourceIn: 0, sourceOut: 60, speed: 1, audioLinked: true },
  ] }],
});
function apply(project: Project, commands: Command[]) {
  const result = applyCommands(project, commands);
  if (!result.ok) throw new Error(result.error.message);
  return result;
}

describe("zoom ranges", () => {
  it("holds scale and focus, eases each range and holds between ranges", () => {
    expect(zoomStateAt(zooms, 60, 0)).toEqual({ scale: 1, focus: { x: 0.5, y: 0.5 } });
    expect(zoomStateAt(zooms, 60, 15)).toEqual({ scale: 1, focus: { x: 0.5, y: 0.5 } });
    expect(zoomStateAt(zooms, 60, 22.5)).toEqual({ scale: 1.25, focus: { x: 0.375, y: 0.55 } });
    expect(zoomStateAt(zooms, 60, 40)).toEqual({ scale: 1.5, focus: first.focus });
    expect(zoomStateAt(zooms, 60, 49.5)).toEqual({ scale: 1.75, focus: { x: 0.5, y: 0.425 } });
    expect(zoomStateAt(zooms, 60, 59)).toEqual({ scale: 2, focus: second.focus });
    expect(zoomStateAt(undefined, 60, 30)).toEqual({ scale: 1, focus: { x: 0.5, y: 0.5 } });
  });

  it("supports each easing and rejects overlap, discontinuous scales and invalid bounds", () => {
    const progressAtQuarter = (easing: ClipZoom["easing"]) => zoomStateAt([
      { ...first, startPercent: 0, endPercent: 100, endScale: 2, easing },
    ], 100, 25).scale;
    expect(progressAtQuarter("linear")).toBeCloseTo(1.25);
    expect(progressAtQuarter("ease-in")).toBeCloseTo(1.0625);
    expect(progressAtQuarter("ease-out")).toBeCloseTo(1.4375);
    expect(progressAtQuarter("smoothstep")).toBeCloseTo(1.15625);
    expect(ClipZoomsSchema.safeParse([{ ...first }, { ...second, startPercent: 40 }]).success).toBe(false);
    expect(ClipZoomsSchema.safeParse([{ ...first }, { ...second, startScale: 1.6 }]).success).toBe(false);
    expect(ClipZoomsSchema.safeParse([{ ...first, endScale: 5 }]).success).toBe(false);
  });

  it("saves, reopens, undoes, redoes and removes ranges atomically", () => {
    const p = fixture();
    const result = apply(p, [{ type: "SetClipZoomRanges", clipId: "c", zoomRanges: zooms }]);
    expect(result.project.tracks[0]!.clips[0]).toEqual({ ...p.tracks[0]!.clips[0], zoomRanges: zooms });
    const reopened = ProjectSchema.parse(JSON.parse(JSON.stringify(result.project)));
    expect(validateProject(reopened)).toBeNull();
    const undone = apply(reopened, result.inverse);
    expect(undone.project).toEqual(p);
    expect(apply(undone.project, undone.inverse).project).toEqual(result.project);
    const removed = apply(result.project, [{ type: "SetClipZoomRanges", clipId: "c" }]);
    expect(removed.project).toEqual(p);
    expect(apply(removed.project, removed.inverse).project).toEqual(result.project);
  });

  it("rejects locked tracks, audio clips and invalid ranges", () => {
    const p = fixture(); p.tracks[0]!.locked = true;
    expect(applyCommands(p, [{ type: "SetClipZoomRanges", clipId: "c", zoomRanges: zooms }]))
      .toMatchObject({ ok: false, error: { code: "TRACK_LOCKED" } });
    p.tracks[0]!.locked = false;
    expect(applyCommands(p, [{ type: "SetClipZoomRanges", clipId: "c", zoomRanges: [{ ...first, startPercent: 80 }] }]))
      .toMatchObject({ ok: false, error: { code: "INVALID_ZOOM" } });
    p.tracks[0]!.kind = "audio"; p.assets[0]!.hasAudio = true;
    expect(applyCommands(p, [{ type: "SetClipZoomRanges", clipId: "c", zoomRanges: zooms }]))
      .toMatchObject({ ok: false, error: { code: "INVALID_ZOOM" } });
    p.tracks[0]!.clips[0]!.zoomRanges = zooms;
    expect(validateProject(p)).toMatchObject({ code: "INVALID_ZOOM" });
  });

  it("keeps ranges relative to the clip through trim and speed, with exact Undo", () => {
    const saved = apply(fixture(), [{ type: "SetClipZoomRanges", clipId: "c", zoomRanges: zooms }]).project;
    for (const command of [
      { type: "TrimClip", clipId: "c", sourceOut: 30 },
      { type: "SetClipSpeed", clipId: "c", speed: 2 },
    ] satisfies Command[]) {
      const result = apply(saved, [command]);
      expect(result.project.tracks[0]!.clips[0]!.zoomRanges).toEqual(zooms);
      expect(apply(result.project, result.inverse).project).toEqual(saved);
    }
  });

  it("splits with identical scale and focus on every frame", () => {
    const saved = apply(fixture(), [{ type: "SetClipZoomRanges", clipId: "c", zoomRanges: zooms }]).project;
    for (const frame of [10, 15, 24, 30, 45, 50]) {
      const split = apply(saved, [{ type: "SplitClip", clipId: "c", newClipId: "right", frame }]);
      const [left, right] = split.project.tracks[0]!.clips;
      for (let f = 0; f < 60; f++) {
        const actual = f < frame
          ? zoomStateAt(left!.zoomRanges, clipDuration(left!), f)
          : zoomStateAt(right!.zoomRanges, clipDuration(right!), f - frame);
        const expected = zoomStateAt(zooms, 60, f);
        expect(actual.scale, `split ${frame} scale at ${f}`).toBeCloseTo(expected.scale, 9);
        expect(actual.focus.x, `split ${frame} focus x at ${f}`).toBeCloseTo(expected.focus.x, 9);
        expect(actual.focus.y, `split ${frame} focus y at ${f}`).toBeCloseTo(expected.focus.y, 9);
      }
      expect(split.project.tracks[0]!.clips.every((clip) => !clip.zoomRanges || ClipZoomsSchema.safeParse(clip.zoomRanges).success)).toBe(true);
      expect(apply(split.project, split.inverse).project).toEqual(saved);
    }
    expect(splitZooms(zooms, 60, 10)[1][0]).toMatchObject({ startPercent: 10, endPercent: 40 });
  });

  it("passes ranges and clip-local offsets to every render segment", () => {
    const p = fixture(); p.tracks[0]!.clips[0]!.zoomRanges = zooms;
    p.tracks.push({ id: "over", kind: "overlay", order: 1, muted: false, locked: false,
      clips: [{ ...p.tracks[0]!.clips[0]!, id: "top", timelineStart: 20, sourceOut: 10, zoomRanges: undefined }] });
    const plan = buildRenderPlan(p);
    const layers = plan.segments.flatMap((segment) => segment.kind === "clip" ? [segment.layers[0]!] : []);
    expect(layers.map((layer) => "zoomRanges" in layer ? [layer.clipOffsetFrames, layer.zoomRanges] : null))
      .toEqual([[0, zooms], [20, zooms], [30, zooms]]);
    expect(layers[0]!.animations).toBeUndefined();
  });
});
