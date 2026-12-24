import { EventEmitter } from "node:events";
import { PassThrough, Writable } from "node:stream";
import { setImmediate as nextTurn } from "node:timers/promises";
import { beforeEach, expect, it, vi } from "vitest";
import { runFfmpeg } from "./ffmpegRun.js";

const process = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock("node:child_process", () => ({ spawn: process.spawn }));

beforeEach(() => { process.spawn.mockReset(); });

function mockFfmpegChild(stdin: Writable = new PassThrough()) {
  const child = Object.assign(new EventEmitter(), {
    stdin,
    kill: vi.fn(),
    stdout: new EventEmitter(),
    stderr: new EventEmitter(),
  });
  process.spawn.mockReturnValue(child);
  return child;
}

it("waits for close after an abort error before settling the writer", async () => {
  const child = mockFfmpegChild();
  let settled = false;
  const error = new Error("aborted");
  const result = runFfmpeg({
    ffmpegPath: "ffmpeg", args: [], durationSeconds: 1,
    signal: new AbortController().signal, onProgress: () => {},
  });
  void result.then(() => { settled = true; }, () => { settled = true; });
  child.emit("error", error);
  await nextTurn();
  expect(settled).toBe(false);
  child.emit("close", null);
  await expect(result).rejects.toBe(error);
  expect(settled).toBe(true);
});

it("retains progress and stderr failures while waiting for close", async () => {
  const child = mockFfmpegChild();
  const progress = vi.fn();
  const result = runFfmpeg({
    ffmpegPath: "ffmpeg", args: [], durationSeconds: 2,
    signal: new AbortController().signal, onProgress: progress,
  });
  child.stdout.emit("data", Buffer.from("out_time_us=100"));
  expect(progress).not.toHaveBeenCalled();
  child.stdout.emit("data", Buffer.from("0000\n"));
  child.stderr.emit("data", Buffer.from("context\nlast error\n"));
  expect(progress).toHaveBeenCalledExactlyOnceWith(0.5);
  child.emit("close", 1);
  await expect(result).rejects.toThrow(/^last error$/);
});

it("settles a failed spawn when its streams close", async () => {
  const child = mockFfmpegChild();
  const error = new Error("ENOENT");
  const result = runFfmpeg({
    ffmpegPath: "missing", args: [], durationSeconds: 1,
    signal: new AbortController().signal, onProgress: () => {},
  });
  child.emit("error", error);
  child.emit("close", -1);
  await expect(result).rejects.toBe(error);
});

it("waits for a pending frame write after close and reports its failure even on exit zero", async () => {
  let finish!: (error?: Error | null) => void;
  const child = mockFfmpegChild(new Writable({
    write(_chunk, _encoding, done) { finish = done; },
  }));
  const result = runFfmpeg({
    ffmpegPath: "ffmpeg", args: [], durationSeconds: 1,
    signal: new AbortController().signal, onProgress: () => {},
    frames: (async function* () { yield Buffer.from([1]); })(),
  });
  const settled = vi.fn();
  void result.then(settled, settled);
  await nextTurn();
  expect(finish).toBeTypeOf("function");
  child.emit("close", 0);
  await nextTurn();
  expect(settled).not.toHaveBeenCalled();
  const error = new Error("frame write failed");
  finish(error);
  await expect(result).rejects.toBe(error);
});
