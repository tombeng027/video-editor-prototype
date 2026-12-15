import { useEffect, useRef, useState } from "react";
import { animatedTransform, clipCanvasRect, cropWindow, fittedSize, type ClipAnimations, type CreatorDesign, type Project } from "@ve/schema";
import { clipDuration } from "@ve/timeline-core";
import type { PlayheadClock } from "../clock.js";
import { CREATOR_LAYOUTS } from "../creatorLayout.js";
import { timelineDuration, type ActiveClip } from "../playback.js";

export type RegionalPreview = { clipId: string; design: CreatorDesign };
const percentAnimations = (region: ClipAnimations): ClipAnimations => ({
  ...(region.entrance && { entrance: { id: region.entrance.id, version: 1, durationPercent: 100 / 6 } }),
  ...(region.exit && { exit: { id: region.exit.id, version: 1, durationPercent: 100 / 6 } }),
});

export function RegionalClipPreview({ project, active, clock, design, source, onReady }: {
  project: Project;
  active: ActiveClip;
  clock: PlayheadClock;
  design: CreatorDesign;
  source: () => HTMLImageElement | HTMLVideoElement | null;
  onReady: (ready: boolean) => void;
}) {
  const output = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const canvas = output.current;
    const media = source();
    if (!canvas || !media) return;
    const intermediate = document.createElement("canvas");
    const scale = Math.min(1, 960 / Math.max(project.settings.width, project.settings.height));
    canvas.width = intermediate.width = Math.max(2, Math.round(project.settings.width * scale));
    canvas.height = intermediate.height = Math.max(2, Math.round(project.settings.height * scale));
    const target = canvas.getContext("2d");
    const frame = intermediate.getContext("2d");
    let failed = false;
    const fail = () => {
      if (failed) return;
      failed = true;
      onReady(false);
      setError("The regional experiment could not draw this clip. The normal preview is shown instead.");
    };
    if (!target || !frame) { fail(); return; }
    const paint = () => {
      if (failed) return;
      const currentFrame = Math.min(clock.frame, Math.max(0, timelineDuration(project) - 1));
      if (currentFrame < active.clip.timelineStart || currentFrame >= active.clip.timelineStart + clipDuration(active.clip)) return;
      const width = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
      const height = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
      if (!width || !height || (media instanceof HTMLVideoElement && (media.readyState < 2 || media.seeking))) return;
      try {
        const { clip, asset } = active;
        const offset = currentFrame - clip.timelineStart;
        const geometry = !clip.crop && (!asset.width || !asset.height) ? { width, height } : asset;
        const transform = animatedTransform(undefined, clipDuration(clip), offset, clip.transform, clip.zoomRanges, fittedSize(project.settings, asset));
        const rect = clipCanvasRect(transform, project.settings, geometry, clip.crop);
        const crop = clip.crop ? cropWindow(clip.crop, asset) : { left: 0, top: 0, width: 1, height: 1 };
        frame.clearRect(0, 0, canvas.width, canvas.height);
        frame.globalAlpha = transform.opacity;
        frame.drawImage(media, crop.left * width, crop.top * height, crop.width * width, crop.height * height,
          rect.left * canvas.width, rect.top * canvas.height, rect.width * canvas.width, rect.height * canvas.height);
        target.clearRect(0, 0, canvas.width, canvas.height);
        CREATOR_LAYOUTS[design.layout].forEach((region, index) => {
          const left = Math.round(region.x * canvas.width), top = Math.round(region.y * canvas.height);
          const regionWidth = Math.round((region.x + region.width) * canvas.width) - left;
          const regionHeight = Math.round((region.y + region.height) * canvas.height) - top;
          const base = { x: region.x + region.width / 2, y: region.y + region.height / 2, scale: 1, opacity: 1 };
          const effect = animatedTransform(percentAnimations(design.regions[index] ?? {}), clipDuration(clip), offset, base);
          target.save();
          target.globalAlpha = effect.opacity;
          target.translate(effect.x * canvas.width, effect.y * canvas.height);
          target.scale(effect.scale, effect.scale);
          target.drawImage(intermediate, left, top, regionWidth, regionHeight, -regionWidth / 2, -regionHeight / 2, regionWidth, regionHeight);
          target.restore();
        });
        onReady(true);
      } catch {
        fail();
      }
    };
    const unsubscribe = clock.onTick(paint);
    const unsubscribeState = clock.onState(paint);
    for (const event of ["load", "loadeddata", "seeked"]) media.addEventListener(event, paint);
    paint();
    return () => {
      unsubscribe();
      unsubscribeState();
      for (const event of ["load", "loadeddata", "seeked"]) media.removeEventListener(event, paint);
      onReady(false);
    };
  }, [active, clock, design, onReady, project, source]);
  return <>
    <canvas ref={output} className="regional-preview-canvas" aria-label="Temporary regional animation preview" />
    {error && <p role="alert" className="error regional-preview-error">{error}</p>}
  </>;
}
