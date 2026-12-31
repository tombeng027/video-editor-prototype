import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decodeAnimationPreset } from "@ve/schema";
import { exportPreset, presetFilename } from "./presetExport.js";

const rename = vi.hoisted(() => vi.fn());
vi.mock("node:fs/promises", async importOriginal => {
  const fs = await importOriginal<typeof import("node:fs/promises")>();
  rename.mockImplementation(fs.rename);
  return { ...fs, rename };
});
const saved = {
  id: "102b0c5c-9114-4bd2-8b90-2f5ed6ac4308", name: "Wave: 1", layout: "vertical",
  regions: [{ entrance: { id: "entrance.zoom", version: 1, durationFrames: 15 },
    effects: { entrance: { shake: 50, tint: 75 }, exit: {} } }, {}],
};
let directory: string;
beforeEach(async () => { directory = await mkdtemp(path.join(tmpdir(), "ube-export-")); });
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

describe("desktop preset export", () => {
  it.each([["CON", "_CON"], ["..", "Animation"], ["a/b:c*?", "a_b_c__"],
    ["New.ubeanim", "New"], ["星 🌊. ", "星 🌊"]])("suggests safe names for %s", (name, stem) => {
    expect(presetFilename(name)).toBe(stem + ".ubeanim");
  });

  it("rejects invalid requests before opening a dialog and makes cancellation inert", async () => {
    const pick = vi.fn().mockResolvedValue(null);
    expect(await exportPreset({ ...saved, path: "elsewhere" }, pick)).toEqual({ status: "failed", code: "invalid" });
    expect(pick).not.toHaveBeenCalled();
    expect(await exportPreset(saved, pick)).toEqual({ status: "cancelled" });
    expect(pick).toHaveBeenCalledWith("Wave_ 1.ubeanim");
    expect(await readdir(directory)).toEqual([]);
  });

  it("replaces only the chosen file and writes a portable ID-free design", async () => {
    const target = path.join(directory, "Preset.ubeanim");
    await writeFile(target, "old");
    expect(await exportPreset(saved, async () => target)).toEqual({ status: "saved", filename: "Preset.ubeanim" });
    const { name, layout, regions } = saved;
    expect(decodeAnimationPreset(await readFile(target))).toEqual({ ok: true, data: { name, layout, regions } });
    expect(await readdir(directory)).toEqual(["Preset.ubeanim"]);
  });

  it("does not overwrite an unconfirmed suffix or write another file type", async () => {
    const stem = path.join(directory, "Wave");
    expect((await exportPreset(saved, async () => stem)).status).toBe("saved");
    const before = await readFile(stem + ".ubeanim");
    expect(await exportPreset({ ...saved, name: "Other" }, async () => stem)).toEqual({ status: "failed", code: "exists" });
    expect(await exportPreset(saved, async () => stem + ".mp4")).toEqual({ status: "failed", code: "extension" });
    expect(await readFile(stem + ".ubeanim")).toEqual(before);
    expect(await readdir(directory)).toEqual(["Wave.ubeanim"]);
  });

  it.each([["EPERM", "permission"], ["ENOSPC", "space"], ["EIO", "write"]])("keeps the original after %s", async (code, issue) => {
    const target = path.join(directory, "Original.ubeanim");
    await writeFile(target, "original");
    rename.mockRejectedValueOnce(Object.assign(new Error("private path"), { code }));
    expect(await exportPreset(saved, async () => target)).toEqual({ status: "failed", code: issue });
    expect(await readFile(target, "utf8")).toBe("original");
    expect(await readdir(directory)).toEqual(["Original.ubeanim"]);
  });
});
