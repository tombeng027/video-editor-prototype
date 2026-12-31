import { expect, it } from "vitest";
import { bounceSample } from "./bounceSample.js";
import { clipCanvasRect } from "./canvas.js";
import { ClipAnimationsSchema } from "./animations.js";

const frame = { width: 640, height: 360 };
const bounds = clipCanvasRect({ x: 0.7, y: 0.1, scale: 0.5, opacity: 0.6 }, frame, frame,
  { left: 0, top: 0.25, right: 0, bottom: 0 });

it("measures travel against the cropped and resized picture even when partly offscreen", () => {
  expect(bounds.height).toBe(0.375);
  expect(bounds.top).toBeLessThan(0);
  const { sample } = bounceSample(90, 20, bounds);
  const rest = bounds.top + bounds.height / 2;
  for (const [index, distance] of [[0, 0.2], [4, 0.15], [8, 0], [12, 0.06], [16, 0], [18, 0.02], [20, 0], [89, 0]] as const) {
    const { transform, tint } = sample(index);
    expect(transform.y).toBeCloseTo(rest - 0.375 * distance, 10);
    expect(transform.x).toBeCloseTo(0.7);
    expect([transform.scale, transform.opacity, tint]).toEqual([1, 1, 0]);
  }
});

it("keeps zero stationary, caps height and rejects invalid samples and incomplete saved settings", () => {
  const still = bounceSample(90, 0, bounds);
  expect(still.sample(0)).toEqual(still.sample(89));
  const high = bounceSample(90, 40, bounds);
  expect(high.sample(20).transform.y - high.sample(0).transform.y).toBeCloseTo(0.15);
  for (const height of [-1, 41, NaN]) expect(() => bounceSample(90, height, bounds)).toThrow(RangeError);
  expect(() => bounceSample(20, 20, bounds)).toThrow(RangeError);
  expect(() => still.sample(90)).toThrow(RangeError);
  expect(ClipAnimationsSchema.safeParse({ entrance: { id: "entrance.bounce", version: 1, durationFrames: 21 } }).success).toBe(false);
});

it("changes both rebounds without changing the fall, placement or drop height", () => {
  const heavy = bounceSample(90, 20, bounds, 0);
  const normal = bounceSample(90, 20, bounds);
  const springy = bounceSample(90, 20, bounds, 100);
  for (let frame = 0; frame <= 8; frame++) {
    expect(heavy.sample(frame)).toEqual(normal.sample(frame));
    expect(springy.sample(frame)).toEqual(normal.sample(frame));
  }
  const rest = heavy.sample(8);
  for (let frame = 8; frame < 90; frame++) expect(heavy.sample(frame)).toEqual(rest);
  for (const [index, fraction] of [[15, 0.16], [22, 0], [27, 0.12], [32, 0], [36, 0.06], [43, 0.03], [48, 0.015], [50, 0], [89, 0]] as const) {
    expect(rest.transform.y - springy.sample(index).transform.y).toBeCloseTo(bounds.height * fraction, 10);
  }
  for (const value of [-1, NaN, 101]) expect(() => bounceSample(90, 20, bounds, value)).toThrow(RangeError);
  expect(() => bounceSample(30, 20, bounds, 100)).toThrow(RangeError);
});

it("adds visible rebounds progressively and settles without changing the drop", () => {
  let previous = 0;
  for (let strength = 0; strength <= 100; strength++) {
    const { sample, rebounds, arcs } = bounceSample(90, 20, bounds, strength);
    const rest = sample(8).transform.y;
    const peaks: number[] = [];
    for (let frame = 9; frame < 89; frame++) {
      const y = sample(frame).transform.y;
      expect(y).toBeLessThanOrEqual(rest);
      if (y < sample(frame - 1).transform.y && y < sample(frame + 1).transform.y) peaks.push(rest - y);
    }
    expect(peaks.length).toBe(rebounds);
    expect(rebounds).toBeGreaterThanOrEqual(previous);
    expect(rebounds).toBeLessThanOrEqual(previous + 1);
    previous = rebounds;
    for (let i = 1; i < peaks.length; i++) expect(peaks[i]!).toBeLessThan(peaks[i - 1]!);
    expect(arcs.at(-1)!.end).toBeLessThanOrEqual(50);
    expect(sample(50)).toEqual(sample(8));
  }
  expect([0, 25, 50, 60, 75, 100].map(value => bounceSample(90, 20, bounds, value).rebounds))
    .toEqual([0, 1, 2, 3, 4, 5]);
  expect(bounceSample(90, 0, bounds, 100).rebounds).toBe(0);
});
