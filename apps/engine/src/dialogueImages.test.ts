import { describe, expect, it, vi } from "vitest";
import type { DialogueImageRequest } from "@ve/schema";
import { prepareDialogueDelivery } from "@ve/timeline-core";
import { transferDialogueImages } from "./dialogueImages.js";

function schedule(oversized = false) {
  const burned = [0, 1].map(start => ({
    kind: "dialogue" as const, trackId: "row", id: String(start), start, end: start + 1, text: "Test",
  }));
  const plan = prepareDialogueDelivery({
    video: { width: 3840, height: 2160, fps: { num: 30, den: 1 }, outputFps: { num: 30, den: 1 }, totalFrames: 2, burned },
    subtitles: [], issues: [],
  }, cue => ({ width: 3378, height: oversized && cue.start ? 1600 : 20 }),
  { maxActiveBytes: 32 * 1024 * 1024 });
  if (!plan?.ok) throw new Error("Expected a valid delivery.");
  return plan;
}

function image({ token, bytes }: DialogueImageRequest) {
  return { token, rgba: new Uint8Array(bytes) };
}

describe("isolated Dialogue image transfer", () => {
  it("passes only the RGBA view and applies the padded origin once", async () => {
    const worker = { image: async ({ token, bytes }: DialogueImageRequest) => {
      const message = new Uint8Array(bytes + 66).fill(255);
      const rgba = message.subarray(64, 64 + bytes);
      rgba.fill(0);
      return { token, rgba };
    } };
    const starts: number[] = [];
    await transferDialogueImages(schedule(), worker, new AbortController().signal, async payload => {
      expect(payload.rgba.byteLength).toBe(3390 * 32 * 4);
      expect(payload.rgba.some(Boolean)).toBe(false);
      expect([payload.x, payload.y, payload.end]).toEqual([225, 2004, payload.start + 1]);
      starts.push(payload.start);
    });
    expect(starts).toEqual([0, 1]);
  });

  it.each(["short", "long", "stale"])("stops on a %s reply before consumption", async fault => {
    const consume = vi.fn();
    const worker = { image: async (request: DialogueImageRequest) => image({
      ...request, token: fault === "stale" ? "00000000-0000-4000-8000-000000000000" : request.token,
      bytes: request.bytes + (fault === "short" ? -1 : fault === "long" ? 1 : 0),
    }) };
    await expect(transferDialogueImages(schedule(), worker, new AbortController().signal, consume))
      .rejects.toThrow(/Invalid or stale/);
    expect(consume).not.toHaveBeenCalled();
  });

  it("checks later oversized cues before requesting the first surface", async () => {
    const worker = { image: vi.fn() };
    await expect(transferDialogueImages(schedule(true), worker, new AbortController().signal, vi.fn()))
      .rejects.toThrow(/transfer limit/);
    expect(worker.image).not.toHaveBeenCalled();
  });

  it("waits for the consumer and stops before another request after cancellation", async () => {
    const controller = new AbortController();
    const worker = { image: vi.fn(async (request: DialogueImageRequest) => image(request)) };
    const pending = transferDialogueImages(schedule(), worker, controller.signal, async () => {
      await Promise.resolve();
      controller.abort(new Error("Cancelled"));
    });
    await expect(pending).rejects.toThrow(/Cancelled/);
    expect(worker.image).toHaveBeenCalledTimes(1);
  });
});
