import { bounceCurve, bounceLift, timedBounce } from "./bounceCurve.js";
import { z } from "zod";
import type { Transform } from "./project.js";
import { easedProgress, ZoomEasingSchema, zoomStateAt, type ClipZoom } from "./zoom.js";

// Catalog-only instructions. Saved designs still reference a versioned preset ID.
// Offsets are normalized displacements from the resting pose. Only explicit
// edge targets depend on the canvas boundary and the moving object's clearance.
type Travel = { readonly offset: number } | { readonly edge: 0 | 1 };
type Motion = Readonly<{ x?: Travel; y?: Travel; scaleDelta?: number; opacityDelta?: number }>;
const fade = { opacityDelta: -1 } as const;
const zoom = { scaleDelta: -0.2 } as const;
const left = { x: { edge: 0 } } as const;
const right = { x: { edge: 1 } } as const;
const below = { y: { edge: 1 } } as const;

type AnimationDefinition = {
  id: string; version: 1; phase: "entrance" | "exit"; name: string;
  description: string; motion: Motion;
  defaultSeconds: number;
};
const definitions = [
  { id: "entrance.fade", version: 1, phase: "entrance", name: "Fade in", description: "Smoothly reveal the clip from transparent.", motion: fade, defaultSeconds: 0.5 },
  { id: "entrance.zoom", version: 1, phase: "entrance", name: "Zoom in", description: "Grow from 80% to the saved clip size.", motion: zoom, defaultSeconds: 0.5 },
  { id: "entrance.slide-left", version: 1, phase: "entrance", name: "Slide from left", description: "Move from fully outside the left canvas edge.", motion: left, defaultSeconds: 0.5 },
  { id: "entrance.slide-right", version: 1, phase: "entrance", name: "Slide from right", description: "Move from fully outside the right canvas edge.", motion: right, defaultSeconds: 0.5 },
  { id: "entrance.rise", version: 1, phase: "entrance", name: "Rise from below", description: "Move up from fully below the canvas.", motion: below, defaultSeconds: 0.5 },
  { id: "exit.fade", version: 1, phase: "exit", name: "Fade out", description: "Smoothly hide the clip into transparency.", motion: fade, defaultSeconds: 0.5 },
  { id: "exit.zoom", version: 1, phase: "exit", name: "Zoom out", description: "Shrink from the saved clip size to 80%.", motion: zoom, defaultSeconds: 0.5 },
  { id: "exit.slide-left", version: 1, phase: "exit", name: "Slide to left", description: "Move fully outside the left canvas edge.", motion: left, defaultSeconds: 0.5 },
  { id: "exit.slide-right", version: 1, phase: "exit", name: "Slide to right", description: "Move fully outside the right canvas edge.", motion: right, defaultSeconds: 0.5 },
  { id: "exit.drop", version: 1, phase: "exit", name: "Drop downward", description: "Move fully below the canvas.", motion: below, defaultSeconds: 0.5 },
] as const satisfies readonly AnimationDefinition[];

export type AnimationId = typeof definitions[number]["id"];
export const ANIMATION_CATALOG: readonly (AnimationDefinition & { id: AnimationId })[] = definitions;

export function animationDefinition(phase: AnimationDefinition["phase"], id: string, version: number) {
  return ANIMATION_CATALOG.find(item => item.phase === phase && item.id === id && item.version === version);
}

// Keep the portable Motion Lab vocabulary independent of clip-only presets.
const clipDefinitions = [
  ...definitions.map(item => item.id === "exit.zoom" ? { ...item, name: "Zoom out to 80%" } : item),
  { id: "exit.shrink", version: 1, phase: "exit", name: "Zoom out", description: "Shrink to zero around the cropped picture’s center.", motion: { scaleDelta: -1 }, defaultSeconds: 0.5 },
  { id: "entrance.bounce", version: 1, phase: "entrance", name: "Bounce", description: "Drop from above and rebound relative to the cropped picture height.", motion: {}, defaultSeconds: 0.7 },
  { id: "entrance.pop", version: 1, phase: "entrance", name: "Pop in", description: "Grow from 70%, overshoot by 8% and settle.", motion: {}, defaultSeconds: 0.5 },
  { id: "exit.pop", version: 1, phase: "exit", name: "Pop out", description: "Expand by 8% then shrink to 70%.", motion: {}, defaultSeconds: 0.5 },
] as const satisfies readonly AnimationDefinition[];
export const CLIP_ANIMATION_CATALOG: readonly (AnimationDefinition & { id: typeof clipDefinitions[number]["id"] })[] = clipDefinitions;

