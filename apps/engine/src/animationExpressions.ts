import { animationEnvelopes, NORMAL_TRANSFORM, zoomExpression, zoomFocusExpression, zoomReach,
  type ClipAnimations, type ClipZoom, type Transform } from "@ve/schema";

/** FFmpeg uses segment-local frame counters; the catalog envelope and zoom stay clip-local. */
export function animationExpressions(animations: ClipAnimations | undefined, clipFrames: number, offset: number,
  frame: string, base: Transform = NORMAL_TRANSFORM, zoomRanges?: readonly ClipZoom[],
  focusGeometry?: { width: number; height: number }) {
  const result = {
    x: String(base.x), y: String(base.y),
    scale: zoomRanges?.length ? `(${base.scale}*${zoomExpression(zoomRanges, clipFrames, `(${frame})+${offset}`)})` : String(base.scale),
    opacity: String(base.opacity),
  };
  for (const envelope of animationEnvelopes(animations, clipFrames, { ...base, scale: base.scale * zoomReach(zoomRanges) })) {
    const p = `clip(((${frame})+${offset}-${envelope.start})/${envelope.end - envelope.start},0,1)`;
    const smooth = `((${p})*(${p})*(3-2*(${p})))`;
    const weight = envelope.entering ? `(1-${smooth})` : smooth;
    for (const key of ["x", "y", "scale", "opacity"] as const) {
      if (envelope[key] === 0) continue;
      result[key] = key === "x" || key === "y"
        ? `(${result[key]}+${envelope[key]}*${weight})`
        : `(${result[key]}*(1+${envelope[key]}*${weight}))`;
    }
  }
  if (zoomRanges?.length && focusGeometry) {
    const zoomFrame = `(${frame})+${offset}`;
    const focusX = zoomFocusExpression(zoomRanges, clipFrames, zoomFrame, "x");
    const focusY = zoomFocusExpression(zoomRanges, clipFrames, zoomFrame, "y");
    result.x = `(${result.x}+(0.5-(${focusX}))*${focusGeometry.width}*(${result.scale}))`;
    result.y = `(${result.y}+(0.5-(${focusY}))*${focusGeometry.height}*(${result.scale}))`;
  }
  return result;
}
