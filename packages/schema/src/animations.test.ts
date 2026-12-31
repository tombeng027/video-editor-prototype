import { clipCanvasRect, motionGeometry } from "./canvas.js";
import { describe, expect, it } from "vitest";
import { motionDeltas, ANIMATION_CATALOG, animationDefinition, animationDurationError, animationEnvelopes, animationFrames, animatedTransform, ClipAnimationsSchema,
  NORMAL_TRANSFORM, rescaleAnimation } from "./animations.js";
import { ClipSchema, ProjectSchema } from "./project.js";

describe("animation catalog", () => {
  it("has five versioned options per end, stable unique IDs and a half-second default", () => {
    expect(ANIMATION_CATALOG.filter((item) => item.phase === "entrance")).toHaveLength(5);
    expect(ANIMATION_CATALOG.filter((item) => item.phase === "exit")).toHaveLength(5);
    expect(new Set(ANIMATION_CATALOG.map((item) => item.id)).size).toBe(10);
    for (const item of ANIMATION_CATALOG) {
      expect(item.version).toBe(1);
      expect(item.defaultSeconds).toBe(0.5);
      expect(item.description.length).toBeGreaterThan(10);
    }
  });
  it.each(ANIMATION_CATALOG)("validates $id only for its registered phase and version", item => {
    const other = item.phase === "entrance" ? "exit" : "entrance";
    const saved = { id: item.id, version: item.version, durationPercent: 30 };
    expect(ClipAnimationsSchema.safeParse({ [item.phase]: saved }).success).toBe(true);
    expect(ClipAnimationsSchema.safeParse({ [other]: saved }).success).toBe(false);
    expect(animationDefinition(item.phase, item.id, item.version)).toBe(item);
    expect(animationDefinition(other, item.id, item.version)).toBeUndefined();
    expect(animationDefinition(item.phase, item.id, item.version + 1)).toBeUndefined();
  });
  it("rejects unknown IDs, versions, wrong phases and one-frame effects", () => {
    for (const entrance of [
      { id: "entrance.new", version: 1, durationFrames: 15 },
      { id: "entrance.fade", version: 2, durationFrames: 15 },
      { id: "exit.fade", version: 1, durationFrames: 15 },
      { id: "entrance.fade", version: 1, durationFrames: 1 },
    ]) expect(ClipAnimationsSchema.safeParse({ entrance }).success).toBe(false);
    expect(animationDurationError({ entrance: { id: "entrance.fade", version: 1, durationFrames: 15 },
      exit: { id: "exit.fade", version: 1, durationFrames: 15 } }, 29)).toContain("cannot exceed");
  });
  it("keeps all effects at saved appearance between animation windows and has exact endpoints", () => {
    const base = { x: 0.7, y: 0.4, scale: 1.5, opacity: 0.6 };
    for (const item of ANIMATION_CATALOG) {
      const animations = ClipAnimationsSchema.parse({ [item.phase]: { id: item.id, version: 1, durationFrames: 15 } });
      expect(animatedTransform(animations, 60, item.phase === "entrance" ? 14 : 45, base)).toEqual(base);
      const away = animatedTransform(animations, 60, item.phase === "entrance" ? 0 : 59, base);
      // Pin expectations to persisted IDs independently of each catalog definition.
      const expected = { ...base };
      switch (item.id) {
        case "entrance.fade": case "exit.fade": expected.opacity = 0; break;
        case "entrance.zoom": case "exit.zoom": expected.scale = 1.2; break;
        case "entrance.slide-left": case "exit.slide-left": expected.x = -0.75; break;
        case "entrance.slide-right": case "exit.slide-right": expected.x = 1.75; break;
        case "entrance.rise": case "exit.drop": expected.y = 1.75; break;
        default: throw new Error("Missing reference pose");
      }
      for (const key of ["x", "y", "scale", "opacity"] as const) {
        expect(away[key], item.id).toBeCloseTo(expected[key]);
      }
    }
    expect(animatedTransform(undefined, 60, 0)).toEqual(NORMAL_TRANSFORM);
  });
  it("combines motion channels and distinguishes displacement from offscreen travel", () => {
    const base = { x: 0.75, y: 0.25, scale: 0.5, opacity: 0.6 };
    expect(motionDeltas({ x: { offset: -0.125 }, y: { edge: 1 }, scaleDelta: 0.2, opacityDelta: -0.5 }, base))
      .toEqual({ x: -0.125, y: 1, scale: 0.2, opacity: -0.5 });
    expect(motionDeltas({ x: { edge: 0 } }, base)).toEqual({ x: -1, y: 0, scale: 0, opacity: 0 });
    expect(motionDeltas({}, base)).toEqual({ x: 0, y: 0, scale: 0, opacity: 0 });
  });
  it("uses smoothstep at frame endpoints with non-overlapping windows", () => {
    const animations = ClipAnimationsSchema.parse({
      entrance: { id: "entrance.fade", version: 1, durationFrames: 5 },
      exit: { id: "exit.zoom", version: 1, durationFrames: 5 },
    });
    expect(animatedTransform(animations, 10, 1).opacity).toBe(0.15625);
    expect(animatedTransform(animations, 10, 2).opacity).toBe(0.5);
    expect(animatedTransform(animations, 10, 4)).toEqual(NORMAL_TRANSFORM);
    expect(animatedTransform(animations, 10, 5)).toEqual(NORMAL_TRANSFORM);
    expect(animatedTransform(animations, 10, 9).scale).toBe(0.8);
  });
  it("pans a source focus around the clip's saved transform anchor using the range easing", () => {
    const zooms = [{ id: "z", version: 1 as const, startPercent: 0, endPercent: 100,
      startScale: 1, endScale: 2, easing: "linear" as const, focus: { x: 0.25, y: 0.75 } }];
    const base = { x: 0.3, y: 0.7, scale: 1, opacity: 1 };
    const geometry = { width: 0.75, height: 0.75 };
    expect(animatedTransform(undefined, 100, 0, base, zooms, geometry)).toEqual(base);
    const halfway = animatedTransform(undefined, 100, 50, base, zooms, geometry);
    expect(halfway.x).toBeCloseTo(0.440625);
    expect(halfway.y).toBeCloseTo(0.559375);
    expect(halfway.scale).toBe(1.5);
  });
  it("retains saved animation data in clip/project schemas while older clips remain compatible", () => {
    const clip = { id: "c", assetId: "a", timelineStart: 0, sourceIn: 0, sourceOut: 60, speed: 1, audioLinked: true };
    expect(ClipSchema.parse(clip)).toEqual(clip);
    const animations = { entrance: { id: "entrance.fade", version: 1, durationFrames: 15 } };
    expect(ClipSchema.parse({ ...clip, animations }).animations).toEqual(animations);
    expect(ProjectSchema.shape.tracks.element.shape.clips.element.shape.animations).toBeDefined();
  });
  it("resolves percentage lengths against the clip, caps the combined share and skips effects too short to show", () => {
    for (const durationPercent of [0, -1, 100.5, Number.NaN]) {
      expect(ClipAnimationsSchema.safeParse({ entrance: { id: "entrance.fade", version: 1, durationPercent } }).success).toBe(false);
    }
    expect(ClipAnimationsSchema.safeParse({ entrance: { id: "entrance.fade", version: 1, durationPercent: 10, durationFrames: 4 } }).success).toBe(false);
    const over = { entrance: { id: "entrance.fade", version: 1, durationPercent: 60 }, exit: { id: "exit.fade", version: 1, durationPercent: 41 } } as const;
    expect(animationDurationError(over, 60)).toContain("100%");
    const animations = ClipAnimationsSchema.parse({
      entrance: { id: "entrance.fade", version: 1, durationPercent: 25 },
      exit: { id: "exit.zoom", version: 1, durationPercent: 75 },
    });
    expect(animationFrames(animations, 60)).toEqual({ entrance: 15, exit: 45 });
    // Rounding cannot push the two windows past the clip: the exit yields.
    expect(animationFrames({ entrance: { id: "entrance.fade", version: 1, durationPercent: 50.5 },
      exit: { id: "exit.fade", version: 1, durationPercent: 49.5 } }, 3)).toEqual({ entrance: 2, exit: 1 });
    expect(animationDurationError(animations, 1)).toBeUndefined();
    expect(animatedTransform(animations, 120, 29).opacity).toBe(1);
    expect(animatedTransform(animations, 120, 0).opacity).toBe(0);
    expect(animationEnvelopes({ entrance: { id: "entrance.fade", version: 1, durationPercent: 1 } }, 60)).toEqual([]);
    expect(rescaleAnimation({ id: "entrance.fade", version: 1, durationPercent: 20 }, 60, 30)).toEqual({ id: "entrance.fade", version: 1, durationPercent: 40 });
    expect(rescaleAnimation({ id: "entrance.fade", version: 1, durationPercent: 80 }, 60, 30).durationPercent).toBe(100);
  });
});

