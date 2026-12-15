import type { CreatorLayout } from "@ve/schema";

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
