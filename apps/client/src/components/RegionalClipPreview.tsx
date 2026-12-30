import { useEffect, useRef, useState } from "react";
import { regionalDurationError, prepareRegionEffects, animatedTransform, clipCanvasRect, regionCanvasRect, cropWindow, fittedSize, regionalAnimationFromDesign,
  type CreatorDesign, type Project, type RegionalAnimation } from "@ve/schema";
import { clipDuration } from "@ve/timeline-core";
import type { PlayheadClock } from "../clock.js";
import { CREATOR_LAYOUTS } from "../creatorLayout.js";
import { timelineDuration, type ActiveClip } from "../playback.js";

import { prepareTrial, type MotionTrial } from "./motionTrial.js";

export type RegionalPreview = { clipId: string; design: CreatorDesign | MotionTrial };
export function RegionalClipPreview({ project, active, clock, design, source, onReady }: {
  project: Project;
  active: ActiveClip;
  clock: PlayheadClock;
  design: RegionalPreview["design"] | RegionalAnimation;
  source: () => HTMLImageElement | HTMLVideoElement | null;
  onReady: (ready: boolean) => void;
}) {
  const output = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const canvas = output.current;
    const media = source();
    if (!canvas || !media) return;
    const scale = Math.min(1, 960 / Math.max(project.settings.width, project.settings.height));
    canvas.width = Math.max(2, Math.round(project.settings.width * scale));
    canvas.height = Math.max(2, Math.round(project.settings.height * scale));
    const target = canvas.getContext("2d");
    const trial = "kind" in design ? prepareTrial(design, { frames: clipDuration(active.clip), fps: project.settings.fps }) : null;
    const snapshot = "kind" in design ? null : "version" in design ? design : regionalAnimationFromDesign(design, 100 / 6, 100 / 6);
    let failed = false;
    const fail = () => {
      if (failed) return;
      failed = true;
      onReady(false);
      setError("The regional animation could not draw this clip. The normal preview is shown instead; export may look different.");
    };
    if (!target) { fail(); return; }
    const problem = snapshot && regionalDurationError(snapshot, clipDuration(active.clip));
    if (problem) {
      onReady(false);
      setError(problem);
      return;
    }
    setError(null);
    const regions = CREATOR_LAYOUTS[snapshot?.layout ?? "whole"];
    const parts = regions.map((region, index) => {
      if (!snapshot) return null;
      const { effects, ...animations } = snapshot.regions[index]!;
      const { sample } = prepareRegionEffects({ animations, effects }, clipDuration(active.clip), region, canvas.width / canvas.height);
      const buffer = effects?.entrance.tint || effects?.exit.tint ? document.createElement("canvas") : null;
      return { sample, buffer };
    });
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
        target.clearRect(0, 0, canvas.width, canvas.height);
        regions.forEach((region, index) => {
          const src = regionCanvasRect(crop, region);
          const dest = regionCanvasRect(rect, region);
          const left = Math.round(dest.left * canvas.width), top = Math.round(dest.top * canvas.height);
          const regionWidth = Math.round((dest.left + dest.width) * canvas.width) - left;
          const regionHeight = Math.round((dest.top + dest.height) * canvas.height) - top;
          if (!regionWidth || !regionHeight) return;
          const part = parts[index];
          const buffer = part?.buffer;
          const pose = {
            x: (left + regionWidth / 2) / canvas.width, y: (top + regionHeight / 2) / canvas.height,
            scale: Math.max(1, dest.width, dest.height), opacity: transform.opacity,
          };
          const motion = trial?.(offset);
          const { transform: effect, tint } = part ? part.sample(offset, pose, dest) : {
            transform: { ...pose, scale: motion?.scale ?? 1, y: pose.y - (motion?.lift ?? 0) * dest.height }, tint: 0,
          };
          const sourceRect = [src.left * width, src.top * height, src.width * width, src.height * height] as const;
          if (buffer && tint) {
            if (buffer.width !== Math.min(regionWidth, canvas.width)) buffer.width = Math.min(regionWidth, canvas.width);
            if (buffer.height !== Math.min(regionHeight, canvas.height)) buffer.height = Math.min(regionHeight, canvas.height);
            const part = buffer.getContext("2d");
            if (!part) throw new Error("Cannot draw tinted region");
            part.globalCompositeOperation = "copy";
            part.drawImage(media, ...sourceRect, 0, 0, buffer.width, buffer.height);
            part.globalCompositeOperation = "source-atop";
            part.fillStyle = `rgba(255,0,0,${tint})`;
            part.fillRect(0, 0, buffer.width, buffer.height);
          }
          target.save();
          target.globalAlpha = effect.opacity;
          target.translate(effect.x * canvas.width, effect.y * canvas.height);
          target.scale(effect.scale, effect.scale);
          if (buffer && tint) target.drawImage(buffer, -regionWidth / 2, -regionHeight / 2, regionWidth, regionHeight);
          else target.drawImage(media, ...sourceRect, -regionWidth / 2, -regionHeight / 2, regionWidth, regionHeight);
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
    <canvas ref={output} className="regional-preview-canvas" aria-label={"version" in design ? "Regional animation preview" : "Temporary regional animation preview"} />
    {error && <p role="alert" className="error regional-preview-error">{error}</p>}
  </>;
}