// Regular Properties exposes one Zoom per phase. Preserve the v1 catalog for
// existing clips and portable designs, including the former zero-scale exit.
export const POP_DEFAULT = 8;
export const POP_MAX = 20;
export const SlideDirectionSchema = z.enum(["top-left", "top", "top-right", "left", "right", "bottom-left", "bottom", "bottom-right"]);
export type SlideDirection = z.infer<typeof SlideDirectionSchema>;
export function slideDirection(id?: string): SlideDirection | undefined {
  switch (id) {
    case "entrance.slide-left": case "exit.slide-left": return "left";
    case "entrance.slide-right": case "exit.slide-right": return "right";
    case "entrance.rise": case "exit.drop": return "bottom";
    default: return undefined;
  }
}

function slideMotion(direction: SlideDirection): Motion {
  return {
    ...(direction.includes("left") ? { x: { edge: 0 as const } } : direction.includes("right") ? { x: { edge: 1 as const } } : {}),
    ...(direction.includes("top") ? { y: { edge: 0 as const } } : direction.includes("bottom") ? { y: { edge: 1 as const } } : {}),
  };
}

const configurableOptions = [
  { id: "entrance.slide", phase: "entrance", version: 2, name: "Slide in", defaultSeconds: 0.5,
    description: "Move from the chosen edge toward the edited position." },
  { id: "exit.slide", phase: "exit", version: 2, name: "Slide out", defaultSeconds: 0.5,
    description: "Move toward the chosen edge from the edited position." },
  { id: "entrance.fade", phase: "entrance", version: 2, name: "Fade in", defaultSeconds: 0.5,
    description: "Fade from the starting opacity to the edited opacity." },
  { id: "exit.fade", phase: "exit", version: 2, name: "Fade out", defaultSeconds: 0.5,
    description: "Fade from the edited opacity to the ending opacity." },
  { id: "entrance.pop", phase: "entrance", version: 2, name: "Pop in", defaultSeconds: 0.5,
    description: "Grow from 70%, overshoot the edited size and settle." },
  { id: "exit.pop", phase: "exit", version: 2, name: "Pop out", defaultSeconds: 0.5,
    description: "Expand beyond the edited size before shrinking to 70%." },
  { id: "entrance.zoom", phase: "entrance", version: 2, name: "Zoom in", defaultSeconds: 0.5,
    description: "Grow from the starting scale to the edited picture size." },
  { id: "exit.zoom", phase: "exit", version: 2, name: "Zoom out", defaultSeconds: 0.5,
    description: "Shrink from the edited picture size to the ending scale." },
] as const;
export const CLIP_ANIMATION_OPTIONS = [
  ...configurableOptions,
  ...CLIP_ANIMATION_CATALOG.filter(item => item.id === "entrance.bounce"),
];
export const CLIP_ANIMATION_VERSIONS = [...CLIP_ANIMATION_CATALOG, ...configurableOptions];

export function zoomEndpoint(saved: ClipAnimations["entrance"] | ClipAnimations["exit"]) {
  if (saved && "scalePercent" in saved) return saved.scalePercent;
  return saved?.id === "entrance.zoom" || saved?.id === "exit.zoom" ? 80 : 0;
}

export function popOvershoot(saved: ClipAnimations["entrance"] | ClipAnimations["exit"]) {
  return saved && "overshootPercent" in saved ? saved.overshootPercent : POP_DEFAULT;
}

export function popPeak(end: number) {
  return Math.max(1, Math.min(end - 1, Math.round(end * 0.6)));
}

const EntranceIdSchema = z.enum(clipDefinitions.filter(item => item.phase === "entrance" && item.id !== "entrance.bounce").map(item => item.id));
const ExitIdSchema = z.enum(clipDefinitions.filter(item => item.phase === "exit").map(item => item.id));
const frames = z.number().int().min(2).max(Number.MAX_SAFE_INTEGER);
const percent = z.number().gt(0).max(100);
// durationPercent rescales with trim/speed; durationFrames is the earlier fixed-length form, still readable.
const end = <T extends z.ZodType>(id: T) => z.union([
  z.strictObject({ id, version: z.literal(1), durationPercent: percent }),
  z.strictObject({ id, version: z.literal(1), durationFrames: frames }),
]);
const bounceFields = {
  id: z.literal("entrance.bounce"), version: z.literal(1),
  heightPercent: z.number().min(0).max(40), bounciness: z.number().min(0).max(100),
};
const configuredEnd = <T extends "entrance" | "exit">(phase: T) => {
  const timed = <S extends z.ZodRawShape>(settings: S) => {
    const fields = { ...settings, version: z.literal(2), easing: ZoomEasingSchema.optional() };
    return z.union([z.strictObject({ ...fields, durationPercent: percent }), z.strictObject({ ...fields, durationFrames: frames })]);
  };
  const amount = z.number().min(0).max(100);
  return z.union([
    timed({ id: z.literal(`${phase}.zoom` as const), scalePercent: amount }),
    timed({ id: z.literal(`${phase}.pop` as const), overshootPercent: amount.max(POP_MAX) }),
    timed({ id: z.literal(`${phase}.fade` as const), opacityPercent: amount }),
    timed({ id: z.literal(`${phase}.slide` as const), direction: SlideDirectionSchema, distancePercent: amount }),
  ]);
};
export const ClipAnimationsSchema = z.strictObject({
  entrance: z.union([end(EntranceIdSchema), configuredEnd("entrance"), z.strictObject({ ...bounceFields, durationPercent: percent }),
    z.strictObject({ ...bounceFields, durationFrames: frames })]).optional(),
  exit: z.union([end(ExitIdSchema), configuredEnd("exit")]).optional(),
}).refine((value) => percentOf(value.entrance) + percentOf(value.exit) <= 100 + 1e-9,
  { message: "Entrance and exit together cannot exceed 100% of the clip." });
