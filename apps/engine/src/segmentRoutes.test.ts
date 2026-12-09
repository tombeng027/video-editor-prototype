import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";

const hasFfmpeg = (() => {
  try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; }
  catch { return false; }
})();

describe("experimental segment routes", () => {
  let tmp: string;
  let app: FastifyInstance;
  const headers = { "x-engine-token": "secret" };
  beforeEach(async () => { tmp = await mkdtemp(path.join(os.tmpdir(), "ve-segment-api-")); });
  afterEach(async () => { await app?.close(); await rm(tmp, { recursive: true, force: true }); });

  it("authenticates, scopes, serves, invalidates and cleans up segment files", async () => {
    let output = "";
    const runner = vi.fn(async ({ outFile }: { outFile: string }) => {
      output = outFile.replace(/\.part$/, "");
      await writeFile(outFile, "synthetic segment");
    });
    app = await buildApp(loadConfig({ ENGINE_TOKEN: "secret", ENGINE_DATA_DIR: tmp }), undefined, {
      enableSegmentPreview: true, segmentRunner: runner,
      probe: async () => ({ kind: "video", durationFrames: 300, durationSeconds: 10,
        fps: { num: 30, den: 1 }, width: 320, height: 180, hasAudio: false }),
    });
    const folder = path.join(tmp, "project"), source = path.join(tmp, "source.mp4");
    await writeFile(source, "original");
    const created = await app.inject({ method: "POST", url: "/project/create", headers, payload: {
      folder, name: "Segments", fps: { num: 30, den: 1 }, width: 320, height: 180,
    } });
    const imported = await app.inject({ method: "POST", url: "/project/import", headers,
      payload: { paths: [source], mode: "reference" } });
    expect(imported.statusCode).toBe(200);
    const generation = (await app.inject({ method: "GET", url: "/project/segment-preview", headers })).json().generation;
    const body = { clientId: randomUUID(), sequence: 1, generation, expectedProject: { id: created.json().project.id, folder },
      segments: [{ assetId: imported.json().project.assets[0].id, startSeconds: 1, durationSeconds: 2 }] };
    expect((await app.inject({ method: "POST", url: "/project/segment-preview", payload: body })).statusCode).toBe(401);
    expect((await app.inject({ method: "POST", url: "/project/segment-preview", headers,
      payload: { ...body, expectedProject: { ...body.expectedProject, id: "other" } } })).statusCode).toBe(409);
    expect((await app.inject({ method: "POST", url: "/project/segment-preview", headers, payload: body })).statusCode).toBe(200);
    expect((await app.inject({ method: "POST", url: "/project/segment-preview", headers, payload: body })).statusCode).toBe(409);
    let key = "";
    await vi.waitFor(async () => {
      const state = (await app.inject({ method: "GET", url: "/project/segment-preview", headers })).json().segments[0];
      expect(state.state).toBe("ready");
      key = state.key;
    });
    const media = await app.inject({ method: "GET", url: `/media/segment/${key}`, headers });
    expect(media.statusCode).toBe(200);
    expect(media.body).toBe("synthetic segment");
    expect(media.headers["cache-control"]).toBe("no-store");
    expect(media.body).not.toContain(source);
    await writeFile(source, "changed original");
    expect((await app.inject({ method: "GET", url: `/media/segment/${key}`, headers })).statusCode).toBe(404);
    expect((await app.inject({ method: "POST", url: "/project/close", headers,
      payload: { expectedProject: body.expectedProject } })).statusCode).toBe(200);
    await expect(import("node:fs/promises").then(({ stat }) => stat(output))).rejects.toMatchObject({ code: "ENOENT" });
    expect((await app.inject({ method: "POST", url: "/project/open", headers, payload: { folder } })).statusCode).toBe(200);
    expect((await app.inject({ method: "POST", url: "/project/segment-preview", headers,
      payload: { ...body, sequence: 2 } })).statusCode).toBe(409);
  });

  it("does not register the experiment when disabled", async () => {
    app = await buildApp(loadConfig({ ENGINE_TOKEN: "secret", ENGINE_DATA_DIR: tmp }), undefined, { enableSegmentPreview: false });
    expect((await app.inject({ method: "GET", url: "/project/segment-preview", headers })).statusCode).toBe(404);
  });

  it.skipIf(!hasFfmpeg)("serves a real encoded segment that FFmpeg can decode", async () => {
    app = await buildApp(loadConfig({ ENGINE_TOKEN: "secret", ENGINE_DATA_DIR: tmp }), undefined, { enableSegmentPreview: true });
    const folder = path.join(tmp, "project"), source = path.join(tmp, "synthetic.mkv");
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=s=160x90:r=30:d=3",
      "-c:v", "ffv1", source]);
    const created = await app.inject({ method: "POST", url: "/project/create", headers, payload: {
      folder, name: "Synthetic", fps: { num: 30, den: 1 }, width: 320, height: 180,
    } });
    const imported = await app.inject({ method: "POST", url: "/project/import", headers,
      payload: { paths: [source], mode: "reference" } });
    expect(imported.statusCode).toBe(200);
    const generation = (await app.inject({ method: "GET", url: "/project/segment-preview", headers })).json().generation;
    const demand = await app.inject({ method: "POST", url: "/project/segment-preview", headers, payload: {
      clientId: randomUUID(), sequence: 1, generation, expectedProject: { id: created.json().project.id, folder },
      segments: [{ assetId: imported.json().project.assets[0].id, startSeconds: 1, durationSeconds: 1 }],
    } });
    expect(demand.statusCode).toBe(200);
    let key = "";
    await vi.waitFor(async () => {
      const state = (await app.inject({ method: "GET", url: "/project/segment-preview", headers })).json().segments[0];
      expect(state.state).toBe("ready");
      key = state.key;
    }, { timeout: 10_000 });
    const media = await app.inject({ method: "GET", url: `/media/segment/${key}`, headers });
    expect(media.statusCode).toBe(200);
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", "pipe:0", "-frames:v", "1",
      "-f", "null", "-"], { input: media.rawPayload });
  }, 15_000);
});
