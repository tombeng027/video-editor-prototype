import { framesToSeconds, type RenderPlan } from "@ve/timeline-core";
import { strengthExpression } from "./effectExpressions.js";
import { COMPLEMENTARY_SHAKE_FRACTION, COMPLEMENTARY_TINT_AMOUNT, CREATOR_LAYOUTS, clipCanvasRect, cropWindow, regionCanvasRect, resolveExportSettings, type ResolvedExportSettings } from "@ve/schema";
import { animationExpressions, regionalPlacement } from "./animationExpressions.js";

export type ExportAsset = { path: string; hasAudio: boolean; kind?: "video" | "image"; durationFrames?: number };

export class ExportPlanError extends Error {
  constructor(
    readonly code: "TOO_MANY_CUTS" | "MISSING_ASSET",
    message: string,
  ) {
    super(message);
  }
}

// Windows limits a command line to about 32k characters; stay well below it.
const MAX_ARG_CHARS = 28_000;
const AUDIO_RATE = 48_000;

const sec = (frames: number, plan: RenderPlan) => framesToSeconds(frames, plan.fps).toFixed(6);
const even = (n: number) => Math.max(2, n - (n % 2));

function tempo(speed: number): string {
  if (speed === 1) return "";
  if (speed < 0.5) return `atempo=0.5,atempo=${speed / 0.5},`;
  if (speed > 2) return `atempo=2,atempo=${speed / 2},`;
  return `atempo=${speed},`;
}

const gain = (volume: number | undefined) => volume === undefined || volume === 1 ? "" : `volume=${volume},`;

/**
 * Builds an FFmpeg command that composites visual layers and mixes independent audio clips.
 * Gaps are black and silent. Every visual layer's own sound is mixed unless split away or its track is muted.
 */
