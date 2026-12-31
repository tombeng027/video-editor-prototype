import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PRESET_BYTE_LIMIT } from "@ve/schema";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportPreset } from "./presetExport.js";
import { readPreset } from "./presetRead.js";

let directory: string;
let target: string;
beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "ube-read-"));
  target = path.join(directory, "file.ubeanim");
});
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

describe("desktop preset review", () => {
  it("reads an exported preset once and keeps the reviewed snapshot independent of later file edits", async () => {
    const candidate = { name: "Night", layout: "whole", regions: [{
      entrance: { id: "entrance.zoom", version: 1, durationFrames: 15 },
      effects: { entrance: { shake: 25, tint: 50 }, exit: {} },
    }] };
    expect((await exportPreset({ ...candidate, id: "102b0c5c-9114-4bd2-8b90-2f5ed6ac4308" }, async () => target)).status).toBe("saved");
    const picker = vi.fn().mockResolvedValue(target);
    const result = await readPreset(picker);
    await writeFile(target, "changed");
    expect(picker).toHaveBeenCalledOnce();
    expect(result).toEqual({ status: "ready", candidate });
  });

  it("distinguishes cancellation, inaccessible paths and non-files without exposing paths", async () => {
    expect(await readPreset(async () => null)).toEqual({ status: "cancelled" });
    for (const file of [target, directory]) {
      expect(await readPreset(async () => file)).toEqual({ status: "failed", code: "unreadable" });
    }
  });

  it.each([
    [Buffer.alloc(PRESET_BYTE_LIMIT + 1), "too-large"],
    [Buffer.from([0xc0, 0x80]), "invalid-utf8"],
    [Buffer.from("{"), "invalid-json"],
    [Buffer.from('{"format":"ubeanim","version":99}'), "unsupported-version"],
    [Buffer.from('{"format":"ubeanim","format":"other"}'), "duplicate-key"],
  ] as const)("rejects invalid input #%#", async (content, code) => {
    await writeFile(target, content);
    expect(await readPreset(async () => target)).toEqual({ status: "failed", code });
  });
});
