import { motionGeometry, type CaptionCue, type ClipAnimations, type ClipCrop, type ClipZoom, type Project, type Rational, type RegionalAnimation, type TextClip, type Transform } from "@ve/schema";
import { clipDuration, clipEnd } from "./reducer.js";

type RenderLayer = {
  assetId: string; sourceInFrame: number; clipId: string; speed?: number; sourceOutFrame?: number; transform?: Transform;
  crop?: ClipCrop;
  regionalSource?: { width: number; height: number };
  focusGeometry?: ReturnType<typeof motionGeometry>;
  /** The clip's own sound is silenced because its audio was split onto an audio track. */
  audioMuted?: true;
  /** Linear gain for the clip's own sound when below 100%. */
  volume?: number;
} & (
  // Present when the clip has time-varying motion (entrance/exit animations and/or zoom ranges).
  | { animations?: ClipAnimations; regionalAnimation?: RegionalAnimation; zoomRanges?: ClipZoom[]; clipDurationFrames: number; clipOffsetFrames: number }
  | { animations?: undefined; regionalAnimation?: undefined; zoomRanges?: undefined; clipDurationFrames?: undefined; clipOffsetFrames?: undefined }
);

export type RenderSegment =
  | {
      kind: "clip";
      assetId: string;
      startFrame: number;
      durationFrames: number;
      sourceInFrame: number;
      layers: RenderLayer[];
    }
  | { kind: "gap"; startFrame: number; durationFrames: number };

export type RenderPlan = {
  fps: Rational;
  width: number;
  height: number;
  totalFrames: number;
  segments: RenderSegment[];
  audioClips: { assetId: string; clipId: string; startFrame: number; durationFrames: number; sourceInFrame: number; speed?: number; sourceOutFrame?: number; volume?: number }[];
  captionCues?: CaptionCue[];
  textClips?: { clip: TextClip; layer: number }[];
};

export function timelineHasClips(project: Project): boolean {
  return project.tracks.some((t) => t.clips.length > 0 && (t.kind !== "audio" || !t.muted)) ||
    project.textTracks.some((track) => track.visible && track.clips.length > 0);
}

/** Preserve muted audio and hidden title tails independently of subtitle selection. */
export function baseVideoFrames(project: Project): number {
  let end = 0;
  for (const track of project.tracks) for (const clip of track.clips) end = Math.max(end, clipEnd(clip));
  for (const track of project.textTracks) {
    for (const clip of track.clips) end = Math.max(end, clip.timelineStart + clip.durationFrames);
  }
  return end;
}

/**
 * Splits the timeline where visual clip membership changes. Layers are ordered back to front,
 * matching the preview; uncovered stretches become gaps. Audio clips remain independent
 * timeline items for mixing over the rendered visual/audio bed.
 */
export function buildRenderPlan(project: Project, burnCaptions = false): RenderPlan {
  if ("dialogueTracks" in project) throw new Error("Advanced dialogue rendering is not supported.");
  return buildMediaPlan(project, 0, burnCaptions);
}

