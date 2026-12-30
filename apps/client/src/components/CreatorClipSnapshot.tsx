import { useEffect, useRef } from "react";
import { animatedTransform, clipCanvasRect, cropWindow, motionGeometry, type Asset, type Clip, type Project } from "@ve/schema";
import { clipDuration } from "@ve/timeline-core";
import type { EngineConfig } from "../engine.js";
import { clampToProxy, imageUrl, needsSeek, proxyUrl, sourceSeconds } from "../playback.js";

export type CreatorClipSelection = {
  config: EngineConfig;
  project: Project;
  clip: Clip;
  asset: Asset;
  frame: number;
  offline: boolean;
};

export function CreatorClipSnapshot({ selection, original, transparent, onReady, onError }: {
  selection: CreatorClipSelection;
  original: boolean;
  transparent: boolean;
  onReady: (canvas: HTMLCanvasElement) => void;
  onError: (message: string) => void;
}) {
  const completed = useRef(false);
  const { config, project, clip, asset, frame } = selection;
  const useProxy = asset.kind === "video" && Boolean(asset.proxyPath) && !original;
  const url = useProxy ? proxyUrl(config, asset.id) : imageUrl(config, asset.id);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!completed.current) {
        completed.current = true;
        onError("The clip frame took too long to load. Retry, choose the sample, or check the media.");
      }
    }, 12000);
    return () => window.clearTimeout(timer);
  }, [onError]);

  const fail = (message: string) => {
    if (completed.current) return;
    completed.current = true;
    onError(message);
  };
  const capture = (media: HTMLImageElement | HTMLVideoElement, width: number, height: number) => {
    if (completed.current) return;
    if (!width || !height) {
      fail("The clip frame has no readable dimensions. Retry or choose the sample.");
      return;
    }
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 960 / Math.max(project.settings.width, project.settings.height));
    canvas.width = Math.max(2, Math.round(project.settings.width * scale));
    canvas.height = Math.max(2, Math.round(project.settings.height * scale));
    const context = canvas.getContext("2d");
    if (!context) {
      fail("This browser could not create the clip preview. Choose the sample or check browser graphics support.");
      return;
    }
    const geometry = !clip.crop && (!asset.width || !asset.height) ? { width, height } : asset;
    const transform = animatedTransform(clip.animations, clipDuration(clip), frame - clip.timelineStart,
      clip.transform, clip.zoomRanges, motionGeometry(project.settings, asset, clip.crop));
    const rect = clipCanvasRect(transform, project.settings, geometry, clip.crop);
    const crop = clip.crop ? cropWindow(clip.crop, asset) : { left: 0, top: 0, width: 1, height: 1 };
    try {
      if (!transparent) {
        context.fillStyle = "#000";
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      context.globalAlpha = transform.opacity;
      context.drawImage(media, crop.left * width, crop.top * height, crop.width * width, crop.height * height,
        rect.left * canvas.width, rect.top * canvas.height, rect.width * canvas.width, rect.height * canvas.height);
    } catch {
      fail("The clip frame could not be drawn. Retry or choose the sample.");
      return;
    }
    completed.current = true;
    onReady(canvas);
  };

  const readyVideo = (video: HTMLVideoElement) => {
    const wanted = clampToProxy(sourceSeconds(clip, frame, project.settings.fps), video.duration, project.settings.fps);
    if (video.readyState >= 2 && !video.seeking && !needsSeek(video.currentTime, wanted, false, project.settings.fps)) {
      capture(video, video.videoWidth, video.videoHeight);
    }
  };

  return <div hidden>
    {asset.kind === "image" ? <img src={url} alt=""
      onLoad={(event) => capture(event.currentTarget, event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)}
      onError={() => fail("The selected image could not be loaded. Retry, choose the sample, or check the media.")} />
      : <video src={url} muted playsInline preload="auto"
        onLoadedMetadata={(event) => {
          const video = event.currentTarget;
          const wanted = clampToProxy(sourceSeconds(clip, frame, project.settings.fps), video.duration, project.settings.fps);
          if (needsSeek(video.currentTime, wanted, false, project.settings.fps)) {
            try { video.currentTime = wanted; }
            catch { fail("The selected video frame could not be reached. Retry or choose the sample."); }
          } else readyVideo(video);
        }}
        onLoadedData={(event) => readyVideo(event.currentTarget)}
        onSeeked={(event) => readyVideo(event.currentTarget)}
        onError={() => fail(`The ${useProxy ? "optimized preview" : "original video"} could not be loaded. Retry or choose another picture.`)} />}
  </div>;
}