it("Pop matches the approved trial at 30 fps and holds the cropped pivot", async () => {
  const { popSample } = await import("./popSample.js");
  const trial = popSample(90, 8);
  const animations = ClipAnimationsSchema.parse({
    entrance: { id: "entrance.pop", version: 1, durationFrames: 15 },
    exit: { id: "exit.pop", version: 1, durationFrames: 15 },
  });
  for (let frame = 0; frame < 90; frame++) {
    const pose = animatedTransform(animations, 90, frame, NORMAL_TRANSFORM, undefined, { width: 1, height: 1, pivotX: 0.125 });
    expect(pose.scale).toBeCloseTo(trial.sample(frame).transform.scale, 10);
    expect(pose.x + pose.scale * 0.125).toBeCloseTo(0.625, 10);
  }
  expect(animationDurationError({ entrance: { id: "entrance.pop", version: 1, durationPercent: 10 } }, 20)).toContain("three frames");
});

it("Bounce preserves each visible contact and rejects invalid settings or insufficient time", () => {
  const entrance = { id: "entrance.bounce" as const, version: 1 as const, heightPercent: 20, bounciness: 50, durationFrames: 21 };
  const pose = (frame: number) => animatedTransform({ entrance }, 40, frame).y;
  expect([0, 8, 12, 16, 18, 20, 39].map(pose)).toEqual([0.3, 0.5, 0.44, 0.5, 0.48, 0.5, 0.5]);
  expect(animationDurationError({ entrance: { ...entrance, bounciness: 100, durationFrames: 11 } }, 40)).toContain("12 frames");
  expect(ClipAnimationsSchema.safeParse({ entrance: { ...entrance, bounciness: 101 } }).success).toBe(false);
  expect(ClipAnimationsSchema.safeParse({ entrance: { ...entrance, heightPercent: -1 } }).success).toBe(false);
});

