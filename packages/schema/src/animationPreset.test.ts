import { describe, expect, it } from "vitest";
import { ANIMATION_CATALOG } from "./animations.js";
import { CREATOR_LAYOUTS, CreatorLayoutSchema } from "./animationLibrary.js";
import { decodeAnimationPreset, encodeAnimationPreset, PRESET_BYTE_LIMIT } from "./animationPreset.js";

declare const TextEncoder: new () => { encode(text: string): Uint8Array };
declare const TextDecoder: new () => { decode(bytes: Uint8Array): string };
const bytes = (text: string) => new TextEncoder().encode(text);
const decode = (text: string) => decodeAnimationPreset(bytes(text));
const id = "102b0c5c-9114-4bd2-8b90-2f5ed6ac4308";
const entrance = { id: "entrance.slide-right", version: 1 };
const exit = { id: "exit.slide-right", version: 1 };
const effects = { entrance: { shake: 100, tint: 75 }, exit: { shake: 25, tint: 100 } };
const file = { format: "ubeanim", version: 1, name: "Wave", layout: "whole", regions: [{ entrance, exit, effects }] };
const json = JSON.stringify(file);
const region = { entrance: { ...entrance, durationFrames: 15 }, exit: { ...exit, durationFrames: 15 }, effects };

describe("portable animation v1", () => {
  it.each(CreatorLayoutSchema.options)("round trips %s and preserves ordered empty regions", layout => {
    const regions = CREATOR_LAYOUTS[layout].map((_, i) => i % 2 ? {} : region);
    const content = { name: 'Ube 🌊 "}[\\":', layout, regions };
    const saved = { id, ...content };
    const original = JSON.stringify(saved);
    const encoded = encodeAnimationPreset(saved);
    if (!encoded.ok) throw new Error(encoded.issue);
    const text = new TextDecoder().decode(encoded.data);
    expect(encoded.data[0]).toBe(123);
    expect(text).not.toContain(id);
    expect(text).not.toMatch(/durationFrames|durationPercent|operationId|revision/);
    expect(decodeAnimationPreset(encoded.data)).toEqual({ ok: true, data: content });
    expect(JSON.stringify(saved)).toBe(original);
  });

  it.each(ANIMATION_CATALOG)("reconstructs the fixed preview timing for $id", ({ phase, id, version }) => {
    const result = decode(JSON.stringify({ ...file, regions: [{ [phase]: { id, version } }] }));
    expect(result).toEqual({ ok: true, data: { name: "Wave", layout: "whole",
      regions: [{ [phase]: { id, version, durationFrames: 15 } }] } });
  });

  it("normalizes names and empty effects, keeping no library identity", () => {
    expect(decode(JSON.stringify({ ...file, name: "  Wave ", regions: [{ effects: { entrance: {}, exit: {} } }] })))
      .toEqual({ ok: true, data: { name: "Wave", layout: "whole", regions: [{}] } });
  });

  it("accepts a fully populated quarters design and enforces bytes including BOM", () => {
    const saved = { id, name: "字".repeat(80), layout: "quarters", regions: Array(4).fill(region) };
    const encoded = encodeAnimationPreset(saved);
    if (!encoded.ok) throw new Error(encoded.issue);
    const text = "\uFEFF" + new TextDecoder().decode(encoded.data);
    const padded = text + " ".repeat(PRESET_BYTE_LIMIT - bytes(text).byteLength);
    expect(decode(padded).ok).toBe(true);
    expect(decode(padded + " ")).toEqual({ ok: false, issue: "too-large" });
    expect(decode("\uFEFF" + text)).toEqual({ ok: false, issue: "invalid-json" });
    expect(decodeAnimationPreset(new Uint8Array([0xc0, 0xaf]))).toEqual({ ok: false, issue: "invalid-utf8" });
  });

  it.each([
    ["", "empty"], [" \n\t", "empty"], ["null", "wrong-format"], [json + "{}", "invalid-json"],
    [json.slice(0, -1), "invalid-json"], ['{"name":"\\u00zz"}', "invalid-json"],
    ['{"name":"unterminated', "invalid-json"], ["[".repeat(8000), "too-deep"],
    [json.replace('"name"', '"n\\u0061me":"other","name"'), "duplicate-key"],
    [json.replace('"shake":100', '"shake":50,"shake":100'), "duplicate-key"],
    [json.replace('"format"', '"path":"private","format"'), "unsupported-field"],
    [json.replace('"ubeanim"', '"other"'), "wrong-format"],
    [json.replace('"version":1', '"version":3'), "unsupported-version"],
    [json.replace('"version":1', '"version":"1"'), "invalid-design"],
    [json.replace('"Wave"', '"   "'), "invalid-design"],
    [json.replace('"whole"', '"vertical"'), "invalid-design"],
    [json.replace('"shake":100', '"glow":100'), "unsupported-field"],
    [json.replace('"shake":100', '"shake":101'), "invalid-design"],
    [json.replace('"entrance.slide-right"', '"exit.fade"'), "unsupported-animation"],
    [json.replace('"entrance.slide-right"', '"entrance.fly"'), "unsupported-animation"],
    [json.replace('"exit.slide-right","version":1', '"exit.slide-right","version":2'), "unsupported-animation"],
    [JSON.stringify({ ...file, regions: [{ effects }] }), "invalid-design"],
    [JSON.stringify({ ...file, regions: [region] }), "unsupported-field"],
    [JSON.stringify({ ...file, regions: [{ entrance, effects: { entrance: { shake: 1 } } }] }), "invalid-design"],
  ])("rejects invalid or unsupported input #%#", (input, issue) => {
    expect(decode(input)).toEqual({ ok: false, issue });
  });

  it("rejects malformed library data instead of exporting a partial design", () => {
    const saved = { id, layout: "whole", name: "Wave", regions: [region] };
    for (const invalid of [{ ...saved, id: "bad" }, { ...saved, sourcePath: "private" },
      { ...saved, name: "字".repeat(81) }, { ...saved, regions: [{ entrance }] }]) {
      expect(encodeAnimationPreset(invalid)).toEqual({ ok: false, issue: "invalid-design" });
    }
  });
});

