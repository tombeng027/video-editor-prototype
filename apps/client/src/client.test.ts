import { describe, expect, it } from "vitest";
import { DEFAULT_SIZES, LIMITS, clampSize, fitPaneWidths, fitTimelineHeight, loadSizes, saveSizes, readOpacity, workspaceMode } from "./layout.js";
import { fetchHealth, resolveEngineConfig } from "./engine.js";

const memory = (initial?: string) => {
  let value = initial ?? null;
  return {
    getItem: () => value,
    setItem: (_k: string, v: string) => {
      value = v;
    },
  };
};

describe("adaptive workspace", () => {
  it("uses the available workspace, including tall desktop windows", () => {
    expect(workspaceMode(1152, 700)).toBe("standard");
    expect(workspaceMode(960, 540)).toBe("compact");
    expect(workspaceMode(960, 1100)).toBe("portrait");
    expect(workspaceMode(600, 510)).toBe("portrait");
  });
  it("restores independent opacity values and rejects invalid local preferences", () => {
    expect(readOpacity(memory('{"Assets":47,"Properties":92}'))).toEqual({ Assets: 47, Properties: 92 });
    expect(readOpacity(memory('{"Assets":0,"Properties":150}'))).toEqual({ Assets: 40, Properties: 100 });
    expect(readOpacity(memory('{"Assets":"80","Properties":60}'))).toEqual({ Assets: 95, Properties: 60 });
    expect(readOpacity(memory("invalid"))).toEqual({ Assets: 95, Properties: 85 });
  });
});

describe("layout persistence", () => {
  it("falls back to defaults for missing, corrupt or invalid data", () => {
    expect(loadSizes(memory())).toEqual(DEFAULT_SIZES);
    expect(loadSizes(memory("{not json"))).toEqual(DEFAULT_SIZES);
    expect(loadSizes(memory(JSON.stringify({ assetsWidth: "wide" }))).assetsWidth).toBe(DEFAULT_SIZES.assetsWidth);
  });

  it("clamps stored sizes to limits", () => {
    const loaded = loadSizes(memory(JSON.stringify({ assetsWidth: 5, timelineHeight: 99999 })));
    expect(loaded.assetsWidth).toBe(LIMITS.assetsWidth.min);
    expect(loaded.timelineHeight).toBe(LIMITS.timelineHeight.max);
  });

  it("round-trips saved sizes", () => {
    const store = memory();
    const sizes = { assetsWidth: 300, assistantWidth: 400, propertiesWidth: 320, timelineHeight: 350, assistantOpen: false };
    saveSizes(store, sizes);
    expect(loadSizes(store)).toEqual(sizes);
  });

  it("clamps drag results", () => {
    expect(clampSize("assistantWidth", 10)).toBe(LIMITS.assistantWidth.min);
    expect(clampSize("assistantWidth", 300.4)).toBe(300);
    expect(clampSize("propertiesWidth", 999)).toBe(LIMITS.propertiesWidth.max);
  });

  it("adds a default properties width to existing layouts without losing assistant preferences", () => {
    const loaded = loadSizes(memory(JSON.stringify({ assetsWidth: 300, assistantWidth: 400, assistantOpen: false })));
    expect(loaded).toMatchObject({ assetsWidth: 300, assistantWidth: 400, assistantOpen: false, propertiesWidth: DEFAULT_SIZES.propertiesWidth });
  });

  it("reserves Preview at compact widths and restores preferred sizes when room returns", () => {
    const sizes = { ...DEFAULT_SIZES, assetsWidth: 480, propertiesWidth: 400, assistantWidth: 400 };
    const fitted = fitPaneWidths(sizes, 1152);
    expect(1152 - fitted.assetsWidth - fitted.propertiesWidth - fitted.assistantWidth - 18).toBeGreaterThanOrEqual(460);
    expect(fitPaneWidths(sizes, 2400).assetsWidth).toBe(480);
    expect(fitTimelineHeight(520, 650, true)).toBe(318);
    expect(fitTimelineHeight(520, 1200, false)).toBe(520);
    expect(fitTimelineHeight(160, 650, false)).toBe(230);
    expect(fitTimelineHeight(700, 490, true)).toBe(240);
    expect(fitTimelineHeight(700, 550, false)).toBe(269);
    expect(fitTimelineHeight(280, 440, false)).toBe(230);
    expect(fitTimelineHeight(280, 640, false)).toBe(280);
    expect(fitTimelineHeight(280, 1000, true)).toBe(440);
  });

  it("shares space with the assistant without collapsing Preview or overwriting preferred sizes", () => {
    const fitted = fitPaneWidths(DEFAULT_SIZES, 900);
    expect(fitted.assetsWidth + fitted.propertiesWidth + fitted.assistantWidth + 18 + 200).toBeLessThanOrEqual(900);
    expect(fitted.propertiesWidth).toBeGreaterThanOrEqual(LIMITS.propertiesWidth.min);
    expect(fitted.assistantWidth).toBeGreaterThanOrEqual(LIMITS.assistantWidth.min);
    expect(fitPaneWidths(DEFAULT_SIZES, 1600)).toEqual({
      assetsWidth: DEFAULT_SIZES.assetsWidth, propertiesWidth: DEFAULT_SIZES.propertiesWidth, assistantWidth: DEFAULT_SIZES.assistantWidth,
    });
    expect(fitPaneWidths({ ...DEFAULT_SIZES, assistantOpen: false }, 900).propertiesWidth).toBe(DEFAULT_SIZES.propertiesWidth);
    expect(DEFAULT_SIZES.propertiesWidth).toBe(280);
  });
});

describe("engine config", () => {
  it("prefers the desktop bridge, then env, then defaults", () => {
    expect(resolveEngineConfig({ engine: { url: "http://x", token: "t" } }, { VITE_ENGINE_URL: "http://y" })).toEqual({
      url: "http://x",
      token: "t",
    });
    expect(resolveEngineConfig(undefined, { VITE_ENGINE_URL: "http://y", VITE_ENGINE_TOKEN: "z" })).toEqual({
      url: "http://y",
      token: "z",
    });
    expect(resolveEngineConfig(undefined, {})).toEqual({ url: "http://127.0.0.1:7878", token: "dev-token" });
  });
});

describe("fetchHealth", () => {
  const config = { url: "http://e", token: "tok" };
  const respond = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;

  it("sends the token and parses a valid response", async () => {
    let header = "";
    const impl = (async (_url: string, init?: RequestInit) => {
      header = (init?.headers as Record<string, string>)["x-engine-token"] ?? "";
      return new Response(JSON.stringify({ ok: true, version: "1", components: [{ name: "engine", status: "ok" }] }));
    }) as unknown as typeof fetch;
    const result = await fetchHealth(config, impl);
    expect(header).toBe("tok");
    expect(result.state).toBe("ok");
  });

  it("reports auth failures, bad payloads and unreachable engines", async () => {
    expect(await fetchHealth(config, respond(401, {}))).toMatchObject({ state: "error", message: expect.stringContaining("token") });
    expect(await fetchHealth(config, respond(200, { nope: 1 }))).toMatchObject({ state: "error" });
    const down = (async () => {
      throw new Error("ECONNREFUSED");
    }) as typeof fetch;
    expect(await fetchHealth(config, down)).toMatchObject({ state: "error", message: expect.stringContaining("Cannot reach") });
  });
});