describe("regular preset geometry", () => {
  const size = { width: 1920, height: 1080 };
  const zoom = { id: "z", version: 1 as const, startPercent: 0, endPercent: 100,
    startScale: 1, endScale: 2, easing: "linear" as const, focus: { x: 0.25, y: 0.25 } };
  const geometry = motionGeometry(size, size);
  it.each(["exit.slide-left", "exit.slide-right", "exit.drop"] as const)("clears the canvas with off-center zoom for %s", id => {
    const animations = { exit: { id, version: 1 as const, durationFrames: 15 } };
    const focus = { x: id === "exit.slide-right" ? 0.75 : 0.25, y: id === "exit.drop" ? 0.75 : 0.25 };
    const rect = clipCanvasRect(animatedTransform(animations, 60, 59, NORMAL_TRANSFORM, [{ ...zoom, focus }], geometry), size, size);
    const edge = id === "exit.drop" ? rect.top : id === "exit.slide-left" ? rect.left + rect.width : rect.left;
    expect(edge).toBeCloseTo(id === "exit.slide-left" ? 0 : 1, 10);
  });
  it.each(["entrance.slide-left", "entrance.slide-right", "entrance.rise"] as const)("ignores a later zoom for %s", id => {
    const animations = { entrance: { id, version: 1 as const, durationFrames: 15 } };
    for (let frame = 0; frame < 15; frame++) {
      expect(animatedTransform(animations, 60, frame, NORMAL_TRANSFORM, [{ ...zoom, startPercent: 50 }], geometry))
        .toEqual(animatedTransform(animations, 60, frame, NORMAL_TRANSFORM, undefined, geometry));
    }
  });
  it("touches the canvas edge with the retained crop on a resized portrait source", () => {
    const source = { width: 600, height: 1080 };
    const crop = { left: 0.2, right: 0.1, top: 0.1, bottom: 0.3 };
    const base = { x: 0.6, y: 0.35, scale: 0.65, opacity: 0.7 };
    for (const id of ["entrance.slide-left", "entrance.slide-right", "entrance.rise"] as const) {
      const entrance = { id, version: 1 as const, durationFrames: 15 };
      const pose = animatedTransform({ entrance }, 60, 0, base, undefined, motionGeometry(size, source, crop));
      const rect = clipCanvasRect(pose, size, source, crop);
      if (id === "entrance.rise") expect(rect.top).toBeCloseTo(1, 10);
      else if (id === "entrance.slide-left") expect(rect.left + rect.width).toBeCloseTo(0, 10);
      else expect(rect.left).toBeCloseTo(1, 10);
    }
  });
  it("keeps the asymmetric crop center through Zoom in and out over a moving focus", () => {
    const crop = { left: 0.25, top: 0, right: 0, bottom: 0.2 };
    const fit = motionGeometry(size, size, crop);
    const animations = ClipAnimationsSchema.parse({ entrance: { id: "entrance.zoom", version: 1, durationFrames: 15 },
      exit: { id: "exit.zoom", version: 1, durationFrames: 15 } });
    const base = { x: 0.65, y: 0.4, scale: 0.5, opacity: 0.6 };
    for (const frame of [0, 7, 14, 45, 52, 59]) {
      const rect = (effects?: typeof animations) => clipCanvasRect(animatedTransform(effects, 60, frame, base, [zoom], fit), size, size, crop);
      const a = rect(), b = rect(animations);
      expect(b.left + b.width / 2).toBeCloseTo(a.left + a.width / 2, 10);
      expect(b.top + b.height / 2).toBeCloseTo(a.top + a.height / 2, 10);
    }
  });
});