function percentOf(saved: { durationPercent: number } | { durationFrames: number } | undefined) {
  return saved && "durationPercent" in saved ? saved.durationPercent : 0;
}
export type ClipAnimations = z.infer<typeof ClipAnimationsSchema>;
export const NORMAL_TRANSFORM: Transform = { x: 0.5, y: 0.5, scale: 1, opacity: 1 };

/** Whole-frame lengths for a clip. Percentages round to frames and the exit yields to the entrance. */
export function animationFrames(animations: ClipAnimations | undefined, clipFrames: number) {
  const length = (saved: ClipAnimations["entrance"] | ClipAnimations["exit"]) => !saved ? 0
    : "durationFrames" in saved ? saved.durationFrames : Math.round(clipFrames * saved.durationPercent / 100);
  const entrance = length(animations?.entrance);
  const exit = animations?.exit && "durationPercent" in animations.exit
    ? Math.max(0, Math.min(length(animations.exit), clipFrames - entrance)) : length(animations?.exit);
  return { entrance, exit };
}

export function animationDurationError(animations: ClipAnimations | undefined, clipFrames: number): string | undefined {
  const parsed = ClipAnimationsSchema.safeParse(animations ?? {});
  if (!parsed.success) {
    return parsed.error.issues.some((issue) => issue.code === "custom")
      ? "Entrance and exit together cannot exceed 100% of the clip."
      : "Choose a listed animation with a supported version and a length from 1% to 100% of the clip.";
  }
  const { entrance, exit } = animationFrames(parsed.data, clipFrames);
  for (const phase of ["entrance", "exit"] as const) {
    const item = parsed.data[phase];
    if (item && (item.version === 2 || item.id === "exit.shrink") && !item.id.endsWith(".pop") &&
        (phase === "entrance" ? entrance : exit) < 2) {
      const name = CLIP_ANIMATION_VERSIONS.find(preset => preset.id === item.id)?.name;
      return `${name} needs at least two frames. Increase its length or shorten the other phase.`;
    }
  }
  const first = parsed.data.entrance;
  if (first?.id === "entrance.bounce") {
    const { minimumFrames } = bounceCurve(first.heightPercent, first.bounciness);
    if (entrance < minimumFrames) return `Bounce needs at least ${minimumFrames} frames. Increase its length or lower bounciness.`;
  }
  for (const phase of ["entrance", "exit"] as const) {
    if (parsed.data[phase]?.id === phase + ".pop" && (phase === "entrance" ? entrance : exit) < 3) {
      return "Pop needs at least three frames. Increase its length or free up space on the clip.";
    }
  }
  if (entrance + exit > clipFrames) {
    return "Entrance and exit durations together cannot exceed the clip length. Shorten or remove an animation before trimming, splitting or speeding up this clip.";
  }
  return undefined;
}

/** Re-expresses a percentage so the effect keeps its frame length on a shorter split half. */
export function rescaleAnimation<T extends NonNullable<ClipAnimations["entrance"] | ClipAnimations["exit"]>>(
  saved: T, fromFrames: number, toFrames: number): T {
  if (!("durationPercent" in saved) || toFrames <= 0) return saved;
  return { ...saved, durationPercent: Math.min(100, Number((saved.durationPercent * fromFrames / toFrames).toFixed(6))) };
}

export function motionDeltas(motion: Motion, base: Transform, geometry?: MotionGeometry) {
  const axis = (key: "x" | "y") => {
    const travel = motion[key];
    if (!travel) return 0;
    if ("offset" in travel) return travel.offset;
    return travel.edge + edgeAnchor(key, travel.edge, geometry) * base.scale - base[key];
  };
  return {
    x: axis("x"), y: axis("y"),
    scale: motion.scaleDelta ?? 0, opacity: motion.opacityDelta ?? 0,
  };
}

