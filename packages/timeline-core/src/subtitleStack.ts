type Cue = Readonly<{ trackId: string; id: string; start: number; end: number; text: string; color?: string }>;
type Size = { width: number; height: number };
type Placement = { cue: Cue; left: number; top: number } & Size;
type Overflow = { cue: Cue; reason: "width" | "height" | "stack" };

export { dialogueBatchSize, type DialogueMeasurementRequest } from "@ve/schema";

export const dialogueShadow = {
  offsets: [[-2, -2], [2, -2], [-2, 2], [2, 2]], blur: 2, color: "black",
} as const;

// Three standard deviations of blur plus one transparent guard pixel.
const padding = Math.max(...dialogueShadow.offsets.flat().map(Math.abs)) +
  Math.ceil(1.5 * dialogueShadow.blur) + 1;

/** Draw at the scheduled position minus padding. Never change line wrapping. */
export function dialogueSurfaceSize(box: Size) {
  checkSize(box);
  const width = box.width + 2 * padding, height = box.height + 2 * padding;
  return { width, height, padding, bytes: width * height * 4 };
}

/** Default Dialogue geometry in unscaled project pixels. */
export function dialogueGeometry({ width, height }: Size) {
  checkSize({ width, height });
  const x = Math.round(width * 0.06), y = Math.round(height * 0.06);
  const fontSize = Math.min(width, height) * 0.055;
  return { x, y, fontSize, width: width - 2 * x, height: height - 2 * y, gap: Math.ceil(fontSize * 0.2) };
}

function checkSize({ width, height }: Size) {
  if (![width, height].every(value => Number.isSafeInteger(value) && value > 0)) {
    throw new RangeError("Expected positive whole pixel dimensions.");
  }
}

/** Plan once in project pixels. Supply visible cues in transcript order and
 * wrapped layout bounds excluding shadow padding. Coordinates are relative to the
 * available rectangle. A nonempty overflow list means the layout is incomplete. */
export function planSubtitleStack(
  cues: readonly Cue[], area: Size & { gap: number }, measure: (cue: Cue) => Size,
) {
  checkSize(area);
  if (!Number.isSafeInteger(area.gap) || area.gap < 0) throw new RangeError("Invalid subtitle gap.");
  const placements: Placement[] = [];
  const overflow: Overflow[] = [];
  // Bottom to top. Only successfully placed, still visible boxes occupy space.
  let active: Placement[] = [];
  let previousStart = 0;
  for (const cue of cues) {
    if (!Number.isSafeInteger(cue.start) || !Number.isSafeInteger(cue.end) ||
        cue.start < previousStart || cue.end < cue.start) {
      throw new RangeError("Expected chronological subtitle frame intervals.");
    }
    previousStart = cue.start;
    if (cue.start === cue.end) continue;
    const { width, height } = measure(cue);
    checkSize({ width, height });
    if (width > area.width || height > area.height) {
      overflow.push({ cue, reason: width > area.width ? "width" : "height" });
      continue;
    }

    // Fill the lowest available hole without moving a surviving cue.
    active = active.filter(box => box.cue.end > cue.start);
    let bottom = area.height;
    let slot = 0;
    for (const box of active) {
      if (bottom - height >= box.top + box.height + area.gap) break;
      bottom = box.top - area.gap;
      slot++;
    }
    if (bottom < height) {
      overflow.push({ cue, reason: "stack" });
      continue;
    }
    const box = { cue, width, height, left: Math.floor((area.width - width) / 2), top: bottom - height };
    active.splice(slot, 0, box);
    placements.push(box);
  }
  return { placements, overflow };
}

/** Apply removals before additions at the same frame. Includes the final clear. */
export function subtitleBoundaries(plan: ReturnType<typeof planSubtitleStack>) {
  const events = new Map<number, { frame: number; add: Placement[]; remove: Placement[]; overflow: number }>();
  function at(frame: number) {
    let event = events.get(frame);
    if (!event) {
      event = { frame, add: [], remove: [], overflow: 0 };
      events.set(frame, event);
    }
    return event;
  }
  for (const box of plan.placements) {
    at(box.cue.start).add.push(box);
    at(box.cue.end).remove.push(box);
  }
  for (const { cue } of plan.overflow) {
    at(cue.start).overflow++;
    at(cue.end).overflow--;
  }
  return [...events.values()].sort((a, b) => a.frame - b.frame);
}
