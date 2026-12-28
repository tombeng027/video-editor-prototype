import { describe, expect, it } from "vitest";
import { accents, themes, indicators } from "../src/theme.js";
import { contrast } from "./contrast.mjs";

describe("Ube Studio theme contrast", () => {
  it("detects the old selected-video label regression", () => {
    expect(contrast("#000000", "#ffffff")).toBe(21);
    expect(contrast("#e6e8eb", "#3b72d6")).toBeCloseTo(3.75, 2);
    expect(contrast("#e6e8eb", "#3b72d6")).toBeLessThan(4.5);
    expect(() => contrast("transparent", "#ffffff")).toThrow();
  });

  for (const [name, p] of Object.entries(themes)) {
    it(name + " keeps Home and startup legible at the gradient stops", () => {
      for (const bg of [p["hero-start"], p["hero-center"], p["hero-end"]]) {
        for (const fg of [p.text, p["hero-label"]]) expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
      }
      for (const bg of [p["startup-glow"], p["hero-center"], p.bg]) {
        for (const fg of [p.text, p.muted]) expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(p["hover-border"], p.selected)).toBeGreaterThanOrEqual(4.5);
    });
    it(name + " keeps labels, status and focus legible on their surfaces", () => {
      for (const bg of [p.bg, p.pane, p.raised, p.hover, p.field, p.selected]) {
        for (const fg of [p.text, p.muted]) expect(contrast(fg, bg), fg + " on " + bg).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.focus, bg)).toBeGreaterThanOrEqual(3);
      }
      for (const fg of [p.ok, p.bad, p.unknown]) {
        for (const bg of [p.bg, p.pane]) expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(p.thumb, p.pane)).toBeGreaterThanOrEqual(3);
      expect(contrast(p.slider, p.pane)).toBeGreaterThanOrEqual(3);
    });
  }
  for (const [label, value] of Object.entries(accents)) {
    it(label + " keeps primary labels readable", () => {
      expect(contrast("#ffffff", value)).toBeGreaterThanOrEqual(4.5);
    });
  }
  it("keeps selection and label contrast for every clip kind", () => {
    const { video, audio, title, offline, ink } = indicators;
    expect(new Set([video, audio, title, offline]).size).toBe(4);
    for (const fill of [video, audio, title, offline]) expect(contrast(ink, fill)).toBeGreaterThanOrEqual(4.5);
  });
});
