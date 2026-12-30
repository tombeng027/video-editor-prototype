import { CREATOR_EFFECT_FRAMES } from "./animationLibrary.js";
import { motionDeltas, NORMAL_TRANSFORM, POP_MAX, popPeak } from "./animations.js";

// Isolated Motion Lab experiment. No preset ID, project field or user file input.
export function popSample(frames: number, overshoot: number) {
  if (!Number.isSafeInteger(frames) || frames < 2 * CREATOR_EFFECT_FRAMES ||
      !Number.isFinite(overshoot) || overshoot < 0 || overshoot > POP_MAX) {
    throw new RangeError("Invalid Pop sample duration or overshoot");
  }
  const end = CREATOR_EFFECT_FRAMES - 1;
  const peak = popPeak(end);
  const atScale = (scaleDelta: number) => 1 + motionDeltas({ scaleDelta }, NORMAL_TRANSFORM).scale;
  const high = atScale(overshoot / 100);
  const low = atScale(-0.3);
  const points = [
    { frame: 0, scale: low }, { frame: peak, scale: high }, { frame: end, scale: 1 },
    { frame: frames - 1 - end, scale: 1 }, { frame: frames - 1 - peak, scale: high },
    { frame: frames - 1, scale: low },
  ] as const;

  const sample = (frame: number) => {
    if (!Number.isInteger(frame) || frame < 0 || frame >= frames) throw new RangeError("Frame outside Pop sample");
    const index = points.findIndex(point => point.frame >= frame);
    const to = points[index]!;
    const from = points[index - 1];
    let scale = to.scale;
    if (from && frame !== to.frame) {
      const p = (frame - from.frame) / (to.frame - from.frame);
      scale = from.scale + (to.scale - from.scale) * p * p * (3 - 2 * p);
    }
    return { transform: { ...NORMAL_TRANSFORM, scale }, tint: 0 };
  };
  return { points, sample };
}
