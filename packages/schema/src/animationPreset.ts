import { z } from "zod";
import { animationDefinition, CLIP_ANIMATION_VERSIONS } from "./animations.js";
import { CREATOR_EFFECT_FRAMES, CreatorDesignContentSchema, CreatorDesignSchema,
  CreatorLayoutSchema, motionSettings, phaseEffects, RegionEffectsSchema } from "./animationLibrary.js";

// Node and Chromium both provide these Web APIs. Keep the shared package DOM-free.
declare const TextEncoder: new () => { encode(text: string): Uint8Array };
declare const TextDecoder: new (label: string, options: { fatal: true }) => { decode(bytes: Uint8Array): string };

export const PRESET_BYTE_LIMIT = 16_384;
export type PresetCandidate = z.infer<typeof CreatorDesignContentSchema>;
export type PresetIssue = "empty" | "too-large" | "invalid-utf8" | "too-deep" | "duplicate-key" |
  "invalid-json" | "wrong-format" | "unsupported-version" | "unsupported-field" |
  "unsupported-animation" | "invalid-design";
type Result<T> = { ok: true; data: T } | { ok: false; issue: PresetIssue };

const animation = z.strictObject({ id: z.string(), version: z.number().int() });
const configured = animation.extend({
  scalePercent: z.number().optional(), overshootPercent: z.number().optional(),
  heightPercent: z.number().optional(), bounciness: z.number().optional(),
  direction: z.string().optional(), distancePercent: z.number().optional(),
  opacityPercent: z.number().optional(), easing: z.string().optional(),
});
const wire = (version: 1 | 2) => z.strictObject({
  format: z.literal("ubeanim"), version: z.literal(version),
  name: CreatorDesignContentSchema.shape.name, layout: CreatorLayoutSchema,
  regions: z.array(z.strictObject({
    entrance: (version === 1 ? animation : configured).optional(), exit: (version === 1 ? animation : configured).optional(), effects: RegionEffectsSchema.optional(),
  })).min(1).max(4),
});

// Scan only structure and quoted keys. Leave the actual JSON grammar to JSON.parse.
function inspect(text: string): PresetIssue | undefined {
  const stack: (Set<string> | null)[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "{" || c === "[") {
      if (stack.length === 5) return "too-deep";
      stack.push(c === "{" ? new Set() : null);
    } else if (c === "}" || c === "]") {
      if (!stack.length || (stack.pop() === null) !== (c === "]")) return "invalid-json";
    } else if (c === '"') {
      const start = i;
      while (++i < text.length && text[i] !== '"') {
        if (text[i] === "\\") i++;
      }
      if (i >= text.length) return "invalid-json";
      const keys = stack.at(-1);
      if (!keys) continue;
      let next = i + 1;
      while (next < text.length && /[ \t\r\n]/.test(text[next]!)) next++;
      if (text[next] !== ":") continue;
      const key: string = JSON.parse(text.slice(start, i + 1));
      if (keys.has(key)) return "duplicate-key";
      keys.add(key);
    }
  }
  return stack.length ? "invalid-json" : undefined;
}

function normalizeEffects(effects: PresetCandidate["regions"][number]["effects"]) {
  return phaseEffects(effects, "entrance") || phaseEffects(effects, "exit") ? { effects } : {};
}

export function decodeAnimationPreset(bytes: Uint8Array): Result<PresetCandidate> {
  if (bytes.byteLength > PRESET_BYTE_LIMIT) return { ok: false, issue: "too-large" };
  let text: string;
  try {
    // The decoder consumes one leading UTF-8 BOM. JSON rejects any subsequent BOM.
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return { ok: false, issue: "invalid-utf8" };
  }
  if (/^[ \t\r\n]*$/.test(text)) return { ok: false, issue: "empty" };
  let raw: unknown;
  try {
    const issue = inspect(text);
    if (issue) return { ok: false, issue };
    raw = JSON.parse(text);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return { ok: false, issue: "invalid-json" };
  }
  if (!raw || typeof raw !== "object" || !("format" in raw) || raw.format !== "ubeanim") {
    return { ok: false, issue: "wrong-format" };
  }
  if (!("version" in raw) || !Number.isSafeInteger(raw.version)) return { ok: false, issue: "invalid-design" };
  if (raw.version !== 1 && raw.version !== 2) return { ok: false, issue: "unsupported-version" };
  const parsed = wire(raw.version).safeParse(raw);
  if (!parsed.success) return { ok: false, issue: parsed.error.issues.some(i => i.code === "unrecognized_keys")
    ? "unsupported-field" : "invalid-design" };
  const { name, layout, regions } = parsed.data;
  for (const region of regions) {
    for (const phase of ["entrance", "exit"] as const) {
      const item = region[phase];
      if (item && !(raw.version === 1 ? animationDefinition(phase, item.id, item.version)
        : CLIP_ANIMATION_VERSIONS.some(p => p.phase === phase && p.id === item.id && p.version === item.version))) {
        return { ok: false, issue: "unsupported-animation" };
      }
    }
  }
  const content = CreatorDesignContentSchema.safeParse({ name, layout, regions: regions.map(region => ({
    ...(region.entrance && { entrance: { ...region.entrance, durationFrames: CREATOR_EFFECT_FRAMES } }),
    ...(region.exit && { exit: { ...region.exit, durationFrames: CREATOR_EFFECT_FRAMES } }),
    ...normalizeEffects(region.effects),
  })) });
  return content.success ? { ok: true, data: content.data } : { ok: false, issue: "invalid-design" };
}

export function encodeAnimationPreset(saved: unknown): Result<Uint8Array> {
  const parsed = CreatorDesignSchema.safeParse(saved);
  if (!parsed.success) return { ok: false, issue: "invalid-design" };
  const { name, layout, regions } = parsed.data;
  const version = regions.some(region => (["entrance", "exit"] as const).some(phase => {
    const item = region[phase];
    return item && !animationDefinition(phase, item.id, item.version);
  })) ? 2 : 1;
  const file = wire(version).safeParse({ format: "ubeanim", version, name, layout, regions: regions.map(region => ({
    ...(region.entrance && { entrance: motionSettings(region.entrance) }),
    ...(region.exit && { exit: motionSettings(region.exit) }),
    ...normalizeEffects(region.effects),
  })) });
  if (!file.success) return { ok: false, issue: "invalid-design" };
  const data = new TextEncoder().encode(JSON.stringify(file.data, null, 2));
  return data.byteLength <= PRESET_BYTE_LIMIT ? { ok: true, data } : { ok: false, issue: "too-large" };
}
