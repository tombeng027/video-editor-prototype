import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rename, rm, rmdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Rational } from "@ve/schema";
import { runFfmpeg } from "./ffmpegRun.js";
import { proxyArgs, type ProxySegment } from "./proxy.js";
import { reportDiagnostic } from "./diagnostics.js";

const MAX_SEGMENTS = 6;
const MAX_SEGMENT_SECONDS = 10;

export type SegmentRequest = ProxySegment & {
  projectGeneration: number;
  assetId: string;
  contentHash: string;
  source: string;
  fps: Rational;
  hasAudio: boolean;
};

export type SegmentState = {
  key: string;
  state: "queued" | "running" | "ready" | "failed";
  diagnosticId?: string;
};

type Entry = {
  request: SegmentRequest;
  state: SegmentState["state"];
  file?: string;
  diagnosticId?: string;
  leases: number;
  used: number;
};

export type SegmentRunner = (input: {
  request: SegmentRequest;
  outFile: string;
  signal: AbortSignal;
}) => Promise<void>;

const keyFor = (request: SegmentRequest) => createHash("sha256").update(JSON.stringify([
  request.projectGeneration, request.assetId, request.contentHash, request.source,
  request.fps.num, request.fps.den, request.hasAudio, request.startSeconds, request.durationSeconds,
])).digest("hex");

const validate = (request: SegmentRequest) => {
  if (!Number.isSafeInteger(request.projectGeneration) || request.projectGeneration < 0 ||
    !request.assetId || !request.contentHash || !path.isAbsolute(request.source) ||
    !Number.isSafeInteger(request.fps.num) || request.fps.num <= 0 ||
    !Number.isSafeInteger(request.fps.den) || request.fps.den <= 0 ||
    !Number.isFinite(request.startSeconds) || request.startSeconds < 0 ||
    !Number.isFinite(request.durationSeconds) || request.durationSeconds <= 0 ||
    request.durationSeconds > MAX_SEGMENT_SECONDS) {
    throw new RangeError("Invalid preview segment request.");
  }
};

export class SegmentPreview {
  private readonly entries = new Map<string, Entry>();
  private demand: string[] = [];
  private active: { key: string; controller: AbortController } | null = null;
  private work: Promise<void> | null = null;
  private directory: string | null = null;
  private readonly files = new Set<string>();
  private cleanupFailure: string | null = null;
  private closed = false;
  private closeTask: Promise<void> | null = null;
  private clock = 0;
  private listeners = new Set<() => void>();

  constructor(private readonly runner: SegmentRunner) {}

  static withFfmpeg(ffmpegPath: string): SegmentPreview {
    return new SegmentPreview(({ request, outFile, signal }) => runFfmpeg({
      ffmpegPath,
      args: proxyArgs(request, outFile, request),
      durationSeconds: request.durationSeconds,
      signal,
      onProgress: () => undefined,
    }));
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    for (const listener of this.listeners) listener();
  }

  snapshot(): SegmentState[] {
    return this.demand.map((key) => {
      const entry = this.entries.get(key)!;
      return { key, state: entry.state, ...(entry.diagnosticId ? { diagnosticId: entry.diagnosticId } : {}) };
    });
  }

  setDemand(requests: readonly SegmentRequest[]): void {
    if (this.closed) throw new Error("Segment preview is closed.");
    if (this.cleanupFailure) throw new Error(`Segment cleanup failed. Close the preview and check diagnostic ID ${this.cleanupFailure}.`);
    if (requests.length > MAX_SEGMENTS) throw new RangeError("Too many preview segments requested.");
    requests.forEach(validate);
    const keys = requests.map(keyFor);
    if (new Set(keys).size !== keys.length) throw new RangeError("Duplicate preview segment requested.");
    for (let i = 0; i < requests.length; i++) {
      const key = keys[i]!;
      const existing = this.entries.get(key);
      if (existing) existing.used = ++this.clock;
      else this.entries.set(key, { request: { ...requests[i]!, fps: { ...requests[i]!.fps } }, state: "queued", leases: 0, used: ++this.clock });
    }
    this.demand = keys;
    for (const [key, entry] of this.entries) {
      if (!keys.includes(key) && entry.state !== "ready" && this.active?.key !== key) this.entries.delete(key);
    }
    const firstPending = keys.find((key) => this.entries.get(key)?.state === "queued");
    if (this.active && (!keys.includes(this.active.key) ||
      (firstPending && keys.indexOf(firstPending) < keys.indexOf(this.active.key)))) {
      this.active.controller.abort();
    }
    this.notify();
    this.pump();
  }

