import { describe, expect, it } from "vitest";
import { animatedTransform, type ClipAnimations } from "./animations.js";
import { CREATOR_LAYOUTS } from "./animationLibrary.js";
import { prepareRegionEffects } from "./regionEffects.js";

const region = CREATOR_LAYOUTS.quarters[3]!;
const animations: ClipAnimations = {
  entrance: { id: "entrance.slide-left", version: 1, durationPercent: 25 },
  exit: { id: "exit.fade", version: 1, durationPercent: 25 },
};
const base = { x: 0.75, y: 0.75, scale: 1, opacity: 1 };
const effects = { entrance: { shake: 100, tint: 100 }, exit: { tint: 50 } };

describe("isolated region composition", () => {
  it("preserves every base frame, including travel outside the source region", () => {
    const { sample } = prepareRegionEffects({ animations }, 20, region, 16 / 9);
    for (let frame = 0; frame < 20; frame++) {
      expect(sample(frame)).toEqual({ transform: animatedTransform(animations, 20, frame, base), tint: 0 });
    }
  });

  it.each([16 / 9, 9 / 16])("keeps slide travel and alpha while shaking vertically at aspect %s", aspect => {
    const { sample } = prepareRegionEffects({ animations, effects }, 20, region, aspect);
    const original = animatedTransform(animations, 20, 1, base);
    const result = sample(1);
    expect(result.transform.x).toBe(original.x);
    expect((result.transform.y - original.y) / aspect).toBeCloseTo(0.02 * 0.84375);
    expect(result.tint).toBeCloseTo(0.35 * 0.84375);
    expect(sample(4).tint).toBe(0);
    expect(sample(10)).toEqual({ transform: base, tint: 0 });
    expect(sample(17).tint).toBe(0);
    expect(sample(18).tint).toBeCloseTo(0.175);
    expect(sample(19)).toMatchObject({ tint: 0.35, transform: { opacity: 0 } });
    expect(sample(1)).toEqual(result);
  });

  it("uses the two-frame minimum and rejects sampling beyond the clip", () => {
    const short = prepareRegionEffects({ animations, effects }, 4, region, 1);
    expect(short.inactivePhases).toEqual(["entrance", "exit"]);
    expect([0, 1, 2, 3].map(frame => short.sample(frame).tint)).toEqual([0, 0, 0, 0]);
    const half = {
      entrance: { ...animations.entrance, durationPercent: 50 },
      exit: { ...animations.exit, durationPercent: 50 },
    };
    const { sample, inactivePhases } = prepareRegionEffects({ animations: half, effects }, 4, region, 1);
    expect(inactivePhases).toEqual([]);
    expect([0, 1, 2, 3].map(frame => sample(frame).tint)).toEqual([0.35, 0, 0, 0.35]);
    expect(() => sample(4)).toThrow(RangeError);
    const fixed = { entrance: { id: "entrance.fade", version: 1, durationFrames: 15 } };
    expect(() => prepareRegionEffects({ animations: fixed }, 3, region, 1)).toThrow(RangeError);
  });

  it.each([{ shake: 0 }, { tint: 101 }, { shake: 1.5 }, { glow: 1 }])("rejects invalid controls %j", entrance => {
    expect(() => prepareRegionEffects({ animations, effects: { entrance, exit: {} } }, 20, region, 1)).toThrow();
  });

  it("rejects effects without their phase", () => {
    expect(() => prepareRegionEffects({ animations: {}, effects }, 20, region, 1)).toThrow(/base animation/);
  });
});
