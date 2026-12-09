import { mkdir, mkdtemp, readFile, rm, rmdir, stat, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SegmentPreview, type SegmentRequest } from "./segmentPreview.js";

vi.mock("node:fs/promises", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:fs/promises")>();
  return { ...original, mkdtemp: vi.fn(original.mkdtemp) };
});

const request = (startSeconds: number): SegmentRequest => ({
  projectGeneration: 1,
  assetId: "video",
  contentHash: "fingerprint",
  source: path.resolve("synthetic-original.mp4"),
  fps: { num: 60, den: 1 },
  hasAudio: true,
  startSeconds,
  durationSeconds: 1,
});

const hasFfmpeg = (() => {
  try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); return true; }
  catch { return false; }
})();

describe("experimental segment preparation", () => {
  const managers: SegmentPreview[] = [];
  afterEach(async () => {
    for (const manager of managers.splice(0)) await manager.close();
    vi.restoreAllMocks();
  });

  it("prioritizes a new seek, settles cancellation, and then prepares remaining demand", async () => {
    const calls: number[] = [];
    let active = 0;
    let maximumActive = 0;
    const manager = new SegmentPreview(async ({ request: item, outFile, signal }) => {
      active++;
      maximumActive = Math.max(maximumActive, active);
      calls.push(item.startSeconds);
      try {
        if (calls.length === 1) {
          await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
          await writeFile(outFile, "cancelled output");
          throw new Error("cancelled");
        }
        await writeFile(outFile, String(item.startSeconds));
      } finally { active--; }
    });
    managers.push(manager);
    manager.setDemand([request(0)]);
    await vi.waitFor(() => expect(calls).toEqual([0]));
    manager.setDemand([request(10), request(0)]);
    await vi.waitFor(() => expect(manager.snapshot().map((entry) => entry.state)).toEqual(["ready", "ready"]));
    expect(calls).toEqual([0, 10, 0]);
    expect(maximumActive).toBe(1);
    const lease = manager.acquire(manager.snapshot()[0]!.key);
    expect(await readFile(lease.file, "utf8")).toBe("10");
    lease.release();
  });

  it("does not start a cancelled writer after temporary directory creation", async () => {
    const original = await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");
    let unblock!: () => void;
    let directoryCreated!: () => void;
    const created = new Promise<void>((resolve) => { directoryCreated = resolve; });
    const gate = new Promise<void>((resolve) => { unblock = resolve; });
    vi.mocked(mkdtemp).mockImplementationOnce(async () => {
      const directory = await original.mkdtemp(path.join(os.tmpdir(), "ve-segment-race-"));
      directoryCreated();
      await gate;
      return directory;
    });
    const runner = vi.fn(async ({ outFile }: { outFile: string }) => { await writeFile(outFile, "complete"); });
    const manager = new SegmentPreview(runner);
    managers.push(manager);
    manager.setDemand([request(0)]);
    await created;
    manager.setDemand([request(10)]);
    unblock();
    await vi.waitFor(() => expect(manager.snapshot()[0]?.state).toBe("ready"));
    expect(runner).toHaveBeenCalledOnce();
    expect(runner.mock.calls[0]?.[0]).toMatchObject({ request: { startSeconds: 10 } });
  });

  it("bounds cached files and never evicts a leased segment", async () => {
    const manager = new SegmentPreview(async ({ request: item, outFile }) => {
      await writeFile(outFile, String(item.startSeconds));
    });
    managers.push(manager);
    manager.setDemand(Array.from({ length: 6 }, (_, index) => request(index)));
    await vi.waitFor(() => expect(manager.snapshot().every((entry) => entry.state === "ready")).toBe(true));
    const leases = manager.snapshot().map((entry) => manager.acquire(entry.key));
    const files = leases.map((lease) => lease.file);
    manager.setDemand([request(20)]);
    expect(manager.snapshot()[0]?.state).toBe("queued");
    await expect(manager.close()).rejects.toThrow("Release preview segment leases");
    leases[0]!.release();
    await vi.waitFor(() => expect(manager.snapshot()[0]?.state).toBe("ready"));
    await expect(stat(files[0]!)).rejects.toMatchObject({ code: "ENOENT" });
    for (const file of files.slice(1)) expect((await stat(file)).isFile()).toBe(true);
    for (const lease of leases) lease.release();
    await manager.close();
    for (const file of files) await expect(stat(file)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("reuses a nearby segment but invalidates it for a different source or project generation", async () => {
    const runner = vi.fn(async ({ outFile }: { outFile: string }) => { await writeFile(outFile, "complete"); });
    const manager = new SegmentPreview(runner);
    managers.push(manager);
    manager.setDemand([request(0)]);
    await vi.waitFor(() => expect(manager.snapshot()[0]?.state).toBe("ready"));
    const firstKey = manager.snapshot()[0]!.key;
    manager.setDemand([]);
    manager.setDemand([request(0)]);
    expect(manager.snapshot()[0]).toMatchObject({ key: firstKey, state: "ready" });
    expect(runner).toHaveBeenCalledOnce();
    manager.setDemand([{ ...request(0), contentHash: "replacement" }, { ...request(0), projectGeneration: 2 }]);
    await vi.waitFor(() => expect(manager.snapshot().every((entry) => entry.state === "ready")).toBe(true));
    expect(manager.snapshot().map((entry) => entry.key)).not.toContain(firstKey);
    expect(runner).toHaveBeenCalledTimes(3);
  });

  it("does not start two writers when a listener updates demand synchronously", async () => {
    let active = 0;
    let maxActive = 0;
    const manager = new SegmentPreview(async ({ outFile }) => {
      active++;
      maxActive = Math.max(active, maxActive);
      try { await writeFile(outFile, "complete"); } finally { active--; }
    });
    managers.push(manager);
    let updated = false;
    manager.subscribe(() => {
      if (!updated && manager.snapshot()[0]?.state === "running") {
        updated = true;
        manager.setDemand([request(0), request(1)]);
      }
    });
    manager.setDemand([request(0)]);
    await vi.waitFor(() => expect(manager.snapshot().map((entry) => entry.state)).toEqual(["ready", "ready"]));
    expect(maxActive).toBe(1);
  });

  it("surfaces failures without private paths and permits explicit retry", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    let attempts = 0;
    const manager = new SegmentPreview(async ({ outFile }) => {
      if (++attempts === 1) throw new Error("private source path");
      await writeFile(outFile, "complete");
    });
    managers.push(manager);
    manager.setDemand([request(0)]);
    await vi.waitFor(() => expect(manager.snapshot()[0]?.state).toBe("failed"));
    const failed = manager.snapshot()[0]!;
    expect(failed.diagnosticId).toBeTruthy();
    expect(JSON.stringify(failed)).not.toContain("private source path");
    expect(String(log.mock.calls[0]?.[0])).not.toContain("private source path");
    manager.retry(failed.key);
    await vi.waitFor(() => expect(manager.snapshot()[0]?.state).toBe("ready"));
    expect(attempts).toBe(2);
  });

  it("waits for a cancelled writer and removes its late output on close", async () => {
    let started = false;
    let part = "";
    const manager = new SegmentPreview(async ({ outFile, signal }) => {
      part = outFile;
      started = true;
      await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
      await writeFile(outFile, "late output");
      throw new Error("cancelled");
    });
    managers.push(manager);
    manager.setDemand([request(0)]);
    await vi.waitFor(() => expect(started).toBe(true));
    await manager.close();
    await expect(stat(part)).rejects.toMatchObject({ code: "ENOENT" });
    await expect(stat(path.dirname(part))).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("blocks further work after a cleanup failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    let part = "";
    const manager = new SegmentPreview(async ({ outFile }) => {
      part = outFile;
      await mkdir(outFile);
      throw new Error("failed writer");
    });
    managers.push(manager);
    manager.setDemand([request(0)]);
    await vi.waitFor(() => expect(manager.snapshot()[0]?.state).toBe("failed"));
    expect(() => manager.retry(manager.snapshot()[0]!.key)).toThrow("Segment cleanup failed");
    expect(() => manager.setDemand([request(1)])).toThrow("Segment cleanup failed");
    await expect(manager.close()).rejects.toThrow();
    await rmdir(part);
    await manager.close();
  });

  it.skipIf(!hasFfmpeg)("prepares a playable segment with the real FFmpeg runner", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "ve-segment-source-"));
    const source = path.join(dir, "source.mkv");
    const manager = SegmentPreview.withFfmpeg("ffmpeg");
    managers.push(manager);
    try {
      execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-f", "lavfi",
        "-i", "testsrc2=s=320x180:r=30:d=3", "-c:v", "ffv1", source]);
      manager.setDemand([{ ...request(1), source, hasAudio: false, fps: { num: 30, den: 1 } }]);
      await vi.waitFor(() => expect(manager.snapshot()[0]?.state).toBe("ready"), { timeout: 10_000 });
      const lease = manager.acquire(manager.snapshot()[0]!.key);
      try {
        execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", lease.file,
          "-frames:v", "1", "-f", "null", "-"]);
      } finally { lease.release(); }
    } finally {
      await manager.close();
      await rm(source, { force: true });
      await rmdir(dir);
    }
  }, 15_000);

  it("rejects invalid requests without disturbing current demand", () => {
    const manager = new SegmentPreview(async () => undefined);
    managers.push(manager);
    expect(() => manager.setDemand([{ ...request(0), durationSeconds: 11 }])).toThrow(RangeError);
    expect(() => manager.setDemand([request(0), request(0)])).toThrow(RangeError);
    expect(manager.snapshot()).toEqual([]);
  });
});
