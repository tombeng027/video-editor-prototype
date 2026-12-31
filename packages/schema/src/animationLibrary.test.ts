import { describe, expect, it } from "vitest";
import { CREATOR_LAYOUTS, CreatorLayoutSchema, CreatorDesignSchema, RegionalAnimationSchema, regionalAnimationFromDesign, tryRegionalAnimation } from "./animationLibrary.js";

const design = CreatorDesignSchema.parse({
  id: "102b0c5c-9114-4bd2-8b90-2f5ed6ac4308", name: "Split", layout: "vertical",
  regions: [
    { entrance: { id: "entrance.fade", version: 1, durationFrames: 15 } },
    { exit: { id: "exit.drop", version: 1, durationFrames: 15 } },
  ],
});

describe("regional design conversion", () => {
  it.each([{ shake: 0 }, { tint: 101 }, { shake: 2.5 }, { unsupported: 50 }])("rejects invalid saved controls %j", entrance => {
    const effects = { entrance, exit: {} };
    const snapshot = regionalAnimationFromDesign(design, 20, 20);
    for (const [schema, source] of [[CreatorDesignSchema, design], [RegionalAnimationSchema, snapshot]] as const) {
      expect(schema.safeParse({ ...source, regions: [{ ...source.regions[0], effects }, source.regions[1]] }).success).toBe(false);
    }
  });

  it("rejects phase effects without a matching base in saved designs and projects", () => {
    const effects = { entrance: {}, exit: { shake: 25 } };
    const snapshot = regionalAnimationFromDesign(design, 20, 20);
    expect(CreatorDesignSchema.safeParse({ ...design, regions: [{ ...design.regions[0], effects }, {}] }).success).toBe(false);
    expect(RegionalAnimationSchema.safeParse({ ...snapshot, regions: [{ ...snapshot.regions[0], effects }, {}] }).success).toBe(false);
  });

  it.each(CreatorLayoutSchema.options)("retains %s region order through serialization and retiming", layout => {
    const source = CreatorDesignSchema.parse({ ...design, layout,
      regions: CREATOR_LAYOUTS[layout].map((_, i) => design.regions[i % 2]),
    });
    const snapshot = regionalAnimationFromDesign(source, 40, 60);
    const reopened = RegionalAnimationSchema.parse(JSON.parse(JSON.stringify(snapshot)));
    expect(reopened).toEqual(snapshot);
    const result = tryRegionalAnimation(reopened, 15, 25);
    expect(result.success && result.data.regions).toEqual(source.regions.map((_, i) => i % 2
      ? { exit: { id: "exit.drop", version: 1, durationPercent: 25 } }
      : { entrance: { id: "entrance.fade", version: 1, durationPercent: 15 } }));
  });

  it("applies and retimes independent snapshots with the same shape", () => {
    const first = regionalAnimationFromDesign(design, 20, 40);
    const next = tryRegionalAnimation(first, 30, 70);
    expect(next).toEqual({ success: true, data: regionalAnimationFromDesign(design, 30, 70) });
    expect(first.regions).toEqual([
      { entrance: { id: "entrance.fade", version: 1, durationPercent: 20 } },
      { exit: { id: "exit.drop", version: 1, durationPercent: 40 } },
    ]);
    expect(first).not.toHaveProperty("id");
    expect(design.regions[0]?.entrance).toHaveProperty("durationFrames", 15);
  });

  it.each([[0, 20], [NaN, 10], [70, 31]])("rejects %s/%s across regions without changing the original", (a, b) => {
    const first = regionalAnimationFromDesign(design, 30, 40);
    const previous = regionalAnimationFromDesign(design, 30, 40);
    expect(tryRegionalAnimation(first, a, b).success).toBe(false);
    expect(first).toEqual(previous);
    expect(() => regionalAnimationFromDesign(design, a, b)).toThrow();
  });

  it("ignores the unused duration for a one-phase design", () => {
    const single = { ...design, regions: [design.regions[0]!, {}] };
    expect(tryRegionalAnimation(single, 100, NaN).success).toBe(true);
  });
});

it("keeps configurable Zoom settings through application and retiming", () => {
  const zoom = { id: "entrance.zoom", version: 2, scalePercent: 35 };
  const source = CreatorDesignSchema.parse({ ...design, layout: "whole",
    regions: [{ entrance: { ...zoom, durationFrames: 15 } }] });
  const applied = regionalAnimationFromDesign(source, 20, 20);
  expect(applied.regions).toEqual([{ entrance: { ...zoom, durationPercent: 20 } }]);
  expect(regionalAnimationFromDesign(applied, 35, 15).regions).toEqual([{ entrance: { ...zoom, durationPercent: 35 } }]);
});