/** Shared normalized deltas and frame endpoints for preview and FFmpeg expression generation. */
export function animationEnvelopes(animations: ClipAnimations | undefined, clipFrames: number, base: Transform = NORMAL_TRANSFORM, geometry?: MotionGeometry) {
  const lengths = animationFrames(animations, clipFrames);
  return (["entrance", "exit"] as const).flatMap((phase) => {
    const saved = animations?.[phase];
    if (!saved) return [];
    const definition = CLIP_ANIMATION_VERSIONS.find(item => item.phase === phase && item.id === saved.id && item.version === saved.version);
    if (!definition) throw new Error("Unsupported animation preset or version.");
    const motion: Motion = "motion" in definition ? definition.motion
      : "scalePercent" in saved ? { scaleDelta: saved.scalePercent / 100 - 1 }
      : "opacityPercent" in saved ? { opacityDelta: saved.opacityPercent / 100 - 1 }
      : "direction" in saved ? slideMotion(saved.direction) : {};
    const frames = lengths[phase];
    // A percentage of a very short clip can round below two frames; such an effect is not shown.
    if (frames < 2) return [];
    const start = phase === "entrance" ? 0 : clipFrames - frames;
    return [{
      start, end: start + frames - 1, entering: phase === "entrance",
      bounce: saved.id === "entrance.bounce" ? timedBounce(saved.heightPercent, saved.bounciness, frames) : undefined,
      pop: saved.id === phase + ".pop" && frames >= 3 ? { peak: popPeak(frames - 1), low: 0.7, high: 1 + popOvershoot(saved) / 100 } : undefined,
      easing: saved.version === 2 ? saved.easing ?? "smoothstep" : "smoothstep" as const,
      travel: "distancePercent" in saved ? saved.distancePercent / 100 : 1,
      directional: "direction" in saved,
      motion,
      ...motionDeltas(motion, base, geometry?.region && saved.version === 1 ? undefined : geometry),
    }];
  });
}

export type MotionGeometry = {
  width: number; height: number; pivotX?: number; pivotY?: number; objectWidth?: number; objectHeight?: number; region?: boolean;
};

/** Distance from a canvas edge to the original source center, at unit scale. */
export function edgeAnchor(axis: "x" | "y", edge: 0 | 1, geometry?: MotionGeometry) {
  const extent = axis === "x" ? geometry?.objectWidth ?? geometry?.width : geometry?.objectHeight ?? geometry?.height;
  const pivot = axis === "x" ? geometry?.pivotX : geometry?.pivotY;
  return (edge - 0.5) * (extent ?? 1) - (pivot ?? 0);
}

export function animatedTransform(animations: ClipAnimations | undefined, clipFrames: number, frame: number,
  base: Transform = NORMAL_TRANSFORM, zoomRanges?: readonly ClipZoom[],
  focusGeometry?: MotionGeometry): Transform {
  const zoomState = zoomStateAt(zoomRanges, clipFrames, frame);
  const result = { ...base, scale: base.scale * zoomState.scale };
  if (focusGeometry) {
    result.x += (0.5 - zoomState.focus.x) * focusGeometry.width * result.scale;
    result.y += (0.5 - zoomState.focus.y) * focusGeometry.height * result.scale;
  }
  let scaleFactor = 1;
  for (const envelope of animationEnvelopes(animations, clipFrames, result, focusGeometry)) {
    if (envelope.bounce) {
      result.y -= bounceLift(envelope.bounce, frame - envelope.start) * (focusGeometry?.objectHeight ?? focusGeometry?.height ?? 1) * result.scale;
      continue;
    }
    if (envelope.pop) {
      const { peak, low, high } = envelope.pop;
      const local = envelope.entering ? frame - envelope.start : envelope.end - frame;
      const end = envelope.end - envelope.start;
      if (local >= 0 && local <= end) {
        const t = local <= peak ? local / peak : (local - peak) / (end - peak);
        const smooth = envelope.entering ? easedProgress(envelope.easing, t) : 1 - easedProgress(envelope.easing, 1 - t);
        scaleFactor = local <= peak ? low + (high - low) * smooth : high + (1 - high) * smooth;
      }
      continue;
    }
    const p = Math.min(1, Math.max(0, (frame - envelope.start) / (envelope.end - envelope.start)));
    const smooth = easedProgress(envelope.easing, p);
    const weight = (envelope.entering ? 1 - smooth : smooth) * envelope.travel;
    result.x += envelope.x * weight;
    result.y += envelope.y * weight;
    scaleFactor *= 1 + envelope.scale * weight;
    result.opacity *= 1 + envelope.opacity * weight;
  }
  if (scaleFactor !== 1) {
    result.x += (focusGeometry?.pivotX ?? 0) * result.scale * (1 - scaleFactor);
    result.y += (focusGeometry?.pivotY ?? 0) * result.scale * (1 - scaleFactor);
    result.scale *= scaleFactor;
  }
  return result;
}
