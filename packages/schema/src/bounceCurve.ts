export function bounceCurve(heightPercent: number, bounciness: number) {
  const travel = heightPercent / 100;
  // Interpolate between a dead stop, the original 30% / 10% rebounds,
  // and a springy 80% / 60% pair. The initial fall stays identical.
  const strength = bounciness / 50;
  const retained = (mid: number) => mid * Math.min(strength, 1) + 0.5 * Math.max(strength - 1, 0);
  const rebound = (start: number, fraction: number, referenceRise: number) => {
    const rise = Math.max(1, Math.round(referenceRise * Math.sqrt(fraction)));
    return { start, peak: start + rise, end: start + 2 * rise, height: travel * fraction };
  };
  const drop = { start: 0, end: 8, peak: 0, height: travel };
  const arcs = [drop];
  let last = drop;
  if (travel > 0 && bounciness > 0) {
    last = rebound(drop.end, retained(0.3), 8);
    arcs.push(last);
    // Stop below 6% of the original drop so the tail never becomes a jitter.
    // At the midpoint this retains exactly the two original rebounds.
    for (let fraction = retained(0.1); fraction >= 0.06; fraction *= 0.5) {
      last = rebound(last.end, fraction, 7);
      arcs.push(last);
    }
  }
  return { arcs, end: last.end, minimumFrames: 2 * arcs.length };
}

/** Keep an actual frame at every peak and contact, including at lower frame rates. */
export function timedBounce(heightPercent: number, bounciness: number, frames: number) {
  const { arcs, end, minimumFrames } = bounceCurve(heightPercent, bounciness);
  if (frames < minimumFrames) return [];
  let previous = 0;
  const project = (time: number, remaining: number) => {
    previous = Math.max(previous + 1, Math.min(frames - 1 - remaining, Math.round(time * (frames - 1) / end)));
    return previous;
  };
  return arcs.map((arc, index) => {
    const start = previous;
    const remaining = 2 * (arcs.length - 1 - index);
    const peak = index === 0 ? 0 : project(arc.peak, remaining + 1);
    return { start, peak, end: project(arc.end, remaining), height: arc.height };
  });
}

export function bounceLift(arcs: ReturnType<typeof timedBounce>, frame: number) {
  const arc = arcs.find(part => frame >= part.start && frame < part.end);
  if (!arc) return 0;
  const span = frame < arc.peak ? arc.peak - arc.start : arc.end - arc.peak;
  return arc.height * (1 - ((frame - arc.peak) / span) ** 2);
}