describe("configurable portable motion", () => {
  const settings = { id: "entrance.slide", version: 2, direction: "bottom-right", distancePercent: 55, easing: "ease-out" };
  const fade = { id: "exit.fade", version: 2, opacityPercent: 25, easing: "linear" };
  it("round trips parameters and effects without clip timing", () => {
    const design = { id, name: "Travel", layout: "vertical", regions: [
      { entrance: { ...settings, durationFrames: 15 }, exit: { ...fade, durationFrames: 15 }, effects },
      { entrance: { id: "entrance.bounce", version: 1, heightPercent: 25, bounciness: 100, durationFrames: 15 },
        exit: { id: "exit.pop", version: 2, durationFrames: 15, overshootPercent: 12, easing: "ease-in" } },
    ] };
    const encoded = encodeAnimationPreset(design);
    if (!encoded.ok) throw new Error(encoded.issue);
    const text = new TextDecoder().decode(encoded.data);
    expect(JSON.parse(text).version).toBe(2);
    expect(text).not.toContain("duration");
    expect(decode(text)).toEqual({ ok: true, data: { name: design.name, layout: design.layout, regions: design.regions } });
  });
  it.each([{ direction: "unknown" }, { distancePercent: 101 }, { easing: "code" },
    { opacityPercent: 10 }, { durationFrames: 15 }, { expression: "untrusted" }])("rejects bad slide settings %j", extra => {
    const payload = { ...file, version: 2, regions: [{ entrance: { ...settings, ...extra } }] };
    expect(decode(JSON.stringify(payload)).ok).toBe(false);
  });
});
