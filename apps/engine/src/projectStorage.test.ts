import { mkdtemp, mkdir, rm, rename, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import Fastify from "fastify";
import { expect, it } from "vitest";
import { registerProjectStorage } from "./projectStorage.js";
import { loadConfig } from "./config.js";
import { defaultProbes } from "./probes.js";

it("keeps projects across restarts and never recreates a missing user selection", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ube-storage-"));
  const base = loadConfig({ VE_DOCUMENTS_DIR: root }).projectsDir;
  expect(base).toBe(path.join(root, "Ube Studio", "Projects"));
  const custom = path.join(root, "Custom");
  const url = "/projects/default-folder";
  const setup = (location = base) => {
    const api = Fastify();
    registerProjectStorage(api, location, path.join(root, "profile"));
    return api;
  };
  let api = setup();
  const save = (folder: string | null) => api.inject({ method: "POST", url, payload: { folder } });
  try {
    await mkdir(path.join(custom, "Existing"), { recursive: true });
    expect((await save(custom)).json()).toEqual({ folder: custom });
    await api.close();
    const override = path.join(root, "Override");
    api = setup(override);
    expect((await api.inject({ url })).json()).toEqual({ folder: override });
    await api.close();
    api = setup();
    expect((await save("relative")).statusCode).toBe(422);
    expect((await api.inject({ url })).json()).toEqual({ folder: custom });
    const offline = path.join(root, "Offline");
    await rename(custom, offline);
    expect((await api.inject({ url })).statusCode).toBe(422);
    expect((await save(null)).json()).toEqual({ folder: base });
    await expect(stat(custom)).rejects.toMatchObject({ code: "ENOENT" });
    expect((await stat(path.join(offline, "Existing"))).isDirectory()).toBe(true);
  } finally {
    await api.close();
    await rm(root, { recursive: true, force: true });
  }
});

it("detects missing FFprobe independently", async () => {
  const config = loadConfig({ FFPROBE_PATH: path.join(os.tmpdir(), "missing-ube-ffprobe.exe") });
  expect(await defaultProbes.ffprobe(config)).toMatchObject({ name: "ffprobe", status: "unavailable" });
});
