import { expect, it } from "vitest";
import { prepareTrial, type MotionTrial } from "./motionTrial.js";

const bounce: MotionTrial = { kind: "trial", name: "Bounce", amount: 20, bounciness: 50 };
const pop: MotionTrial = { ...bounce, name: "Pop", amount: 8 };

it("trial measures the complete motion before allowing short clips", () => {
  const fps = { num: 30, den: 1 };
  expect(prepareTrial(bounce, { fps, frames: 20 })).toBeNull();
  expect(prepareTrial(bounce, { fps, frames: 21 })?.(20).lift).toBe(0);
  expect(prepareTrial({ ...bounce, bounciness: 100 }, { fps, frames: 21 })).toBeNull();
  expect(prepareTrial(pop, { fps, frames: 28 })).toBeNull();
  expect(prepareTrial(pop, { fps, frames: 29 })?.(14).scale).toBe(1);
});

it.each([[24, 1], [60, 1], [30000, 1001]])("trial anchors to both ends at %i/%i without looping", (num, den) => {
  const target = { fps: { num, den }, frames: 601 };
  const peak = Math.round(8 * num / (30 * den));
  const scale = prepareTrial(pop, target)!;
  expect(scale(peak).scale).toBe(1.08);
  expect(scale(600 - peak).scale).toBe(1.08);
  expect(scale(300).scale).toBe(1);
  const drop = prepareTrial(bounce, target)!;
  expect(drop(0).lift).toBeCloseTo(0.2);
  expect(drop(peak).lift).toBe(0);
  expect(drop(600).lift).toBe(0);
});
