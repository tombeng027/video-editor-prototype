import { describe, expect, it } from "vitest";
import { selectDialogueComposition } from "./dialogueComposition.js";

const select = (totalFrames: number, frames: number[]) =>
  selectDialogueComposition({ totalFrames, events: frames.map(frame => ({ frame })) });

describe("Dialogue composition selection", () => {
  it("uses boundary updates at exactly 25% savings and keeps the leading clear", () => {
    expect(select(8, [1, 2, 3, 5, 6, 8])).toMatchObject({
      mode: "boundary", updates: [0, 1, 2, 3, 5, 6],
    });
    expect(select(8, [1, 2, 3, 4, 5, 6, 8])).toEqual({ mode: "per-frame", reason: "dense" });
    expect(select(5, [0, 1, 2, 3, 5])).toEqual({ mode: "per-frame", reason: "dense" });
  });

  it("sends a full-length hold once and preserves the last visible clear", () => {
    expect(select(900, [0, 900])).toEqual({ mode: "boundary", updates: [0], expression: "0" });
    expect(select(30, [0, 29])).toMatchObject({ mode: "boundary", updates: [0, 29] });
    expect(select(1, [0, 1])).toEqual({ mode: "per-frame", reason: "dense" });
  });

  it("limits update count even when the expression compresses well", () => {
    const regular = Array.from({ length: 2000 }, (_, i) => i * 10);
    expect(select(20100, regular)).toMatchObject({ mode: "boundary", expression: "0+(N-0)*10" });
    expect(select(20100, [...regular, 20000])).toEqual({ mode: "per-frame", reason: "update-limit" });
  });

  it("limits expression bytes separately for irregular, widely spaced changes", () => {
    const irregular = Array.from({ length: 2000 }, (_, i) => i * 100000 + i % 2);
    expect(select(200000000, irregular)).toEqual({ mode: "per-frame", reason: "timing-limit" });
  });

  it("rejects invalid timing instead of selecting another transport", () => {
    for (const invalid of [[-1], [1, 1], [2, 1], [11], [1.5], [NaN]]) {
      expect(() => select(10, invalid)).toThrow(RangeError);
    }
    expect(() => select(0, [])).toThrow(RangeError);
  });
});