export function buildExportCommand(plan: RenderPlan, assets: ReadonlyMap<string, ExportAsset>, outFile: string,
  settings: ResolvedExportSettings = resolveExportSettings(plan), captionFile?: string, graphFile?: string,
  dialogue?: { width: number; height: number; x: number; y: number; expression?: string }
): { args: string[]; filterGraph?: string } {
  const width = even(plan.width);
  const height = even(plan.height);
  const rate = `${plan.fps.num}/${plan.fps.den}`;
  // Scale's n starts at 1 on FFmpeg 9.0.2. After fps and PTS reset, t is
  // segment-local. Recover the project frame before adding the clip offset.
  const scaleFrame = `round(t*${rate})`;
  const inputs: string[] = [];
  const chains: string[] = [];
  const labels: string[] = [];
  let inputIndex = 0;

  plan.segments.forEach((segment, i) => {
    const length = sec(segment.durationFrames, plan);
    let audio: string;
    if (segment.kind === "gap") {
      chains.push(`color=c=black:s=${width}x${height}:r=${rate},format=yuv420p,trim=end_frame=${segment.durationFrames},setpts=PTS-STARTPTS[v${i}]`);
      audio = `anullsrc=r=${AUDIO_RATE}:cl=stereo,atrim=end=${length},asetpts=PTS-STARTPTS`;
    } else {
      chains.push(`color=c=black:s=${width}x${height}:r=${rate},format=rgba,trim=end_frame=${segment.durationFrames},setpts=PTS-STARTPTS[base${i}]`);
      let background = `base${i}`;
      const inputIndexes: number[] = [];
      segment.layers.forEach((layer, layerIndex) => {
        const asset = assets.get(layer.assetId);
        if (!asset) throw new ExportPlanError("MISSING_ASSET", "A clip refers to an asset that is not in the project.");
        const index = inputIndex++;
        inputIndexes.push(index);
        if (asset.kind === "image") {
          inputs.push("-i", asset.path);
        } else {
          const sourceLength = Math.min(segment.durationFrames * (layer.speed ?? 1),
            layer.sourceOutFrame === undefined ? Infinity : layer.sourceOutFrame - layer.sourceInFrame);
          inputs.push("-ss", sec(layer.sourceInFrame, plan), "-t", sec(sourceLength, plan), "-i", asset.path);
        }
        const foreground = `layer${i}_${layerIndex}`;
        const crop = layer.crop;
        let visualInput = `${index}:v:0`;
        if (asset.kind === "image") {
          // Repeat the first frame in the filter graph; GIF does not support image2 input options.
          const still = `still${i}_${layerIndex}`;
          chains.push(`[${visualInput}]trim=end_frame=1,loop=loop=${Math.max(1, segment.durationFrames - 1)}:size=1:start=0,` +
            `settb=expr=${plan.fps.den}/${plan.fps.num},setpts=N[${still}]`);
          visualInput = still;
        }
        if (crop && !layer.regionalAnimation) {
          const prefix = `crop${i}_${layerIndex}`;
          // Restore the original transparent footprint so fit, position and motion never depend on crop.
          chains.push(`[${visualInput}]format=rgba,split[${prefix}Source][${prefix}Window]`);
          chains.push(`[${prefix}Source]colorchannelmixer=aa=0[${prefix}Canvas]`);
          chains.push(`[${prefix}Window]crop=w='max(1,floor(iw*${1 - crop.left - crop.right}))':h='max(1,floor(ih*${1 - crop.top - crop.bottom}))':x='floor(iw*${crop.left})':y='floor(ih*${crop.top})':exact=1[${prefix}Region]`);
          chains.push(`[${prefix}Canvas][${prefix}Region]overlay=x='floor(main_w*${crop.left})':y='floor(main_h*${crop.top})':format=auto[${prefix}Result]`);
          visualInput = `${prefix}Result`;
        }
        const transform = layer.transform;
        const animated = layer.clipDurationFrames !== undefined
          ? {
            size: animationExpressions(layer.animations, layer.clipDurationFrames, layer.clipOffsetFrames, scaleFrame, transform, layer.zoomRanges, layer.focusGeometry),
            alpha: animationExpressions(layer.animations, layer.clipDurationFrames, layer.clipOffsetFrames, "N", transform, layer.zoomRanges, layer.focusGeometry),
            position: animationExpressions(layer.animations, layer.clipDurationFrames, layer.clipOffsetFrames, "n-1", transform, layer.zoomRanges, layer.focusGeometry),
          } : undefined;
        const opacityFilter = animated && animated.alpha.opacity !== String(transform?.opacity ?? 1)
          ? `format=gbrap,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*${animated.alpha.opacity}',`
          : `colorchannelmixer=aa=${transform?.opacity ?? 1},`;
        const visualTransform = animated
          ? opacityFilter +
            `scale=w='max(2,round(${width}*${animated.size.scale}))':h='max(2,round(${height}*${animated.size.scale}))':eval=frame,format=rgba,`
          : transform
          ? `scale=${Math.max(2, Math.round(width * transform.scale))}:${Math.max(2, Math.round(height * transform.scale))},colorchannelmixer=aa=${transform.opacity},`
          : "";
        // Keep regional sources intact until their partitions are sampled. A project-sized
        // intermediate would clip offscreen content and split transparent padding.
        const inputFit = layer.regionalAnimation && layer.regionalSource ? "format=rgba,"
          : `scale=${width}:${height}:force_original_aspect_ratio=decrease,format=rgba,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black@0,`;
        const transformFilter = layer.regionalAnimation ? opacityFilter : visualTransform;
        chains.push(
          `[${visualInput}]${layer.speed ? `setpts=(PTS-STARTPTS)/${layer.speed},` : ""}${inputFit}setsar=1,fps=${rate},` +
          (animated
            ? `tpad=stop_mode=clone:stop_duration=1,trim=end_frame=${segment.durationFrames},setpts=PTS-STARTPTS,${transformFilter}`
            : `${transformFilter}tpad=stop_mode=clone:stop_duration=1,trim=end_frame=${segment.durationFrames},setpts=PTS-STARTPTS,`) +
          `null[${foreground}]`,
        );
        const composite = `comp${i}_${layerIndex}`;
        const position = animated ? `x='${width}*${animated.position.x}-overlay_w/2':y='${height}*${animated.position.y}-overlay_h/2':eval=frame:`
          : transform ? `x=${width * transform.x}-overlay_w/2:y=${height * transform.y}-overlay_h/2:` : "";
        if (layer.regionalAnimation && layer.clipDurationFrames !== undefined) {
          const prefix = `regional${i}_${layerIndex}`;
          const regions = CREATOR_LAYOUTS[layer.regionalAnimation.layout];
          const object = clipCanvasRect(undefined, { width, height }, layer.regionalSource, crop);
          const window = crop ? cropWindow(crop, layer.regionalSource) : { left: 0, top: 0, width: 1, height: 1 };
          if (regions.length > 1) {
            chains.push(`[${foreground}]split=${regions.length}${regions.map((_, n) => `[${prefix}Source${n}]`).join("")}`);
          }
          regions.forEach((region, regionIndex) => {
            const src = regionCanvasRect(window, region);
            const dest = regionCanvasRect(object, region);
            const dimensions = regionalPlacement(dest, width, height, animated!.size);
            const center = regionalPlacement(dest, width, height, animated!.position);
            const pose = { x: center.x.center, y: center.y.center,
              width: `${dest.width}*${animated!.position.scale}`, height: `${dest.height}*${animated!.position.scale}`,
              clearance: `max(1,${Math.max(dest.width, dest.height)}*${animated!.position.scale})` };
            const effects = layer.regionalAnimation!.regions[regionIndex];
            const size = animationExpressions(effects, layer.clipDurationFrames!, layer.clipOffsetFrames!, scaleFrame);
            const alpha = animationExpressions(effects, layer.clipDurationFrames!, layer.clipOffsetFrames!, "N");
            const pos = animationExpressions(effects, layer.clipDurationFrames!, layer.clipOffsetFrames!, "n-1", undefined, undefined, undefined, pose);
            // GEQ starts at zero, overlay starts at one. Both reset at segment boundaries.
            const tintWeight = effects?.effects ? strengthExpression(effects, layer.clipDurationFrames!,
              effects.effects, "tint", `(N+${layer.clipOffsetFrames})`) : "0";
            const tint = `(${COMPLEMENTARY_TINT_AMOUNT}*${tintWeight})`;
            const shake = (axis: "x" | "y") => {
              if (!effects?.effects) return "";
              const weight = strengthExpression(effects, layer.clipDurationFrames!, effects.effects,
                "shake", `(n-1+${layer.clipOffsetFrames})`, axis);
              return weight === "0" ? "" : `+${width * COMPLEMENTARY_SHAKE_FRACTION}*${weight}`;
            };
            const colors = tintWeight === "0" ? "r='r(X,Y)':g='g(X,Y)':b='b(X,Y)'"
              : `r='r(X,Y)*(1-${tint})+255*${tint}':g='g(X,Y)*(1-${tint})':b='b(X,Y)*(1-${tint})'`;
            const source = regions.length > 1 ? `${prefix}Source${regionIndex}` : foreground;
            const part = `${prefix}Part${regionIndex}`;
            const result = `${prefix}Result${regionIndex}`;
            const sourceSpan = (dim: string, start: number, extent: number) =>
              `max(1,round(${dim}*${start + extent})-round(${dim}*${start}))`;
            chains.push(`[${source}]crop=w='${sourceSpan("iw", src.left, src.width)}':h='${sourceSpan("ih", src.top, src.height)}':` +
              `x='round(iw*${src.left})':y='round(ih*${src.top})':exact=1,` +
              (alpha.opacity !== "1" || tintWeight !== "0" ? `format=gbrap,geq=${colors}:a='alpha(X,Y)*${alpha.opacity}',` : "") +
              `scale=w='max(1,round(${dimensions.x.length}*${size.scale}))':h='max(1,round(${dimensions.y.length}*${size.scale}))':eval=frame,format=rgba[${part}]`);
            // FFmpeg scale requires at least one pixel. Hide a collapsed partition
            // instead of painting an extra pixel over the adjacent object.
            const x = `round(${width}*${pos.x}-overlay_w/2${shake("x")})`;
            const minZoom = Math.min(1, ...(layer.zoomRanges ?? []).flatMap(z => [z.startScale, z.endScale]));
            const minPixels = Math.min(dest.width * width, dest.height * height) * (transform?.scale ?? 1) * minZoom;
            const visibleX = minPixels >= 1 ? x : `if(gt(${center.x.length},0)*gt(${center.y.length},0),${x},NAN)`;
            chains.push(`[${background}][${part}]overlay=x='${visibleX}':y='round(${height}*${pos.y}-overlay_h/2${shake("y")})':eval=frame:eof_action=pass:shortest=1:format=auto[${result}]`);
            background = result;
          });
        } else {
          chains.push(`[${background}][${foreground}]overlay=${position}eof_action=pass:shortest=1:format=auto[${composite}]`);
          background = composite;
        }
      });
      chains.push(`[${background}]format=yuv420p[v${i}]`);
      const silence = `anullsrc=r=${AUDIO_RATE}:cl=stereo,atrim=end=${length},asetpts=PTS-STARTPTS`;
      const sounds = segment.layers.flatMap((layer, layerIndex) => {
        if (layer.audioMuted || !assets.get(layer.assetId)!.hasAudio) return [];
        const label = `layerAudio${i}_${layerIndex}`;
        chains.push(`[${inputIndexes[layerIndex]!}:a:0]asetpts=PTS-STARTPTS,${tempo(layer.speed ?? 1)}${gain(layer.volume)}aresample=${AUDIO_RATE},` +
          `aformat=sample_fmts=fltp:channel_layouts=stereo,apad,atrim=end=${length},asetpts=PTS-STARTPTS[${label}]`);
        return [`[${label}]`];
      });
      // Stacked clips are summed (not averaged) so a segment's volume does not drop just because layers overlap.
      audio = sounds.length === 0 ? silence
        : sounds.length === 1 ? `${sounds[0]}anull`
        : `${sounds.join("")}amix=inputs=${sounds.length}:duration=first:dropout_transition=0:normalize=0`;
    }
    chains.push(`${audio}[a${i}]`);
    labels.push(`[v${i}][a${i}]`);
  });

  chains.push(`${labels.join("")}concat=n=${plan.segments.length}:v=1:a=1[vout][aout]`);
  let audioOutput = "aout";
  if (plan.audioClips.length > 0) {
    const externalAudio: string[] = [];
    plan.audioClips.forEach((clip, i) => {
      const asset = assets.get(clip.assetId);
      if (!asset || !asset.hasAudio) {
        throw new ExportPlanError("MISSING_ASSET", "An audio clip refers to a missing asset or one without an audio stream.");
      }
      const index = inputIndex++;
      const length = sec(clip.durationFrames, plan);
      const delay = Math.round(framesToSeconds(clip.startFrame, plan.fps) * 1000);
      const sourceIn = asset.durationFrames
        ? clip.sourceInFrame % asset.durationFrames
        : clip.sourceInFrame;
      const sourceLength = Math.min(clip.durationFrames * (clip.speed ?? 1),
        clip.sourceOutFrame === undefined ? Infinity : clip.sourceOutFrame - clip.sourceInFrame);
      // Loop only clips that run past their file; looping one that ends at the file end replays trimmed-away audio.
      // Up to a frame of rounding short is padded with silence instead.
      const loops = Boolean(asset.durationFrames) && sourceIn + sourceLength > asset.durationFrames! + 1;
      inputs.push(...(loops ? ["-stream_loop", "-1"] : []), "-ss", sec(sourceIn, plan), "-t", sec(sourceLength, plan), "-i", asset.path);
      const label = `timelineAudio${i}`;
      // Sample-count timestamps keep atrim exact even across a loop's timestamp jump.
      chains.push(
        `[${index}:a:0]asetpts=N/SR/TB,${tempo(clip.speed ?? 1)}${gain(clip.volume)}aresample=${AUDIO_RATE},aformat=sample_fmts=fltp:channel_layouts=stereo,` +
        `apad,atrim=duration=${length},asetpts=PTS-STARTPTS,adelay=${delay}:all=1[${label}]`,
      );
      externalAudio.push(`[${label}]`);
    });
    audioOutput = "mixedAudio";
    // Summed like stacked layers; amix's default normalization would divide every input by the clip count.
    chains.push(`[aout]${externalAudio.join("")}amix=inputs=${externalAudio.length + 1}:duration=first:dropout_transition=0:normalize=0[${audioOutput}]`);
  }

  let videoOutput = "vout";
  if (plan.captionCues?.length || plan.textClips?.length) {
    if (!captionFile || !/^[A-Za-z0-9._-]+$/.test(captionFile)) {
      throw new ExportPlanError("MISSING_ASSET", "The caption rendering file is unavailable.");
    }
    // One centisecond per frame avoids ASS timing quantization, including short cues at high/NTSC rates.
    chains.push(`[vout]settb=expr=1/100,setpts=N,ass=filename=${captionFile},` +
      `settb=expr=${plan.fps.den}/${plan.fps.num},setpts=N[captionVideo]`);
    videoOutput = "captionVideo";
  }
  if (dialogue) {
    inputs.push("-f", "rawvideo", "-pixel_format", "rgba", "-video_size", `${dialogue.width}x${dialogue.height}`,
      "-framerate", rate, "-i", "pipe:0");
    const overlay = dialogue.expression ? "timedDialogue" : inputIndex + ":v";
    if (dialogue.expression) chains.push(`[${inputIndex}:v]setpts='${dialogue.expression}'[timedDialogue]`);
    chains.push(`[${videoOutput}]settb=expr=${plan.fps.den}/${plan.fps.num},setpts=N[baseDialogue]`,
      `[baseDialogue][${overlay}]overlay=${dialogue.x}:${dialogue.y}:format=yuv444:eof_action=repeat[dialogueVideo]`);
    videoOutput = "dialogueVideo";
  }
  if (settings.width !== width || settings.height !== height ||
    settings.fps.num * plan.fps.den !== plan.fps.num * settings.fps.den) {
    const outputFrames = Math.max(1, Math.round(framesToSeconds(plan.totalFrames, plan.fps) * settings.fps.num / settings.fps.den));
    chains.push(`[${videoOutput}]scale=${settings.width}:${settings.height},setsar=1,` +
      `tpad=stop_mode=clone:stop_duration=${settings.fps.den / settings.fps.num},` +
      `fps=${settings.fps.num}/${settings.fps.den},trim=end_frame=${outputFrames},setpts=PTS-STARTPTS[exportVideo]`);
    videoOutput = "exportVideo";
  }
  const graph = chains.join(";");
  const output = [
    "-map", `[${videoOutput}]`,
    "-map", `[${audioOutput}]`,
    "-c:v", "libx264",
    "-preset", "medium",
    "-crf", String(settings.crf),
    "-pix_fmt", "yuv420p",
    "-r", `${settings.fps.num}/${settings.fps.den}`,
    "-c:a", "aac",
    "-b:a", "192k",
    "-movflags", "+faststart",
    "-f", "mp4",
    "-progress", "pipe:1",
    "-nostats",
    outFile,
  ];
  const inline = ["-y", ...inputs, "-filter_complex", graph, ...output];
  if (inline.join(" ").length <= MAX_ARG_CHARS) return { args: inline };

  const args = ["-y", ...inputs, "-/filter_complex", graphFile ?? "", ...output];
  if (!graphFile || args.join(" ").length > MAX_ARG_CHARS) {
    throw new ExportPlanError(
      "TOO_MANY_CUTS",
      `This timeline has ${plan.segments.length} segments, which is more than the prototype exporter can handle in one pass.`,
    );
  }
  return { args, filterGraph: graph };
}

/** Inline-only callers have no lifecycle for a temporary graph file. */
export function buildExportArgs(plan: RenderPlan, assets: ReadonlyMap<string, ExportAsset>, outFile: string,
  settings?: ResolvedExportSettings, captionFile?: string): string[] {
  return buildExportCommand(plan, assets, outFile, settings, captionFile).args;
}
