import { bounceCurve, bounceLift } from "./bounceCurve.js";
import { motionDeltas, NORMAL_TRANSFORM } from "./animations.js";
import type { CanvasRect } from "./canvas.js";

// Sample-only at 30 fps. A quadratic drop and diminishing ballistic arcs give the
// impacts a sharp change of direction without stretching the picture.
export function bounceSample(frames: number, heightPercent: number, bounds: CanvasRect, bounciness = 50) {
  if (!Number.isSafeInteger(frames) || frames <= 8 || !Number.isFinite(bounciness) || bounciness < 0 || bounciness > 100 ||
      !Number.isFinite(heightPercent) ||
      heightPercent < 0 || heightPercent > 40 || !Number.isFinite(bounds.height) || bounds.height <= 0) {
    throw new RangeError("Invalid Bounce sample duration, height or bounds");
  }
  const base = { ...NORMAL_TRANSFORM, x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
  const curve = bounceCurve(heightPercent, bounciness);
  const arcs = curve.arcs.map(arc => ({ ...arc, height: arc.height * bounds.height }));
  if (frames <= curve.end) throw new RangeError("Bounce sample ends before settling");
  const sample = (frame: number) => {
    if (!Number.isInteger(frame) || frame < 0 || frame >= frames) throw new RangeError("Frame outside Bounce sample");
    const offset = -bounceLift(arcs, frame);
    const delta = motionDeltas({ y: { offset } }, base);
    return { transform: { ...base, y: base.y + delta.y }, tint: 0 };
  };
  return { arcs, sample, rebounds: arcs.length - 1, inspect: arcs[1]?.peak ?? arcs[0]!.end };
}
