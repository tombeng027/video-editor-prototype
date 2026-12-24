import { describe, expect, it, vi } from "vitest";
import { DialogueMeasurementRequestSchema, toStoredProject } from "@ve/schema";
import { createEmptyProject, planSubtitleOutput, serializePlannedSrt } from "@ve/timeline-core";
import { measureDialogueDelivery, type DialogueMeasurer } from "./dialogueMeasurement.js";

function project(count = 2) {
  const p = createEmptyProject({ id: "p", name: "Example", width: 640, height: 360, fps: { num: 30, den: 1 } });
  p.textTracks = [{ id: "t", name: "Title", order: 0, visible: true, locked: false, clips: [{
    id: "bed", text: "Title", timelineStart: 0, durationFrames: 30, width: 0.8,
    style: { fontFamily: "Arial", fontSize: 32, align: "center", color: "#ffffff", bold: false, italic: false },
    transform: { x: 0.5, y: 0.5, opacity: 1, scale: 1 },
  }] }];
  p.captionCues = Array.from({ length: count }, (_, i) => ({ id: String(i), start: i, end: i + 1, text: "Line " + i }));
  return toStoredProject(p);
}

const choices = { video: true, burnCaptions: true, srt: "combined" } as const;
type Request = Parameters<DialogueMeasurer["measure"]>[0];
function valid({ token, texts }: Request) {
  return { token, boxes: texts.map((_, index) => ({ index, width: 100, height: 20 })) };
}
function setup() {
  const cancel = new AbortController(), loss = new AbortController();
  const job = { signal: cancel.signal, maxActiveBytes: 14336, timeoutMs: 1000, assertCurrent: vi.fn() };
  const worker: DialogueMeasurer = { lost: loss.signal, measure: vi.fn(async request => valid(request)) };
  return { job, worker, cancel, loss, plan: planSubtitleOutput(project(), choices) };
}

describe("Dialogue measurement contract", () => {
  it("keeps foreground overrides aligned across batches without changing SRT content", async () => {
    const { worker, job } = setup();
    const p = project(66);
    const baseline = serializePlannedSrt(planSubtitleOutput(p, choices));
    const row = p.dialogueTracks[0]!;
    row.cues[63]!.style = { color: "#00ff00" };
    row.cues[64]!.style = { color: "#ffaa00" };
    const plan = planSubtitleOutput(p, choices);
    expect(serializePlannedSrt(plan)).toEqual(baseline);
    const requests: Request[] = [];
    worker.measure = async request => { requests.push(DialogueMeasurementRequestSchema.parse(request)); return valid(request); };
    await measureDialogueDelivery(plan, worker, job);
    expect(requests[0]!.colors?.slice(-2)).toEqual([null, "#00ff00"]);
    expect(requests[1]!.colors).toEqual(["#ffaa00", null]);
    for (const colors of [["#ffaa00"], ["bogus", null]]) {
      expect(DialogueMeasurementRequestSchema.safeParse({ ...requests[1], colors }).success).toBe(false);
    }
    row.style = { color: "#abcdef" };
    expect(planSubtitleOutput(p, choices).video!.burned.slice(-3).map(cue => cue.color))
      .toEqual(["#00ff00", "#ffaa00", "#abcdef"]);
  });
  it("bounds request size, isolates the snapshot and renews each token", async () => {
    const { job, worker } = setup();
    const plan = planSubtitleOutput(project(130), choices);
    const requests: Request[] = [];
    worker.measure = async request => { requests.push(request); return valid(request); };
    const pending = measureDialogueDelivery(plan, worker, job);
    plan.video!.burned[100]!.text = "New wording";
    const result = await pending;
    expect(requests.map(r => r.texts.length)).toEqual([64, 64, 2]);
    expect(new Set(requests.map(r => r.token)).size).toBe(3);
    expect(requests[1]!.texts[36]).toBe("Line 100");
    expect(requests[0]!.area.width).toBe(564);
    expect(result).toMatchObject({ ok: true, peakBytes: 14336, totalFrames: 130 });
  });

  it.each(["stale", "missing", "duplicate", "invalid"])("rejects a %s reply", async fault => {
    const { job, worker, plan } = setup();
    worker.measure = async request => {
      const response = valid(request);
      if (fault === "stale") response.token = "previous";
      if (fault === "missing") response.boxes.pop();
      if (fault === "duplicate") response.boxes[1]!.index = 0;
      if (fault === "invalid") response.boxes[0]!.height = 0;
      return response;
    };
    await expect(measureDialogueDelivery(plan, worker, job)).rejects.toThrow(/incomplete/);
  });

  it("rejects a replayed reply from an equally sized earlier batch", async () => {
    const { job, worker } = setup();
    let first: ReturnType<typeof valid> | undefined;
    worker.measure = async request => first ??= valid(request);
    await expect(measureDialogueDelivery(planSubtitleOutput(project(128), choices), worker, job))
      .rejects.toThrow(/Stale/);
  });

  it.each(["cancel", "loss"] as const)("stops a hung request on %s and ignores late replies", async event => {
    const context = setup();
    const { worker, plan, job } = context;
    let complete!: () => void;
    worker.measure = request => new Promise(resolve => { complete = () => resolve(valid(request)); });
    const pending = measureDialogueDelivery(plan, worker, job);
    context[event].abort(new Error(event));
    await expect(pending).rejects.toThrow(event);
    complete();
    const retry = setup();
    await expect(measureDialogueDelivery(plan, retry.worker, retry.job)).resolves.toMatchObject({ ok: true });
  });

  it("times out even when a worker never settles", async () => {
    const { worker, plan, job } = setup();
    worker.measure = () => new Promise(() => {});
    await expect(measureDialogueDelivery(plan, worker, { ...job, timeoutMs: 5 })).rejects.toThrow(/timed out/);
  });

  it("rejects a project change and stops before sending another batch", async () => {
    const { worker, job } = setup();
    const pending = measureDialogueDelivery(planSubtitleOutput(project(65), choices), worker, job);
    job.assertCurrent.mockImplementation(() => { throw new Error("Project changed"); });
    await expect(pending).rejects.toThrow("Project changed");
    expect(worker.measure).toHaveBeenCalledTimes(1);
  });

  it("propagates a missing font without substituting another style", async () => {
    const { worker, plan, job } = setup();
    worker.measure = async () => { throw new Error("Font unavailable"); };
    await expect(measureDialogueDelivery(plan, worker, job)).rejects.toThrow("Font unavailable");
  });

  it("blocks unsupported styling even alongside a supported color and still permits SRT", async () => {
    const { worker, job } = setup();
    const p = project();
    p.dialogueTracks[0]!.style = { bold: true };
    p.dialogueTracks[0]!.cues[0]!.style = { color: "#00ff00" };
    const plan = planSubtitleOutput(p, choices);
    await expect(measureDialogueDelivery(plan, worker, job)).rejects.toThrow(/styling/);
    expect(serializePlannedSrt(plan)).toHaveLength(1);
    const srt = planSubtitleOutput(p, { ...choices, video: false });
    await expect(measureDialogueDelivery(srt, worker, job)).resolves.toBeNull();
    expect(worker.measure).not.toHaveBeenCalled();
  });
});
