import { describe, expect, it } from "vitest";
import { complementaryAt, complementaryStrength, complementaryWindow } from "./complementaryExperiment.js";
import type { ClipAnimations } from "./animations.js";

const animations: ClipAnimations = {
  entrance: { id: "entrance.slide-left", version: 1, durationFrames: 15 },
  exit: { id: "exit.fade", version: 1, durationFrames: 15 },
};

describe("transient complementary animation timing", () => {
  it("anchors percentages to the outside of each phase", () => {
    expect(complementaryWindow(animations, 90, "entrance", 50)).toEqual({ start: 0, end: 7, entering: true });
    expect(complementaryWindow(animations, 90, "exit", 50)).toEqual({ start: 82, end: 89, entering: false });
    expect(complementaryStrength(animations, 90, 0, "entrance", 50)).toBe(1);
    expect(complementaryStrength(animations, 90, 7, "entrance", 50)).toBe(0);
    expect(complementaryStrength(animations, 90, 81, "exit", 50)).toBe(0);
    expect(complementaryStrength(animations, 90, 89, "exit", 50)).toBe(1);
  });

  it("clamps short effects to two frames and requires a base animation", () => {
    expect(complementaryWindow(animations, 90, "entrance", 1)).toEqual({ start: 0, end: 1, entering: true });
    expect(complementaryWindow({}, 90, "entrance", 100)).toBeUndefined();
    expect(complementaryWindow({ entrance: { id: "entrance.fade", version: 1, durationPercent: 1 } }, 90, "entrance", 100)).toBeUndefined();
  });

  it("applies a nonzero shake at the outer frame of a two-frame phase", () => {
    const effects = { entrance: { shake: 1 }, exit: { shake: 1 } };
    expect(complementaryAt(animations, 90, 0, effects).shakeY).toBe(1);
    expect(complementaryAt(animations, 90, 1, effects).shakeY).toBe(0);
    expect(complementaryAt(animations, 90, 88, effects).shakeX).toBe(0);
    expect(complementaryAt(animations, 90, 89, effects).shakeX).toBe(1);
  });

  it("combines independent shake and tint settings without affecting other phases", () => {
    const settings = { entrance: { shake: 100, tint: 50 }, exit: { tint: 100 } };
    expect(complementaryAt(animations, 90, 1, settings).shakeY).toBeGreaterThan(0);
    expect(complementaryAt(animations, 90, 1, settings).tint).toBeGreaterThan(0);
    expect(complementaryAt(animations, 90, 45, settings)).toEqual({ shakeX: 0, shakeY: 0, tint: 0 });
    expect(complementaryAt(animations, 90, 89, settings).tint).toBe(1);
  });

  it.each(["left", "right"] as const)("shakes perpendicular to %s slides independently in each phase", (direction) => {
    const slide: ClipAnimations = {
      entrance: { id: `entrance.slide-${direction}`, version: 1, durationFrames: 15 },
      exit: { id: `exit.slide-${direction}`, version: 1, durationFrames: 15 },
    };
    const effects = { entrance: { shake: 100 }, exit: { shake: 100 } };
    for (const frame of [5, 7, 81, 85]) {
      const result = complementaryAt(slide, 90, frame, effects);
      expect(result.shakeX).toBeCloseTo(0);
      expect(Math.abs(result.shakeY)).toBeGreaterThan(0.1);
    }
  });

  it("uses each phase's own axis when its entrance and exit differ", () => {
    const slideAndDrop: ClipAnimations = {
      entrance: { id: "entrance.slide-left", version: 1, durationFrames: 15 },
      exit: { id: "exit.drop", version: 1, durationFrames: 15 },
    };
    const effects = { entrance: { shake: 100 }, exit: { shake: 100 } };
    expect(complementaryAt(slideAndDrop, 90, 5, effects).shakeY).toBeGreaterThan(0);
    expect(complementaryAt(slideAndDrop, 90, 85, effects).shakeX).toBeGreaterThan(0);
    expect(complementaryAt(slideAndDrop, 90, 85, effects).shakeY).toBeCloseTo(0);
  });

  it.each([
    { entrance: { id: "entrance.rise", version: 1, durationFrames: 15 }, exit: { id: "exit.drop", version: 1, durationFrames: 15 } },
    { entrance: { id: "entrance.fade", version: 1, durationFrames: 15 }, exit: { id: "exit.fade", version: 1, durationFrames: 15 } },
    { entrance: { id: "entrance.zoom", version: 1, durationFrames: 15 }, exit: { id: "exit.zoom", version: 1, durationFrames: 15 } },
  ] satisfies ClipAnimations[])("retains horizontal shake for non-horizontal-slide presets", (animation) => {
    const effects = { entrance: { shake: 100 }, exit: { shake: 100 } };
    for (const frame of [5, 85]) {
      const result = complementaryAt(animation, 90, frame, effects);
      expect(Math.abs(result.shakeX)).toBeGreaterThan(0.1);
      expect(result.shakeY).toBeCloseTo(0);
    }
  });
});
