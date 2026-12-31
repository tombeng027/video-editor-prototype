import { expect, it } from "vitest";
import { popSample } from "./popSample.js";
import { ClipAnimationsSchema } from "./animations.js";

it("starts small, overshoots, settles and reverses around the same pivot", () => {
  const { sample } = popSample(90, 8);
  for (const [frame, scale] of [[0, 0.7], [4, 0.89], [8, 1.08], [11, 1.04], [14, 1], [44, 1]] as const) {
    for (const index of [frame, 89 - frame]) {
      const { transform, tint } = sample(index);
      expect(transform.scale).toBeCloseTo(scale, 10);
      expect(transform).toMatchObject({ x: 0.5, y: 0.5, opacity: 1 });
      expect(tint).toBe(0);
    }
  }
  expect(popSample(90, 0).sample(8).transform.scale).toBe(1);
  expect(popSample(90, 20).sample(8).transform.scale).toBe(1.2);
});

it("rejects invalid settings and keeps adjustable overshoot out of the v1 preset", () => {
  for (const peak of [-1, 21, NaN]) expect(() => popSample(90, peak)).toThrow(RangeError);
  expect(() => popSample(29, 8)).toThrow(RangeError);
  expect(() => popSample(90, 8).sample(90)).toThrow(RangeError);
  expect(ClipAnimationsSchema.safeParse({ entrance: { id: "entrance.pop", version: 1, durationFrames: 15, overshootPercent: 12 } }).success).toBe(false);
});
