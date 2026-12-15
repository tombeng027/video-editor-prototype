import { z } from "zod";
import { ClipAnimationsSchema } from "./animations.js";

export const CREATOR_EFFECT_FRAMES = 15;
export const CreatorLayoutSchema = z.enum(["whole", "vertical", "horizontal", "quarters"]);
export type CreatorLayout = z.infer<typeof CreatorLayoutSchema>;
export const CREATOR_REGION_COUNTS: Record<CreatorLayout, number> = {
  whole: 1, vertical: 2, horizontal: 2, quarters: 4,
};
export type CreatorRegion = { x: number; y: number; width: number; height: number };
export const CREATOR_LAYOUTS: Record<CreatorLayout, CreatorRegion[]> = {
  whole: [{ x: 0, y: 0, width: 1, height: 1 }],
  vertical: [{ x: 0, y: 0, width: 0.5, height: 1 }, { x: 0.5, y: 0, width: 0.5, height: 1 }],
  horizontal: [{ x: 0, y: 0, width: 1, height: 0.5 }, { x: 0, y: 0.5, width: 1, height: 0.5 }],
  quarters: [
    { x: 0, y: 0, width: 0.5, height: 0.5 }, { x: 0.5, y: 0, width: 0.5, height: 0.5 },
    { x: 0, y: 0.5, width: 0.5, height: 0.5 }, { x: 0.5, y: 0.5, width: 0.5, height: 0.5 },
  ],
};

const CreatorRegionSchema = ClipAnimationsSchema.refine((value) =>
  [value.entrance, value.exit].every((effect) => !effect ||
    ("durationFrames" in effect && effect.durationFrames === CREATOR_EFFECT_FRAMES)));
export const CreatorDesignSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().trim().min(1).max(80),
  layout: CreatorLayoutSchema,
  regions: z.array(CreatorRegionSchema).min(1).max(4),
}).refine((value) => value.regions.length === CREATOR_REGION_COUNTS[value.layout]);
export type CreatorDesign = z.infer<typeof CreatorDesignSchema>;

export const RegionalAnimationSchema = z.strictObject({
  version: z.literal(1),
  name: z.string().trim().min(1).max(80),
  layout: CreatorLayoutSchema,
  regions: z.array(ClipAnimationsSchema).min(1).max(4),
}).refine((value) => {
  if (value.regions.length !== CREATOR_REGION_COUNTS[value.layout]) return false;
  const entrance = new Set<number>();
  const exit = new Set<number>();
  for (const region of value.regions) {
    for (const [phase, durations] of [["entrance", entrance], ["exit", exit]] as const) {
      const effect = region[phase];
      if (effect && !("durationPercent" in effect)) return false;
      if (effect && "durationPercent" in effect) durations.add(effect.durationPercent);
    }
  }
  return entrance.size <= 1 && exit.size <= 1 &&
    (entrance.values().next().value ?? 0) + (exit.values().next().value ?? 0) <= 100 + 1e-9;
}, { message: "Regional animations require matching percentage durations and the correct number of regions." });
export type RegionalAnimation = z.infer<typeof RegionalAnimationSchema>;

export function regionalAnimationFromDesign(design: CreatorDesign, entrancePercent: number, exitPercent: number): RegionalAnimation {
  return RegionalAnimationSchema.parse({
    version: 1, name: design.name, layout: design.layout,
    regions: design.regions.map((region) => ({
      ...(region.entrance && { entrance: { id: region.entrance.id, version: 1, durationPercent: entrancePercent } }),
      ...(region.exit && { exit: { id: region.exit.id, version: 1, durationPercent: exitPercent } }),
    })),
  });
}

const DesignsSchema = z.array(CreatorDesignSchema).max(200).refine((items) =>
  new Set(items.map((item) => item.id)).size === items.length &&
  new Set(items.map((item) => item.name.toLowerCase())).size === items.length);
export const AnimationLibrarySchema = z.strictObject({
  version: z.literal(1),
  revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  lastOperationId: z.uuid().nullable(),
  designs: DesignsSchema,
});
export type AnimationLibrary = z.infer<typeof AnimationLibrarySchema>;
export const AnimationLibraryWriteSchema = z.strictObject({
  expectedRevision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER - 1),
  operationId: z.uuid(),
  designs: DesignsSchema,
});
export type AnimationLibraryWrite = z.infer<typeof AnimationLibraryWriteSchema>;
