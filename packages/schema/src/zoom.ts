import { z } from "zod";

export const ZOOM_SCALE_MIN = 0.25;
export const ZOOM_SCALE_MAX = 4;
const scale = z.number().min(ZOOM_SCALE_MIN).max(ZOOM_SCALE_MAX);

export const ZoomEasingSchema = z.enum(["linear", "ease-in", "ease-out", "smoothstep"]);
export type ZoomEasing = z.infer<typeof ZoomEasingSchema>;

export const ZoomFocusSchema = z.strictObject({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});
export type ZoomFocus = z.infer<typeof ZoomFocusSchema>;

/** A clip-local zoom range. The focus is normalized to the uncropped source frame. */
export const ClipZoomSchema = z.strictObject({
  id: z.string().min(1),
  version: z.literal(1),
  startPercent: z.number().finite(),
  endPercent: z.number().finite(),
  startScale: scale,
  endScale: scale,
  easing: ZoomEasingSchema,
  focus: ZoomFocusSchema,
}).refine((zoom) => zoom.startPercent < zoom.endPercent, { message: "The zoom start point must come before its end point." });
export type ClipZoom = z.infer<typeof ClipZoomSchema>;

export const ClipZoomsSchema = z.array(ClipZoomSchema).superRefine((zooms, context) => {
  const ids = new Set<string>();
  for (let index = 0; index < zooms.length; index++) {
    const zoom = zooms[index]!;
    if (ids.has(zoom.id)) {
      context.addIssue({ code: "custom", path: [index, "id"], message: "Zoom range ids must be unique within a clip." });
    }
    ids.add(zoom.id);
    if (index === 0) continue;
    const previous = zooms[index - 1]!;
    if (zoom.startPercent < previous.endPercent) {
      context.addIssue({ code: "custom", path: [index, "startPercent"], message: "Zoom ranges cannot overlap and must be ordered." });
    }
    if (Math.abs(zoom.startScale - previous.endScale) > 1e-9) {
      context.addIssue({ code: "custom", path: [index, "startScale"], message: "A zoom range must start at the scale held by the previous range." });
    }
  }
});

export type ZoomState = { scale: number; focus: ZoomFocus };
const CENTER: ZoomFocus = { x: 0.5, y: 0.5 };

function easedProgress(easing: ZoomEasing, progress: number): number {
  switch (easing) {
    case "linear": return progress;
    case "ease-in": return progress * progress;
    case "ease-out": return 1 - (1 - progress) * (1 - progress);
    case "smoothstep": return progress * progress * (3 - 2 * progress);
  }
}

function easedExpression(easing: ZoomEasing, progress: string): string {
  switch (easing) {
    case "linear": return progress;
    case "ease-in": return `((${progress})*(${progress}))`;
    case "ease-out": return `(1-(1-(${progress}))*(1-(${progress})))`;
    case "smoothstep": return `((${progress})*(${progress})*(3-2*(${progress})))`;
  }
}

/** Scale and focus at a clip-local frame. Shared by Preview and FFmpeg export. */
export function zoomStateAt(zooms: readonly ClipZoom[] | undefined, clipFrames: number, frame: number): ZoomState {
  if (!zooms?.length) return { scale: 1, focus: CENTER };
  let scale = zooms[0]!.startScale;
  let focus = CENTER;
  for (const zoom of zooms) {
    const start = clipFrames * zoom.startPercent / 100;
    const end = clipFrames * zoom.endPercent / 100;
    if (frame < start) return { scale, focus };
    if (frame <= end) {
      const progress = easedProgress(zoom.easing, Math.min(1, Math.max(0, (frame - start) / (end - start))));
      return {
        scale: zoom.startScale + (zoom.endScale - zoom.startScale) * progress,
        focus: {
          x: focus.x + (zoom.focus.x - focus.x) * progress,
          y: focus.y + (zoom.focus.y - focus.y) * progress,
        },
      };
    }
    scale = zoom.endScale;
    focus = zoom.focus;
  }
  return { scale, focus };
}

/** Zoom multiplier at a clip-local frame. */
export function zoomFactor(zooms: readonly ClipZoom[] | undefined, clipFrames: number, frame: number): number {
  return zoomStateAt(zooms, clipFrames, frame).scale;
}

/** FFmpeg expression for the zoom scale; `frame` is the clip-local frame expression. */
export function zoomExpression(zooms: readonly ClipZoom[], clipFrames: number, frame: string): string {
  let expression = String(zooms[0]!.startScale);
  for (const zoom of zooms) {
    const start = clipFrames * zoom.startPercent / 100;
    const end = clipFrames * zoom.endPercent / 100;
    const progress = `clip(((${frame})-(${start}))/(${end - start}),0,1)`;
    const eased = easedExpression(zoom.easing, progress);
    const interpolated = `(${zoom.startScale}+${zoom.endScale - zoom.startScale}*(${eased}))`;
    expression = `if(gte(${frame},${start}),if(lte(${frame},${end}),${interpolated},${zoom.endScale}),${expression})`;
  }
  return expression;
}

/** FFmpeg expressions for a source-relative focus point. */
export function zoomFocusExpression(zooms: readonly ClipZoom[], clipFrames: number, frame: string, axis: "x" | "y"): string {
  let previous = CENTER[axis];
  let expression = String(previous);
  for (const zoom of zooms) {
    const start = clipFrames * zoom.startPercent / 100;
    const end = clipFrames * zoom.endPercent / 100;
    const progress = `clip(((${frame})-(${start}))/(${end - start}),0,1)`;
    const eased = easedExpression(zoom.easing, progress);
    const target = zoom.focus[axis];
    const interpolated = `(${previous}+${target - previous}*(${eased}))`;
    expression = `if(gte(${frame},${start}),if(lte(${frame},${end}),${interpolated},${target}),${expression})`;
    previous = target;
  }
  return expression;
}

/** The largest scale reached by any range, used to size slide-animation envelopes. */
export function zoomReach(zooms: readonly ClipZoom[] | undefined): number {
  return zooms?.length ? Math.max(1, ...zooms.flatMap((zoom) => [zoom.startScale, zoom.endScale])) : 1;
}

/** Rebase every range so split clips retain the same source-relative frame positions and motion. */
export function splitZooms(zooms: readonly ClipZoom[], clipFrames: number, offset: number): [ClipZoom[], ClipZoom[]] {
  const rebase = (startOffset: number, frames: number) => zooms.map((zoom) => ({
    ...zoom,
    startPercent: (clipFrames * zoom.startPercent / 100 - startOffset) / frames * 100,
    endPercent: (clipFrames * zoom.endPercent / 100 - startOffset) / frames * 100,
  }));
  return [rebase(0, offset), rebase(offset, clipFrames - offset)];
}
