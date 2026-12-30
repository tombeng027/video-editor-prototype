import { z } from "zod";
import { animatedTransform, animationDurationError, animationFrames, ClipAnimationsSchema } from "./animations.js";
import { COMPLEMENTARY_SHAKE_FRACTION, COMPLEMENTARY_TINT_AMOUNT, complementaryAt } from "./complementaryExperiment.js";
import { RegionEffectsSchema, type CreatorRegion } from "./animationLibrary.js";

// Internal comparison contract only. No project, preset or library reader accepts this wrapper.
const regionDraft = z.strictObject({
  animations: ClipAnimationsSchema,
  effects: RegionEffectsSchema.optional(),
}).superRefine(({ animations, effects }, ctx) => {
  for (const phase of ["entrance", "exit"] as const) {
    const values = effects?.[phase];
    if (!animations[phase] && (values?.shake !== undefined || values?.tint !== undefined)) {
      ctx.addIssue({ code: "custom", path: ["effects", phase], message: "Choose a base animation first." });
    }
  }
});

/** Validate once before sampling. Positions are canvas fractions, tint mixes red without changing alpha. */
export function prepareRegionEffects(input: unknown, clipFrames: number, region: CreatorRegion, aspect: number) {
  if (!Number.isSafeInteger(clipFrames) || clipFrames < 1 || !Number.isFinite(aspect) || aspect <= 0) {
    throw new RangeError("Invalid clip length or canvas aspect ratio.");
  }
  const { animations, effects } = regionDraft.parse(input);
  const error = animationDurationError(animations, clipFrames);
  if (error) throw new RangeError(error);
  const base = { x: region.x + region.width / 2, y: region.y + region.height / 2, scale: 1, opacity: 1 };
  const lengths = animationFrames(animations, clipFrames);
  const inactivePhases = (["entrance", "exit"] as const).filter(phase => {
    const values = effects?.[phase];
    return lengths[phase] < 2 && (values?.shake !== undefined || values?.tint !== undefined);
  });
  const sample = (frame: number, pose = base, bounds: { width: number; height: number } = region) => {
    if (!Number.isInteger(frame) || frame < 0 || frame >= clipFrames) throw new RangeError("Frame outside clip.");
    const transform = animatedTransform(animations, clipFrames, frame, pose, undefined, {
      region: true, width: bounds.width / pose.scale, height: bounds.height / pose.scale,
    });
    // The pose scale supplies offscreen travel clearance. The caller already sized the region.
    transform.scale /= pose.scale;
    if (!effects) return { transform, tint: 0 };
    const { shakeX, shakeY, tint } = complementaryAt(animations, clipFrames, frame, effects);
    // Both axes use the same physical distance, measured against canvas width.
    transform.x += shakeX * COMPLEMENTARY_SHAKE_FRACTION;
    transform.y += shakeY * COMPLEMENTARY_SHAKE_FRACTION * aspect;
    return { transform, tint: tint * COMPLEMENTARY_TINT_AMOUNT };
  };
  return { sample, inactivePhases };
}
