import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { animatedTransform, complementaryAt, COMPLEMENTARY_SHAKE_FRACTION } from "@ve/schema";
import { buildApp } from "./app.js";
import { complementarySampleArgs } from "./complementarySample.js";
import { loadConfig } from "./config.js";

const hasFfmpeg = (() => {
  try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; }
  catch { return false; }
})();

const request = {
  layout: "whole",
  animations: [{ entrance: { id: "entrance.zoom", version: 1, durationFrames: 15 } }],
  effects: [{ entrance: { shake: 100, tint: 100 }, exit: {} }],
};

describe("synthetic complementary export", () => {
  it("is unavailable unless explicitly enabled and rejects invalid requests", async () => {
    const app = await buildApp(loadConfig({ ENGINE_TOKEN: "secret" }), undefined, { enableComplementarySample: false });
    const disabled = await app.inject({ method: "POST", url: "/experiments/complementary-sample",
      headers: { "x-engine-token": "secret" }, payload: request });
    expect(disabled.statusCode).toBe(404);
    await app.close();
    const enabled = await buildApp(loadConfig({ ENGINE_TOKEN: "secret" }), undefined, { enableComplementarySample: true });
    const unauthorized = await enabled.inject({ method: "POST", url: "/experiments/complementary-sample", payload: request });
    expect(unauthorized.statusCode).toBe(401);
    const invalid = await enabled.inject({ method: "POST", url: "/experiments/complementary-sample",
      headers: { "x-engine-token": "secret" }, payload: { ...request, effects: [] } });
    expect(invalid.statusCode).toBe(400);
    await enabled.close();
  });

  it("reports a render failure and releases the export slot for retry", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const missing = path.join(os.tmpdir(), `missing-ffmpeg-${randomUUID()}`);
    const app = await buildApp(loadConfig({ ENGINE_TOKEN: "secret", FFMPEG_PATH: missing }), undefined,
      { enableComplementarySample: true });
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const response = await app.inject({ method: "POST", url: "/experiments/complementary-sample",
          headers: { "x-engine-token": "secret" }, payload: request });
        expect(response.statusCode).toBe(500);
        expect(response.json().error.code).toBe("ENGINE_UNEXPECTED_ERROR");
        expect(response.body).not.toContain(missing);
      }
    } finally {
      await app.close();
      log.mockRestore();
    }
  });

  it.skipIf(!hasFfmpeg)("renders a playable synthetic sample with tint and transparent corners over the background", async () => {
    const app = await buildApp(loadConfig({ ENGINE_TOKEN: "secret" }), undefined, { enableComplementarySample: true });
    try {
      const response = await app.inject({ method: "POST", url: "/experiments/complementary-sample",
        headers: { "x-engine-token": "secret" }, payload: request });
      expect(response.statusCode, response.body).toBe(200);
      expect(response.headers["content-type"]).toContain("video/mp4");
      const frames = execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", "pipe:0",
        "-vf", "select=eq(n\\,0)+eq(n\\,45)", "-fps_mode", "vfr", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
      { input: response.rawPayload, maxBuffer: 640 * 360 * 3 * 3 });
      expect(frames.length).toBe(640 * 360 * 3 * 2);
      const pixel = (frame: number, x: number, y: number) => {
        const offset = (frame * 640 * 360 + y * 640 + x) * 3;
        return [...frames.subarray(offset, offset + 3)];
      };
      const tinted = pixel(0, 200, 150);
      const normal = pixel(1, 200, 150);
      expect(tinted[0]!).toBeGreaterThan(tinted[1]!);
      expect(normal[1]!).toBeGreaterThan(normal[0]!);
      expect(pixel(0, 10, 10)[0]!).toBeLessThan(30);
      expect(pixel(1, 10, 10)[0]!).toBeLessThan(30);
    } finally {
      await app.close();
    }
  }, 30000);

  it.skipIf(!hasFfmpeg)("matches phase-relative tint strengths on actual exported frames", async () => {
    const app = await buildApp(loadConfig({ ENGINE_TOKEN: "secret" }), undefined, { enableComplementarySample: true });
    const animation = {
      entrance: { id: "entrance.zoom" as const, version: 1 as const, durationFrames: 15 },
      exit: { id: "exit.zoom" as const, version: 1 as const, durationFrames: 15 },
    };
    const effects = { entrance: { tint: 50 }, exit: { tint: 50 } };
    const indices = [0, 1, 4, 7, 8, 82, 85, 89];
    try {
      const response = await app.inject({ method: "POST", url: "/experiments/complementary-sample",
        headers: { "x-engine-token": "secret" }, payload: { layout: "whole", animations: [animation], effects: [effects] } });
      expect(response.statusCode, response.body).toBe(200);
      const select = indices.map((index) => `eq(n\\,${index})`).join("+");
      const frames = execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", "pipe:0",
        "-vf", `select=${select}`, "-fps_mode", "vfr", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
      { input: response.rawPayload, maxBuffer: 640 * 360 * 3 * (indices.length + 1) });
      expect(frames.length).toBe(640 * 360 * 3 * indices.length);
      indices.forEach((frame, i) => {
        const tint = complementaryAt(animation, 90, frame, effects).tint * 0.35;
        const offset = (i * 640 * 360 + 150 * 640 + 200) * 3;
        const expected = [165 * (1 - tint) + 255 * tint, 215 * (1 - tint), 237 * (1 - tint)];
        expected.forEach((channel, c) => expect(Math.abs(frames[offset + c]! - channel)).toBeLessThan(12));
      });
    } finally {
      await app.close();
    }
  }, 30000);

  it.skipIf(!hasFfmpeg).each([{ percent: 100, frame: 1 }, { percent: 1, frame: 0 }])(
    "places the shaken edge at the preview offset for $percent% duration", ({ percent, frame }) => {
    const animation = { entrance: { id: "entrance.zoom" as const, version: 1 as const, durationFrames: 15 } };
    const effects = { entrance: { shake: percent }, exit: {} };
    const args = complementarySampleArgs({ layout: "whole", animations: [animation], effects: [effects] });
    args[args.indexOf("-frames:v") + 1] = String(frame + 1);
    const video = execFileSync("ffmpeg", args, { maxBuffer: 8 * 1024 * 1024 });
    const pixels = execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", "pipe:0",
      "-vf", `select=eq(n\\,${frame})`, "-fps_mode", "vfr", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
    { input: video, maxBuffer: 640 * 360 * 3 * 2 });
    const y = 150;
    let edge = 0;
    while (edge < 320 && pixels[(y * 640 + edge) * 3 + 1]! < 50) edge++;
    const transform = animatedTransform(animation, 90, frame);
    const shake = complementaryAt(animation, 90, frame, effects).shakeX * COMPLEMENTARY_SHAKE_FRACTION * 640;
    const expected = 320 + (64 - 320) * transform.scale + shake;
    expect(Math.abs(edge - expected)).toBeLessThan(4);
    expect(shake).toBeGreaterThan(10);
  }, 30000);

  it.skipIf(!hasFfmpeg)("exports perpendicular shake at the preview's vertical offset during entrance and exit slides", () => {
    const animation = {
      entrance: { id: "entrance.slide-left" as const, version: 1 as const, durationFrames: 15 },
      exit: { id: "exit.slide-right" as const, version: 1 as const, durationFrames: 15 },
    };
    const effects = { entrance: { shake: 100 }, exit: { shake: 100 } };
    const args = complementarySampleArgs({ layout: "whole", animations: [animation], effects: [effects] });
    args[args.indexOf("-frames:v") + 1] = "82";
    const video = execFileSync("ffmpeg", args, { maxBuffer: 8 * 1024 * 1024 });
    const frames = execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", "pipe:0",
      "-vf", "select=eq(n\\,5)+eq(n\\,81)", "-fps_mode", "vfr", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
    { input: video, maxBuffer: 640 * 360 * 3 * 3 });
    expect(frames.length).toBe(640 * 360 * 3 * 2);
    for (const [index, frame, x] of [[0, 5, 70], [1, 81, 350]] as const) {
      let edge = 0;
      while (edge < 180 && frames[(index * 640 * 360 + edge * 640 + x) * 3 + 1]! < 50) edge++;
      const expected = 36 + complementaryAt(animation, 90, frame, effects).shakeY * COMPLEMENTARY_SHAKE_FRACTION * 640;
      expect(Math.abs(edge - expected)).toBeLessThan(4);
    }
  }, 30000);

  it.skipIf(!hasFfmpeg)("exports all four regions with both effects enabled in both phases", async () => {
    const app = await buildApp(loadConfig({ ENGINE_TOKEN: "secret" }), undefined, { enableComplementarySample: true });
    const animation = {
      entrance: { id: "entrance.slide-left", version: 1, durationFrames: 15 },
      exit: { id: "exit.slide-right", version: 1, durationFrames: 15 },
    };
    const effects = { entrance: { shake: 100, tint: 100 }, exit: { shake: 100, tint: 100 } };
    try {
      const response = await app.inject({ method: "POST", url: "/experiments/complementary-sample",
        headers: { "x-engine-token": "secret" },
        payload: { layout: "quarters", animations: Array(4).fill(animation), effects: Array(4).fill(effects) } });
      expect(response.statusCode, response.body).toBe(200);
      expect(response.rawPayload.length).toBeGreaterThan(1000);
    } finally {
      await app.close();
    }
  }, 45000);
});