  retry(key: string): void {
    if (this.cleanupFailure) throw new Error(`Segment cleanup failed. Close the preview and check diagnostic ID ${this.cleanupFailure}.`);
    const entry = this.entries.get(key);
    if (this.closed || !this.demand.includes(key) || entry?.state !== "failed") {
      throw new Error("The requested segment is not awaiting retry.");
    }
    entry.state = "queued";
    delete entry.diagnosticId;
    this.notify();
    this.pump();
  }

  acquire(key: string): { file: string; release: () => void } {
    const entry = this.entries.get(key);
    if (this.closed || !this.demand.includes(key) || entry?.state !== "ready" || !entry.file) {
      throw new Error("The requested segment is not ready.");
    }
    entry.leases++;
    entry.used = ++this.clock;
    let released = false;
    return { file: entry.file, release: () => {
      if (released) return;
      released = true;
      entry.leases--;
      this.pump();
    } };
  }

  private pump(): void {
    if (this.closed || this.work || this.cleanupFailure) return;
    const key = this.demand.find((item) => this.entries.get(item)?.state === "queued");
    if (!key) return;
    const entry = this.entries.get(key)!;
    const ready = [...this.entries.entries()].filter(([, item]) => item.state === "ready");
    const evict = ready.length >= MAX_SEGMENTS
      ? ready.filter(([item, value]) => !this.demand.includes(item) && value.leases === 0)
        .sort((a, b) => a[1].used - b[1].used)[0]
      : undefined;
    if (ready.length >= MAX_SEGMENTS && !evict) return;
    if (evict) this.entries.delete(evict[0]);
    const controller = new AbortController();
    this.active = { key, controller };
    entry.state = "running";
    this.work = Promise.resolve().then(() => this.run(key, entry, controller, evict)).finally(() => {
      this.active = null;
      this.work = null;
      this.pump();
    });
    this.notify();
  }

  private async run(key: string, entry: Entry, controller: AbortController, evict?: [string, Entry]): Promise<void> {
    let part: string | undefined;
    let output: string | undefined;
    try {
      if (evict) {
        try {
          await rm(evict[1].file!, { force: true });
          this.files.delete(evict[1].file!);
        } catch (error) {
          entry.state = "failed";
          this.cleanupFailure = reportDiagnostic("BACKGROUND_JOB_FAILED", error, { route: "segment cleanup" });
          entry.diagnosticId = this.cleanupFailure;
          return;
        }
      }
      if (controller.signal.aborted || this.closed) return;
      this.directory ??= await mkdtemp(path.join(os.tmpdir(), "ve-segments-"));
      if (controller.signal.aborted || this.closed) return;
      output = path.join(this.directory, `${randomUUID()}.mp4`);
      part = `${output}.part`;
      this.files.add(part);
      await this.runner({ request: entry.request, outFile: part, signal: controller.signal });
      if (controller.signal.aborted || this.closed || !this.demand.includes(key)) return;
      await rename(part, output);
      this.files.delete(part);
      this.files.add(output);
      part = undefined;
      if (controller.signal.aborted || this.closed || !this.demand.includes(key)) {
        await rm(output, { force: true });
        this.files.delete(output);
        output = undefined;
        return;
      }
      entry.file = output;
      entry.state = "ready";
      entry.used = ++this.clock;
      output = undefined;
    } catch (error) {
      if (!controller.signal.aborted && !this.closed) {
        entry.state = "failed";
        entry.diagnosticId = reportDiagnostic("BACKGROUND_JOB_FAILED", error, { route: "segment preparation" });
      }
    } finally {
      try {
        if (part) { await rm(part, { force: true }); this.files.delete(part); }
        if (output) { await rm(output, { force: true }); this.files.delete(output); }
      } catch (error) {
        entry.state = "failed";
        this.cleanupFailure = reportDiagnostic("BACKGROUND_JOB_FAILED", error, { route: "segment cleanup" });
        entry.diagnosticId = this.cleanupFailure;
      }
      if (entry.state === "running") {
        if (this.demand.includes(key) && !this.closed) entry.state = "queued";
        else this.entries.delete(key);
      }
      this.notify();
    }
  }

  close(): Promise<void> {
    if (this.closeTask) return this.closeTask;
    if ([...this.entries.values()].some((entry) => entry.leases > 0)) {
      return Promise.reject(new Error("Release preview segment leases before closing."));
    }
    this.closed = true;
    this.active?.controller.abort();
    this.closeTask = this.cleanup().finally(() => { this.closeTask = null; });
    return this.closeTask;
  }

  private async cleanup(): Promise<void> {
    await this.work;
    for (const file of this.files) {
      await rm(file, { force: true });
      this.files.delete(file);
    }
    if (this.directory) {
      await rmdir(this.directory);
      this.directory = null;
    }
    this.entries.clear();
    this.demand = [];
    this.notify();
  }
}