describe("configurable Zoom endpoints", () => {
  it("keeps independent scales at a constant cropped center and preserves each duration", () => {
    const effects = ClipAnimationsSchema.parse({
      entrance: { id: "entrance.zoom", version: 2, scalePercent: 0, durationFrames: 5 },
      exit: { id: "exit.zoom", version: 2, scalePercent: 35, durationPercent: 25 },
    });
    const base = { x: 0.3, y: 0.4, scale: 0.5, opacity: 0.7 };
    for (const [frame, factor] of [[0, 0], [2, 0.5], [4, 1], [15, 1], [17, 0.675], [19, 0.35]] as const) {
      const pose = animatedTransform(effects, 20, frame, base, undefined, { width: 1, height: 1, pivotX: 0.125 });
      expect(pose.scale).toBeCloseTo(base.scale * factor);
      expect(pose.x + pose.scale * 0.125).toBeCloseTo(base.x + base.scale * 0.125);
      expect(pose.opacity).toBe(base.opacity);
    }
  });
  it("requires supported scale values, phase and version", () => {
    const exit = { id: "exit.zoom", version: 2, durationFrames: 12 };
    for (const scalePercent of [-1, 101, NaN, Infinity, undefined, "35"]) {
      expect(ClipAnimationsSchema.safeParse({ exit: { ...exit, scalePercent } }).success).toBe(false);
    }
    expect(ClipAnimationsSchema.safeParse({ exit: { ...exit, scalePercent: 50, version: 1 } }).success).toBe(false);
    expect(ClipAnimationsSchema.safeParse({ entrance: { ...exit, scalePercent: 50 } }).success).toBe(false);
  });
});

