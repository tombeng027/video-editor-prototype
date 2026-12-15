import { z } from "zod";
import { animationDurationError, animationFrames, ClipAnimationsSchema, type ClipAnimations } from "./animations.js";
import { CREATOR_REGION_COUNTS, CreatorLayoutSchema } from "./animationLibrary.js";

const effect = z.number().int().min(1).max(100).optional();
const phase = z.strictObject({ shake: effect, tint: effect });

/** Transient experiment settings, deliberately separate from saved animation schemas. */
export const ComplementaryExperimentSchema = z.strictObject({
  entrance: phase,
  exit: phase,
});
export type ComplementaryExperiment = z.infer<typeof ComplementaryExperimentSchema>;
export const COMPLEMENTARY_SHAKE_FRACTION = 0.02;
export const COMPLEMENTARY_TINT_AMOUNT = 0.35;

export const ComplementarySampleRequestSchema = z.strictObject({
  layout: CreatorLayoutSchema,
  animations: z.array(ClipAnimationsSchema).min(1).max(4),
  effects: z.array(ComplementaryExperimentSchema).min(1).max(4),
}).refine((value) => value.animations.length === CREATOR_REGION_COUNTS[value.layout] &&
  value.effects.length === value.animations.length &&
  value.animations.every((animation) => !animationDurationError(animation, 90)));
export type ComplementarySampleRequest = z.infer<typeof ComplementarySampleRequestSchema>;

export function complementaryWindow(
  animations: ClipAnimations, clipFrames: number, phaseName: "entrance" | "exit", percent: number | undefined,
) {
  const length = animationFrames(animations, clipFrames)[phaseName];
  if (!animations[phaseName] || length < 2 || percent === undefined) return undefined;
  const duration = Math.min(length, Math.max(2, Math.round(length * percent / 100)));
  const start = phaseName === "entrance" ? 0 : clipFrames - duration;
  return { start, end: start + duration - 1, entering: phaseName === "entrance" };
}

/** Strength fades toward the steady section and is zero outside the selected window. */
export function complementaryStrength(
  animations: ClipAnimations, clipFrames: number, frame: number, phaseName: "entrance" | "exit", percent: number | undefined,
) {
  const window = complementaryWindow(animations, clipFrames, phaseName, percent);
  if (!window || frame < window.start || frame > window.end) return 0;
  const progress = (frame - window.start) / (window.end - window.start);
  const smooth = progress * progress * (3 - 2 * progress);
  return window.entering ? 1 - smooth : smooth;
}

export function complementaryShakeAxis(animations: ClipAnimations, phaseName: "entrance" | "exit"): "x" | "y" {
  const id = animations[phaseName]?.id;
  return id?.endsWith(".slide-left") || id?.endsWith(".slide-right") ? "y" : "x";
}

export function complementaryAt(
  animations: ClipAnimations, clipFrames: number, frame: number, settings: ComplementaryExperiment,
) {
  const shake = (axis: "x" | "y") =>
    (["entrance", "exit"] as const).reduce((sum, phaseName) => {
      if (complementaryShakeAxis(animations, phaseName) !== axis) return sum;
      const percent = settings[phaseName].shake;
      const window = complementaryWindow(animations, clipFrames, phaseName, percent);
      if (!window) return sum;
      // A two-frame envelope has no interior frame for the regular oscillation.
      const oscillation = window.end - window.start === 1 ? 1 : Math.sin(frame * Math.PI / 2);
      return sum + oscillation * complementaryStrength(animations, clipFrames, frame, phaseName, percent);
    }, 0);
  return {
    shakeX: shake("x"),
    shakeY: shake("y"),
    tint: complementaryStrength(animations, clipFrames, frame, "entrance", settings.entrance.tint) +
      complementaryStrength(animations, clipFrames, frame, "exit", settings.exit.tint),
  };
}
