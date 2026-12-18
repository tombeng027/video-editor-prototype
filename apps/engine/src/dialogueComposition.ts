type Timing = { totalFrames: number; events: readonly { frame: number }[] };

// Bound graph parsing separately from the command line. The timing expression
// is ASCII and goes into the job's filter graph file, never a shell command.
const maxUpdates = 2000;
const maxTimingBytes = 32 * 1024;

function timestamps(frames: number[], from = 0, to = frames.length): string {
  if (to - from === 1) return String(frames[from]);
  const step = frames[from + 1]! - frames[from]!;
  for (let i = from + 2; i < to; i++) {
    if (frames[i]! - frames[i - 1]! === step) continue;
    const mid = Math.floor((from + to) / 2);
    return `if(lt(N,${mid}),${timestamps(frames, from, mid)},${timestamps(frames, mid, to)})`;
  }
  return `${frames[from]}+(N-${from})*${step}`;
}

/** The comparison harness also exercises both transports on dense fixtures. */
export function dialogueBoundaryTiming({ totalFrames, events }: Timing) {
  if (!Number.isSafeInteger(totalFrames) || totalFrames <= 0) throw new RangeError("Invalid Dialogue duration.");
  const updates = [0];
  let previous = -1;
  for (const { frame } of events) {
    if (!Number.isSafeInteger(frame) || frame <= previous || frame > totalFrames) {
      throw new RangeError("Invalid Dialogue boundary order.");
    }
    previous = frame;
    // Start with transparency for a leading gap. No clear after the last frame.
    if (frame > 0 && frame < totalFrames && updates.length <= maxUpdates) updates.push(frame);
  }
  if (updates.length > maxUpdates) return { reason: "update-limit" } as const;
  const expression = timestamps(updates);
  if (expression.length > maxTimingBytes) return { reason: "timing-limit" } as const;
  return { updates, expression } as const;
}

/** Decide once before starting FFmpeg. Both paths use the same reviewed
 * positions, interval boundaries and pixels. No retry on a different path. */
export function selectDialogueComposition(plan: Timing) {
  const timing = dialogueBoundaryTiming(plan);
  if ("reason" in timing) return { mode: "per-frame", reason: timing.reason } as const;
  // The strip size is constant, so writes saved equal raw bytes saved as a percentage.
  if (plan.totalFrames - timing.updates.length < Math.ceil(plan.totalFrames / 4)) {
    return { mode: "per-frame", reason: "dense" } as const;
  }
  return { mode: "boundary", ...timing } as const;
}