describe("configurable Pop", () => {
  it.each([0, 8, 12.5, 20])("matches sample overshoot %s on both phases", async overshootPercent => {
    const { popSample } = await import("./popSample.js");
    const sample = popSample(90, overshootPercent);
    const effects = ClipAnimationsSchema.parse({
      entrance: { id: "entrance.pop", version: 2, durationFrames: 15, overshootPercent },
      exit: { id: "exit.pop", version: 2, durationFrames: 15, overshootPercent },
    });
    for (let frame = 0; frame < 90; frame++) {
      expect(animatedTransform(effects, 90, frame).scale).toBeCloseTo(sample.sample(frame).transform.scale, 10);
    }
  });
  it("rejects invalid overshoot and reports the Pop minimum on short clips", () => {
    const entrance = { id: "entrance.pop" as const, version: 2 as const, durationPercent: 10 };
    for (const overshootPercent of [-1, 21, NaN, Infinity, undefined, "8"]) {
      expect(ClipAnimationsSchema.safeParse({ entrance: { ...entrance, overshootPercent } }).success).toBe(false);
    }
    expect(animationDurationError({ entrance: { ...entrance, overshootPercent: 10 } }, 10)).toContain("Pop needs");
  });
});

describe("directional travel and opacity", () => {
  it.each(["top-left", "top", "top-right", "left", "right", "bottom-left", "bottom", "bottom-right"] as const)(
    "uses independent edge distances for %s", direction => {
      const base = { x: 0.4, y: 0.6, scale: 0.5, opacity: 0.8 };
      const phase = { version: 2 as const, durationFrames: 5, direction, distancePercent: 50, easing: "linear" as const };
      const animations = { entrance: { ...phase, id: "entrance.slide" as const }, exit: { ...phase, id: "exit.slide" as const } };
      const x = direction.includes("left") ? -0.25 : direction.includes("right") ? 1.25 : base.x;
      const y = direction.includes("top") ? -0.25 : direction.includes("bottom") ? 1.25 : base.y;
      for (const frame of [0, 19]) {
        const pose = animatedTransform(animations, 20, frame, base);
        expect(pose.x).toBeCloseTo((base.x + x) / 2);
        expect(pose.y).toBeCloseTo((base.y + y) / 2);
      }
      expect(animatedTransform(animations, 20, 4, base)).toEqual(base);
    });
  it.each([["linear", 0.25], ["ease-in", 0.0625], ["ease-out", 0.4375], ["smoothstep", 0.15625]] as const)(
    "keeps edited opacity under %s easing", (easing, progress) => {
      const phase = { version: 2 as const, durationFrames: 5, opacityPercent: 25, easing };
      const animations = { entrance: { ...phase, id: "entrance.fade" as const }, exit: { ...phase, id: "exit.fade" as const } };
      const at = (frame: number) => animatedTransform(animations, 20, frame, { ...NORMAL_TRANSFORM, opacity: 0.6 }).opacity;
      expect(at(0)).toBeCloseTo(0.15);
      expect(at(1)).toBeCloseTo(0.15 + progress * 0.45);
      expect(at(16)).toBeCloseTo(0.6 - progress * 0.45);
      expect(at(19)).toBeCloseTo(0.15);
    });
});
