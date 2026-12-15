import { describe, expect, it } from "vitest";
import path from "node:path";
import { decodeEngineArg, encodeEngineArg } from "./engineArg.js";
import {
  buildEngineLaunch,
  clientOrigin,
  generateToken,
  getFreePort,
  waitForEngine,
} from "./engineLaunch.js";

describe("engine launch", () => {
  it("generates unique long tokens", () => {
    const a = generateToken();
    expect(a).toHaveLength(64);
    expect(generateToken()).not.toBe(a);
  });

  it("finds a free loopback port", async () => {
    expect(await getFreePort()).toBeGreaterThan(0);
  });

  it("builds the launch config with the allowed client origin", () => {
    const l = buildEngineLaunch({
      engineDir: "/e",
      execPath: "/electron",
      port: 4000,
      token: "t",
      clientUrl: "http://127.0.0.1:5173/some/path",
      baseEnv: { KEEP: "1", FFMPEG_PATH: "custom-ffmpeg", FFPROBE_PATH: "custom-ffprobe" },
    });
    expect(l.env).toMatchObject({
      KEEP: "1",
      ELECTRON_RUN_AS_NODE: "1",
      ENGINE_PORT: "4000",
      ENGINE_TOKEN: "t",
      ENGINE_EXIT_WHEN_PARENT_GONE: "1",
      ENGINE_ALLOWED_ORIGINS: "http://127.0.0.1:5173",
      VE_EXPERIMENTAL_SEGMENTS: "1",
      VE_EXPERIMENTAL_COMPLEMENTARY: "1",
      FFMPEG_PATH: "custom-ffmpeg",
      FFPROBE_PATH: "custom-ffprobe",
    });
    expect(l.args[0]).toBe("--import");
    expect(clientOrigin("http://localhost:5173/x")).toBe("http://localhost:5173");
  });

  it("round-trips the engine info through a preload argument", () => {
    const info = { url: "http://127.0.0.1:1", token: "abc" };
    expect(decodeEngineArg(["x", encodeEngineArg(info)])).toEqual(info);
    expect(decodeEngineArg(["x"])).toBeUndefined();
    expect(decodeEngineArg(["--ve-engine=!!!"])).toBeUndefined();
  });

  it("launches compiled production code with isolated writable data and a stable UI origin", () => {
    const engineDir = path.resolve("release", "engine");
    const l = buildEngineLaunch({
      engineDir,
      execPath: "/electron",
      port: 4001,
      token: "production-token",
      clientUrl: "ve-app://editor/",
      baseEnv: { ENGINE_DATA_DIR: "development-data", PROJECTS_DIR: "source-projects", KEEP: "1",
        FFMPEG_PATH: "untrusted-system-ffmpeg", FFPROBE_PATH: "untrusted-system-ffprobe", VE_EXPERIMENTAL_SEGMENTS: "1",
        VE_EXPERIMENTAL_COMPLEMENTARY: "1" },
      production: { dataDir: "alpha-data", projectsDir: "alpha-projects", mediaToolsDir: path.resolve("release", "media-tools") },
    });
    expect(l.args).toEqual([path.join(engineDir, "main.mjs")]);
    expect(l.cwd).toBe(engineDir);
    expect(l.env).toMatchObject({
      KEEP: "1",
      ENGINE_PORT: "4001",
      ENGINE_TOKEN: "production-token",
      ENGINE_ALLOWED_ORIGINS: "ve-app://editor",
      VE_EXPERIMENTAL_SEGMENTS: "0",
      VE_EXPERIMENTAL_COMPLEMENTARY: "0",
      ENGINE_DATA_DIR: "alpha-data",
      PROJECTS_DIR: "alpha-projects",
      FFMPEG_PATH: path.resolve("release", "media-tools", "ffmpeg.exe"),
      FFPROBE_PATH: path.resolve("release", "media-tools", "ffprobe.exe"),
    });
  });

  it("times out when the engine never answers", async () => {
    const never = (async () => {
      throw new Error("down");
    }) as typeof fetch;
    await expect(waitForEngine({ url: "http://x", token: "t" }, 400, never)).rejects.toThrow(/did not start/);
  });
});