/** Reviewed Dialogue is composited separately above the title layer. */
export function buildMediaPlan(project: Project, dialogueEnd = 0, burnCaptions = false): RenderPlan {
  const captionCues = "captionCues" in project && burnCaptions ? project.captionCues : [];
  const tracks = project.tracks.filter((t) => t.kind !== "audio").sort((a, b) => a.order - b.order);
  const clips = tracks.flatMap((t) => t.clips.map((clip) => ({ clip, track: t })));
  const audioClips = project.tracks
    .filter((track) => track.kind === "audio" && !track.muted)
    .flatMap((track) => track.clips.map((clip) => ({
      assetId: clip.assetId,
      clipId: clip.id,
      startFrame: clip.timelineStart,
      durationFrames: clipEnd(clip) - clip.timelineStart,
      sourceInFrame: clip.sourceIn,
      ...(clip.speed !== 1 ? { speed: clip.speed, sourceOutFrame: clip.sourceOut } : {}),
      ...(clip.volume !== undefined && clip.volume !== 1 ? { volume: clip.volume } : {}),
    })));
  const base = {
    fps: project.settings.fps,
    width: project.settings.width,
    height: project.settings.height,
  };
  const textClips = [...project.textTracks].sort((a, b) => a.order - b.order).flatMap((track, layer) =>
    track.visible ? track.clips.map((clip) => ({ clip: { ...clip, style: { ...clip.style,
      ...(clip.style.outline ? { outline: { ...clip.style.outline } } : {}),
      ...(clip.style.shadow ? { shadow: { ...clip.style.shadow } } : {}),
      ...(clip.style.background ? { background: { ...clip.style.background } } : {}) }, transform: { ...clip.transform },
      ...(clip.runs ? { runs: clip.runs.map((run) => ({ ...run })) } : {}) }, layer: layer + 1 })) : []);
  const baseFrames = baseVideoFrames(project);
  if (clips.length === 0 && baseFrames === 0) return { ...base, totalFrames: 0, segments: [], audioClips };

  const totalFrames = Math.max(
    baseFrames,
    captionCues.reduce((end, cue) => Math.max(end, cue.end), dialogueEnd),
  );
  const cuts = [...new Set([0, totalFrames, ...clips.flatMap(({ clip }) => [clip.timelineStart, clipEnd(clip)])])].sort(
    (a, b) => a - b,
  );

  const segments: RenderSegment[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const start = cuts[i]!;
    const end = cuts[i + 1]!;
    const active = clips
      .filter(({ clip }) => clip.timelineStart <= start && clipEnd(clip) >= end)
      .sort((a, b) => a.track.order - b.track.order);
    const last = segments[segments.length - 1];
    if (active.length === 0) {
      if (last?.kind === "gap") last.durationFrames += end - start;
      else segments.push({ kind: "gap", startFrame: start, durationFrames: end - start });
    } else {
      const layers: RenderLayer[] = active.map(({ clip, track }) => {
        const asset = project.assets.find((item) => item.id === clip.assetId);
        const focusGeometry = asset ? motionGeometry(project.settings, asset, clip.crop) : undefined;
        const layer = {
          assetId: clip.assetId,
          sourceInFrame: clip.sourceIn + (start - clip.timelineStart) * clip.speed,
          clipId: clip.id,
          ...(clip.speed !== 1 ? { speed: clip.speed, sourceOutFrame: clip.sourceOut } : {}),
          ...(clip.transform ? { transform: clip.transform } : {}),
          ...(clip.crop ? { crop: clip.crop } : {}),
          ...(clip.audioLinked && !track.muted ? {} : { audioMuted: true as const }),
          ...(clip.volume !== undefined && clip.volume !== 1 ? { volume: clip.volume } : {}),
        };
        return clip.animations || clip.regionalAnimation || clip.zoomRanges
          ? { ...layer, ...(clip.animations ? { animations: clip.animations } : {}),
            ...(clip.regionalAnimation ? { regionalAnimation: clip.regionalAnimation,
              ...(asset?.width && asset.height ? { regionalSource: { width: asset.width, height: asset.height } } : {}) } : {}),
            ...(clip.zoomRanges ? { zoomRanges: clip.zoomRanges } : {}),
            ...(focusGeometry && (clip.zoomRanges || clip.animations) ? { focusGeometry } : {}),
            clipDurationFrames: clipDuration(clip), clipOffsetFrames: start - clip.timelineStart }
          : layer;
      });
      const top = active[active.length - 1]!.clip;
      segments.push({
        kind: "clip",
        assetId: top.assetId,
        startFrame: start,
        durationFrames: end - start,
        sourceInFrame: layers[layers.length - 1]!.sourceInFrame,
        layers,
      });
    }
  }
  return { ...base, totalFrames, segments, audioClips,
    ...(textClips.length ? { textClips } : {}),
    ...(captionCues.length ? { captionCues: captionCues.map((cue) => ({ ...cue })) } : {}) };
}

/** Ids of the assets a plan needs, in first-use order. */
export function planAssetIds(plan: RenderPlan): string[] {
  return [...new Set([
    ...plan.segments.flatMap((segment) => (segment.kind === "clip" ? segment.layers.map((layer) => layer.assetId) : [])),
    ...plan.audioClips.map((clip) => clip.assetId),
  ])];
}
