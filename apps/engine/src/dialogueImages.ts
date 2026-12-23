import { randomUUID } from "node:crypto";
import { DialogueImageReplySchema, maxDialogueImageBytes, type DialogueImageRequest } from "@ve/schema";
import { dialogueSurfaceSize, type prepareDialogueDelivery } from "@ve/timeline-core";

type Schedule = Extract<ReturnType<typeof prepareDialogueDelivery>, { ok: true }>;
type Worker = { image(request: DialogueImageRequest, signal: AbortSignal): Promise<unknown> };

/** Coordinates include the inset and shadow padding once. The consumer must
 * release each payload before resolving. No per-frame image list is retained. */
export async function transferDialogueImages(
  plan: Schedule, worker: Worker, signal: AbortSignal,
  consume: (image: { rgba: Uint8Array; width: number; height: number; x: number; y: number;
    start: number; end: number }) => Promise<void>,
) {
  signal.throwIfAborted();
  // Check every size before handing off even the first image.
  for (const event of plan.events) {
    for (const box of event.add) {
      if (dialogueSurfaceSize(box).bytes > maxDialogueImageBytes) {
        throw new RangeError("Dialogue surface exceeds the image transfer limit.");
      }
    }
  }
  for (const event of plan.events) {
    for (const box of event.add) {
      signal.throwIfAborted();
      const { bytes, width, height, padding } = dialogueSurfaceSize(box);
      const token = randomUUID();
      const raw = await worker.image({
        kind: "rgba", token, area: { ...plan.area }, text: box.cue.text,
        ...(box.cue.color && { color: box.cue.color }),
        width: box.width, height: box.height, bytes,
      }, signal);
      signal.throwIfAborted();
      const reply = DialogueImageReplySchema.safeParse(raw);
      if (!reply.success || reply.data.token !== token || reply.data.rgba.byteLength !== bytes) {
        throw new Error("Invalid or stale Dialogue image.");
      }
      await consume({
        rgba: reply.data.rgba, width, height,
        x: plan.area.x + box.left - padding, y: plan.area.y + box.top - padding,
        start: box.cue.start, end: box.cue.end,
      });
      signal.throwIfAborted();
    }
  }
}
