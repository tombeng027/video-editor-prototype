import { randomUUID } from "node:crypto";
import { DialogueMeasurementReplySchema as reply } from "@ve/schema";
import {
  dialogueBatchSize as batchSize, dialogueGeometry, prepareDialogueDelivery, reviewedDialogueVideo,
  type DialogueDeliveryOptions, type DialogueMeasurementRequest as Request, type planSubtitleOutput,
} from "@ve/timeline-core";

/** One delivery owns the worker. Loss includes destruction and process exit.
 * The adapter must reject missing fonts or incomplete layout instead of guessing. */
export type DialogueMeasurer = {
  lost: AbortSignal;
  measure(request: Request, signal: AbortSignal): Promise<unknown>;
};

type Job = DialogueDeliveryOptions & {
  signal: AbortSignal;
  timeoutMs: number;
  assertCurrent(): void;
};

async function requestBoxes(worker: DialogueMeasurer, request: Request, signal: AbortSignal) {
  const { token } = request;
  const length = request.texts.length;
  signal.throwIfAborted();
  let stop!: () => void;
  const interrupted = new Promise<never>((_, reject) => {
    stop = () => reject(signal.reason);
    signal.addEventListener("abort", stop, { once: true });
  });
  try {
    // Capture synchronous adapter failures even if the same call also signals loss.
    const pending = new Promise<unknown>(resolve => resolve(worker.measure(request, signal)));
    const raw = await Promise.race([pending, interrupted]);
    signal.throwIfAborted();
    const result = reply.safeParse(raw);
    if (!result.success || result.data.token !== token || result.data.boxes.length !== length ||
        result.data.boxes.some((item, i) => item.index !== i)) {
      throw new Error("Stale or incomplete Dialogue measurements. Review the delivery again.");
    }
    return result.data.boxes;
  } finally {
    signal.removeEventListener("abort", stop);
  }
}

/** No IPC or publication here. The delivery owner releases the worker after
 * rendering or failure. A single deadline includes every measurement batch. */
export async function measureDialogueDelivery(
  plan: ReturnType<typeof planSubtitleOutput>, worker: DialogueMeasurer, job: Job,
) {
  job.signal.throwIfAborted();
  job.assertCurrent();
  const options = { maxActiveBytes: job.maxActiveBytes, acceptWarnings: job.acceptWarnings };
  const video = reviewedDialogueVideo(plan, options);
  if (!video) return null;
  if (!Number.isInteger(job.timeoutMs) || job.timeoutMs < 1 || job.timeoutMs > 2_147_483_647) {
    throw new RangeError("Invalid Dialogue measurement deadline.");
  }
  const snapshot = structuredClone({ video, issues: plan.issues, subtitles: [] });
  const cues = snapshot.video.burned;
  const area = dialogueGeometry(video);
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(new Error("Dialogue measurement timed out.")), job.timeoutMs);
  const signal = AbortSignal.any([job.signal, worker.lost, deadline.signal]);
  try {
    const sizes = new Map<string, { width: number; height: number }>();
    for (let i = 0; i < cues.length; i += batchSize) {
      job.assertCurrent();
      const batch = cues.slice(i, i + batchSize);
      const boxes = await requestBoxes(worker, {
        token: randomUUID(), area: { ...area }, texts: batch.map(cue => cue.text),
        ...(batch.some(cue => cue.color) && { colors: batch.map(cue => cue.color ?? null) }),
      }, signal);
      boxes.forEach((size, j) => sizes.set(batch[j]!.id, size));
    }
    signal.throwIfAborted();
    job.assertCurrent();
    return prepareDialogueDelivery(snapshot, cue => sizes.get(cue.id)!, options);
  } finally {
    clearTimeout(timer);
  }
}
