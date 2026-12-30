import { complementaryShakeAxis, complementaryWindow, type ClipAnimations, type RegionEffects } from "@ve/schema";

export function strengthExpression(animation: ClipAnimations, frames: number, effects: RegionEffects, kind: "shake" | "tint", frame: string,
  axis?: "x" | "y") {
  const terms = (["entrance", "exit"] as const).flatMap((phase) => {
    if (axis && complementaryShakeAxis(animation, phase) !== axis) return [];
    const window = complementaryWindow(animation, frames, phase, effects[phase][kind]);
    if (!window) return [];
    const p = `((${frame}-${window.start})/${window.end - window.start})`;
    const smooth = `(${p}*${p}*(3-2*${p}))`;
    const oscillation = kind === "shake" && window.end - window.start !== 1 ? `*sin(${frame}*PI/2)` : "";
    return [`(if(between(${frame},${window.start},${window.end}),${window.entering ? `1-${smooth}` : smooth},0)${oscillation})`];
  });
  return terms.length ? `(${terms.join("+")})` : "0";
}
