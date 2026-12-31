import { easedExpression, animationEnvelopes, NORMAL_TRANSFORM, zoomExpression, zoomFocusExpression, edgeAnchor, type MotionGeometry,
  type CanvasRect, type ClipAnimations, type ClipZoom, type Transform } from "@ve/schema";

/** FFmpeg uses segment-local frame counters; the catalog envelope and zoom stay clip-local. */
export function animationExpressions(animations: ClipAnimations | undefined, clipFrames: number, offset: number,
  frame: string, base: Transform = NORMAL_TRANSFORM, zoomRanges?: readonly ClipZoom[],
  focusGeometry?: MotionGeometry, regionPose?: { x: string; y: string; clearance: string; width: string; height: string }) {
  const result = {
    x: regionPose?.x ?? String(base.x), y: regionPose?.y ?? String(base.y),
    scale: zoomRanges?.length ? `(${base.scale}*${zoomExpression(zoomRanges, clipFrames, `(${frame})+${offset}`)})` : String(base.scale),
    opacity: String(base.opacity),
  };
  if (zoomRanges?.length && focusGeometry) {
    const zoomFrame = `(${frame})+${offset}`;
    const focusX = zoomFocusExpression(zoomRanges, clipFrames, zoomFrame, "x");
    const focusY = zoomFocusExpression(zoomRanges, clipFrames, zoomFrame, "y");
    result.x = `(${result.x}+(0.5-(${focusX}))*${focusGeometry.width}*(${result.scale}))`;
    result.y = `(${result.y}+(0.5-(${focusY}))*${focusGeometry.height}*(${result.scale}))`;
  }
  const origin = { x: result.x, y: result.y };
  const factors: string[] = [];
  const hidden: string[] = [];
  for (const envelope of animationEnvelopes(animations, clipFrames, base)) {
    if (envelope.bounce) {
      const local = `((${frame})+${offset})`;
      const lift = envelope.bounce.reduceRight((tail, arc) => {
        const rise = arc.peak - arc.start, fall = arc.end - arc.peak;
        const span = rise && rise !== fall ? `if(lt(${local},${arc.peak}),${rise},${fall})` : String(fall);
        return `if(lt(${local},${arc.end}),${arc.height}*(1-pow((${local}-${arc.peak})/${span},2)),${tail})`;
      }, "0");
      result.y = `(${result.y}-(${lift})*(${regionPose?.height ?? focusGeometry?.objectHeight ?? focusGeometry?.height ?? 1})*(${result.scale}))`;
      continue;
    }
    if (envelope.pop) {
      const { peak, low, high } = envelope.pop;
      const end = envelope.end - envelope.start;
      const local = envelope.entering ? "((" + frame + ")+" + offset + "-" + envelope.start + ")"
        : "(" + envelope.end + "-(" + frame + ")-" + offset + ")";
      const ease = (t: string) => envelope.entering ? easedExpression(envelope.easing, t)
        : `(1-${easedExpression(envelope.easing, "1-(" + t + ")")})`;
      const rise = ease(`${local}/${peak}`);
      const settle = ease(`(${local}-${peak})/${end - peak}`);
      factors.push(`if(gt(${local},${end}),1,if(lte(${local},${peak}),${low}+${high - low}*${rise},${high}-${high - 1}*${settle}))`);
      continue;
    }
    const p = `clip(((${frame})+${offset}-${envelope.start})/${envelope.end - envelope.start},0,1)`;
    const smooth = easedExpression(envelope.easing, p);
    const amount = envelope.entering ? `(1-${smooth})` : smooth;
    const weight = envelope.travel === 1 ? amount : `(${amount}*${envelope.travel})`;
    for (const key of ["x", "y", "scale", "opacity"] as const) {
      const travel = key === "x" || key === "y" ? envelope.motion[key] : undefined;
      if (travel && "edge" in travel && (key === "x" || key === "y")) {
        const goal = travel.edge;
        const extent = envelope.directional ? (key === "x" ? regionPose?.width : regionPose?.height) : regionPose?.clearance;
        const clearance = extent ? `${goal - 0.5}*(${extent})`
          : `${edgeAnchor(key, goal, focusGeometry)}*(${result.scale})`;
        result[key] = `(${result[key]}+(${goal}+${clearance}-(${origin[key]}))*${weight})`;
        continue;
      }
      if (key === "scale" && envelope.scale) {
        if (envelope.scale === -1) hidden.push(envelope.entering
          ? `lte((${frame})+${offset},${envelope.start})`
          : `gte((${frame})+${offset},${envelope.end})`);
        factors.push(`1+${envelope.scale}*${weight}`);
        continue;
      }
      if (envelope[key] === 0) continue;
      result[key] = key === "x" || key === "y"
        ? `(${result[key]}+${envelope[key]}*${weight})`
        : `(${result[key]}*(1+${envelope[key]}*${weight}))`;
    }
  }
  if (factors.length) {
    const factor = factors.map(value => "(" + value + ")").join("*");
    for (const axis of ["x", "y"] as const) {
      const pivot = axis === "x" ? focusGeometry?.pivotX : focusGeometry?.pivotY;
      if (pivot) result[axis] = `(${result[axis]}+${pivot}*(${result.scale})*(1-${factor}))`;
    }
    result.scale = `((${result.scale})*${factor})`;
  }
  // Scale filters require nonzero dimensions. Suppress the overlay at either collapsed endpoint.
  if (hidden.length) result.x = `if(${hidden.join("+")},NAN,${result.x})`;
  return result;
}

/** Apply the same shared-edge rounding as RegionalClipPreview, using the
 * correct frame counter for each filter (scale time vs overlay frame). */
export function regionalPlacement(dest: CanvasRect, width: number, height: number,
  pose: ReturnType<typeof animationExpressions>) {
  const axis = (start: number, extent: number, center: string, pixels: number) => {
    if (Number.isFinite(Number(center)) && Number.isFinite(Number(pose.scale))) {
      const at = (offset: number) => Math.round(pixels * (Number(center) + (offset - 0.5) * Number(pose.scale)));
      const a = at(start), b = at(start + extent);
      return { length: String(b - a), center: String((a + b) / (2 * pixels)) };
    }
    const edge = (offset: number) => `floor(0.5+${pixels}*(${center}+(${offset - 0.5})*${pose.scale}))`;
    const a = edge(start), b = edge(start + extent);
    return { length: `(${b}-${a})`, center: `((${a}+${b})/${2 * pixels})` };
  };
  return { x: axis(dest.left, dest.width, pose.x, width), y: axis(dest.top, dest.height, pose.y, height) };
}
