import { bounceSample, popSample, type Project } from "@ve/schema";
import { SAMPLE_FPS, SAMPLE_FRAMES } from "./useMotionSample.js";

export type MotionTrial = { kind: "trial"; name: "Bounce" | "Pop"; amount: number; bounciness: number };
export type TrialTarget = { frames: number; fps: Project["settings"]["fps"] };

// Read the sample at clip-local time. Never loop or compress it to fit.
export function prepareTrial(trial: MotionTrial, { frames, fps }: TrialTarget) {
  const elapsed = (offset: number) => Math.round(offset * SAMPLE_FPS * fps.den / fps.num);
  const last = frames - 1;
  if (trial.name === "Bounce") {
    const bounce = bounceSample(SAMPLE_FRAMES, trial.amount, { left: 0, top: 0, width: 1, height: 1 }, trial.bounciness);
    const end = bounce.arcs[bounce.arcs.length - 1]!.end;
    if (elapsed(last) < end) return null;
    return (offset: number) => ({
      lift: 0.5 - bounce.sample(Math.min(end, elapsed(offset))).transform.y, scale: 1,
    });
  }
  const pop = popSample(SAMPLE_FRAMES, trial.amount);
  const end = pop.points[2].frame;
  if (elapsed(Math.floor(last / 2)) < end) return null;
  return (offset: number) => ({
    lift: 0, scale: pop.sample(Math.min(end, elapsed(Math.min(offset, last - offset)))).transform.scale,
  });
}
