import { z } from "zod";
import { ClipAnimationsSchema } from "./animations.js";

export const CREATOR_EFFECT_FRAMES = 15;
export const CreatorLayoutSchema = z.enum(["whole", "vertical", "horizontal", "quarters"]);
export type CreatorLayout = z.infer<typeof CreatorLayoutSchema>;
export const CREATOR_REGION_COUNTS: Record<CreatorLayout, number> = {
  whole: 1, vertical: 2, horizontal: 2, quarters: 4,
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
