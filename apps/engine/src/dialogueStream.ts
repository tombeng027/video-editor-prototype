import type { planSubtitleOutput, prepareDialogueDelivery } from "@ve/timeline-core";
import { dialogueSurfaceSize } from "@ve/timeline-core";
import { openDialogueChannel } from "./dialogueChannel.js";
import { measureDialogueDelivery } from "./dialogueMeasurement.js";
import { transferDialogueImages } from "./dialogueImages.js";
import { selectDialogueComposition } from "./dialogueComposition.js";

type Schedule = Extract<ReturnType<typeof prepareDialogueDelivery>, { ok: true }>;
type Image = Parameters<Parameters<typeof transferDialogueImages>[3]>[0];
type Rect = { x: number; y: number; width: number; height: number };

export function bounds(plan: Schedule) {
  let x = Infinity, y = Infinity, right = 0, bottom = 0;
  for (const event of plan.events) for (const box of event.add) {
    const size = dialogueSurfaceSize(box);
    const left = plan.area.x + box.left - size.padding;
    const top = plan.area.y + box.top - size.padding;
    x = Math.min(x, left);
    y = Math.min(y, top);
    right = Math.max(right, left + size.width);
    bottom = Math.max(bottom, top + size.height);
  }
  return { x, y, width: right - x, height: bottom - y };
}

export function paint(strip: Buffer, rect: Rect, image: Image) {
  for (let row = 0; row < image.height; row++) {
    let dst = ((row + image.y - rect.y) * rect.width + image.x - rect.x) * 4;
    for (let col = 0; col < image.width; col++, dst += 4) {
      const src = (row * image.width + col) * 4;
      const alpha = image.rgba[src + 3]!;
      if (!alpha) continue;
      const behind = strip[dst + 3]! * (1 - alpha / 255);
      for (let c = 0; c < 3; c++) {
        strip[dst + c] = Math.round((image.rgba[src + c]! * alpha + strip[dst + c]! * behind) / (alpha + behind));
      }
      strip[dst + 3] = Math.round(alpha + behind);
    }
  }
}

export async function dialogueStream(snapshot: ReturnType<typeof planSubtitleOutput>, signal: AbortSignal, assertCurrent: () => void) {
  const worker = openDialogueChannel(true);
  try {
    const plan = await measureDialogueDelivery(snapshot, worker, {
      signal, assertCurrent, timeoutMs: 15000, maxActiveBytes: 16 * 1024 * 1024, acceptWarnings: true,
    });
    if (!plan?.ok) throw new Error("Dialogue does not fit the canvas or render budget. Check overlapping cues or export SRT.");
    const rect = bounds(plan);
    const size = rect.width * rect.height * 4;
    if (size + plan.peakBytes > 32 * 1024 * 1024) throw new Error("Dialogue exceeds the render budget.");
    const timing = selectDialogueComposition(plan);
    async function* generate(schedule: Schedule) {
      const strip = Buffer.alloc(size);
      const active = new Map<Schedule["events"][number]["add"][number], Image>();
      let next = 0;
      const count = timing.mode === "boundary" ? timing.updates.length : schedule.totalFrames;
      for (let index = 0; index < count; index++) {
        assertCurrent();
        const frame = timing.mode === "boundary" ? timing.updates[index] : index;
        const event = schedule.events[next];
        if (event && event.frame === frame) {
          next++;
          for (const box of event.remove) active.delete(box);
          let added = 0;
          await transferDialogueImages({ ...schedule, events: [event] }, worker,
            AbortSignal.any([signal, worker.lost, AbortSignal.timeout(15000)]),
            async image => { active.set(event.add[added++]!, image); });
          strip.fill(0);
          for (const image of active.values()) paint(strip, rect, image);
        }
        yield strip;
      }
    }
    return { rect: { ...rect, expression: timing.mode === "boundary" ? timing.expression : undefined },
      frames: generate(plan), close: worker.close };
  } catch (error) {
    worker.close();
    throw error;
  }
}
