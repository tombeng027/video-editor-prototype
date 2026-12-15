import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { animatedTransform, cropWindow, fittedSize, type Project, type ProxyState, type Transform } from "@ve/schema";
import { clipDuration, clipEnd } from "@ve/timeline-core";
import type { PlayheadClock } from "../clock.js";
import type { EngineConfig } from "../engine.js";
import {
  activeAudioClipsAt, activeVisualClipsAt, audioSourceSeconds, audioUrl, clampToProxy, imageUrl,
  needsSeek, proxyUrl, sourceSeconds, timelineDuration, type ActiveClip,
} from "../playback.js";
import { useClockState, useClockTick } from "../useClock.js";
import { mediaProblem, playbackProblem, previewProblem, type PreviewProblem } from "../previewErrors.js";
import { RecoveryErrorNotice } from "./RecoveryErrorNotice.js";
import { CanvasEditLayer } from "./CanvasEditLayer.js";
import type { LayerAction } from "../timelineOps.js";
import { fitToCanvasTransform } from "../canvasEdit.js";
import type { CropControls } from "../cropEdit.js";
import { PreviewCaptions } from "./PreviewCaptions.js";
import { PreviewText, type TextCanvasControls } from "./PreviewText.js";
import { SegmentBlob, useSegmentPreview } from "../segmentPreview.js";
import { RegionalClipPreview, type RegionalPreview } from "./RegionalClipPreview.js";

type Props = {
  config: EngineConfig; project: Project; clock: PlayheadClock; folder?: string;
  experiments: PreviewExperimentSettings;
  regionalPreview?: RegionalPreview | null;
  diagnosticsTarget?: HTMLElement | null;
  textControls?: TextCanvasControls;
  proxyStates?: ReadonlyMap<string, ProxyState>;
  offline?: ReadonlySet<string>;
  onRefreshStatus?: () => void;
  refreshingStatus?: boolean;
  onPreviewJob?: (assetId: string, action: "prepare" | "cancel") => void;
  previewJobBusy?: boolean;
  /** Enables canvas editing (select, move, resize, layer order) when provided. */
  canvas?: {
    cropControls?: CropControls;
    focusEditRangeId?: string | null;
    onFocusPoint?: (clipId: string, rangeId: string, focus: { x: number; y: number }) => void;
    selectedClipId: string | null;
    disabledReason?: string;
    onSelect: (clipId: string) => void;
    onDraft: (clipId: string, transform: Transform | null) => void;
    onCommit: (clipId: string, transform: Transform) => void;
    onLayer: (clipId: string, action: LayerAction) => void;
  };
};
type Overlay = "none" | "empty" | "gap" | "audio" | "error";
export type PreviewExperimentSettings = { endFrame: boolean; conservativeEndFrame: boolean; segments: boolean; timings?: boolean; warmPlayback?: boolean };

const DiagnosticTarget = createContext<HTMLElement | null>(null);

function Diagnostic({ children }: { children: ReactNode }) {
  const target = useContext(DiagnosticTarget);
  return target ? createPortal(children, target) : null;
}

export function PreviewExperiments({ clock, folder, experiments, regionalActive = false, onEndFrameChange, onConservativeEndFrameChange, onSegmentsChange, onTimingsChange, onWarmPlaybackChange }: {
  clock: PlayheadClock;
  folder?: string;
  experiments: PreviewExperimentSettings;
  regionalActive?: boolean;
  onEndFrameChange: (enabled: boolean) => void;
  onConservativeEndFrameChange: (enabled: boolean) => void;
  onSegmentsChange: (enabled: boolean) => void;
  onTimingsChange: (enabled: boolean) => void;
  onWarmPlaybackChange: (enabled: boolean) => void;
}) {
  const { playing } = useClockState(clock);
  if (!import.meta.env.DEV) return null;
  return <div className="preview-experiments">
    <h2>Development experiments</h2>
    <p>Preview experiments reset on reload and are unavailable in release builds.</p>
    {regionalActive && <p>Other playback experiments are unavailable while the regional preview is active.</p>}
    <label>
      <input type="checkbox" checked={experiments.conservativeEndFrame} disabled={regionalActive || experiments.endFrame || (playing && experiments.warmPlayback)}
        onChange={(event) => {
          if (!event.target.checked) onWarmPlaybackChange(false);
          onConservativeEndFrameChange(event.target.checked);
        }} />
      Conservative final-frame candidate
    </label>
    <label>
      <input type="checkbox" checked={experiments.endFrame} disabled={regionalActive || experiments.conservativeEndFrame}
        onChange={(event) => onEndFrameChange(event.target.checked)} />
      Experimental final-frame preparation
    </label>
    {folder && <label>
      <input type="checkbox" checked={experiments.segments} disabled={regionalActive || playing}
        onChange={(event) => {
          if (!event.target.checked) onWarmPlaybackChange(false);
          onSegmentsChange(event.target.checked);
        }} />
      Experimental short-segment preview
    </label>}
    {folder && <label>
      <input type="checkbox" checked={experiments.warmPlayback ?? false} disabled={regionalActive || playing || !experiments.conservativeEndFrame || !experiments.segments}
        onChange={(event) => onWarmPlaybackChange(event.target.checked)} />
      Experimental playback-source preparation
    </label>}
    {folder && <p>Prepares one additional muted player while paused; this uses more resources and may still buffer.</p>}
    <p>The conservative candidate cannot be combined with experimental final-frame preparation.</p>
    <label>
      <input type="checkbox" checked={experiments.timings ?? false}
        onChange={(event) => onTimingsChange(event.target.checked)} />
      Preview timing trace
    </label>
    <p>Shows local per-player timings and recent playback boundary events in the developer console.
      Intervals can overlap and are not decode-only or end-to-end measurements. Nothing is saved or uploaded.</p>
  </div>;
}

const EXPERIMENTAL_PREVIEW_BUDGET = 6;
const EXPERIMENTAL_UPCOMING_LIMIT = 2;

const activeKey = (layers: ActiveClip[]) => layers.map(({ clip, asset, track }) =>
  `${track.id}:${clip.id}:${clip.timelineStart}:${clip.sourceIn}:${clip.sourceOut}:${clip.speed}:${track.muted}:${clip.audioLinked}:${clip.volume ?? 1}:${asset.id}:${asset.sourcePath}:${asset.contentHash}:${asset.proxyPath ?? asset.sourcePath}:${JSON.stringify([clip.transform, clip.crop, clip.animations, clip.regionalAnimation, clip.zoomRanges])}`).join("|");
const sourceBase = (asset: ActiveClip["asset"]) => `${asset.id}|${asset.contentHash}|${asset.sourcePath}|${asset.proxyPath ?? ""}`;
const playbackIdentity = (project: Project, { clip, asset }: ActiveClip) =>
  `${project.id}|${sourceBase(asset)}|${clip.id}|${clip.timelineStart}|${clip.sourceIn}|${clip.sourceOut}|${clip.speed}|${project.settings.fps.num}/${project.settings.fps.den}`;

type TimingPhase = "seek" | "readiness" | "start";
type TraceEvent = { id: number; text: string };
type RecordTrace = (text: string) => void;

function usePreviewTimings(enabled: boolean, clock: PlayheadClock, kind: "video" | "audio",
  clipStart: number, row: number, recordTrace: RecordTrace) {
  const tracing = useRef(false);
  const pending = useRef<Partial<Record<TimingPhase, { time: number; frame: number; playing: boolean; clipStart: number; row: number }>>>({});
  const identity = useRef({ clipStart, row });
  identity.current = { clipStart, row };
  const [values, setValues] = useState<Partial<Record<TimingPhase, string>>>({});
  useLayoutEffect(() => {
    tracing.current = import.meta.env.DEV && enabled;
    pending.current = {};
    setValues({});
  }, [enabled]);
  const begin = useCallback((phase: TimingPhase) => {
    if (!tracing.current || pending.current[phase] !== undefined) return;
    pending.current[phase] = { time: performance.now(), frame: clock.frame, playing: clock.playing, ...identity.current };
    setValues((previous) => ({ ...previous, [phase]: "pending" }));
  }, [clock]);
  const finish = useCallback((phase: TimingPhase, outcome = "complete") => {
    const started = pending.current[phase];
    if (started === undefined) return;
    delete pending.current[phase];
    if (tracing.current) {
      const elapsed = Math.round(performance.now() - started.time);
      setValues((previous) => ({ ...previous, [phase]: `${elapsed} ms (${outcome})` }));
      if (started.playing) recordTrace(`${kind} row ${started.row + 1} clip frame ${started.clipStart} ${phase}: frame ${started.frame} → ${clock.frame}, ${elapsed} ms (${outcome})`);
    }
  }, [clock, kind, recordTrace]);
  return { begin, finish, values };
}

function PreviewTimings({ kind, row, values }: { kind: "video" | "audio"; row: number; values: Partial<Record<TimingPhase, string>> }) {
  return <Diagnostic><output aria-label={`${kind} preview timings`}>
    {kind} {row + 1}:{" "}
    {(["seek", "readiness", "start"] as const).map((phase) =>
      <span key={phase}>{phase}: {values[phase] ?? "not sampled"}; </span>)}
  </output></Diagnostic>;
}

function useMediaBuffer(clock: PlayheadClock, onError: (problem: PreviewProblem) => void, kind: "video" | "audio",
  timingEnabled: boolean, clipStart: number, row: number, recordTrace: RecordTrace, inactive?: { current: boolean }) {
  const { begin, finish, values } = usePreviewTimings(timingEnabled, clock, kind, clipStart, row, recordTrace);
  const owner = useRef(Symbol("media readiness")).current;
  const starter = useRef(Symbol("media playback")).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waiting = useRef(false);
  const pending = useRef(false);
  const request = useRef(0);
  const failed = useRef(false);
  const [loading, setLoading] = useState(false);

  const clearTimer = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const cancelStart = useCallback(() => {
    if (!pending.current) return;
    pending.current = false;
    finish("start", "cancelled");
    request.current++;
    clearTimer();
    if (!waiting.current) setLoading(false);
    clock.startFinished(starter);
  }, [clearTimer, clock, finish, starter]);
  const reset = useCallback(() => {
    finish("seek", "cancelled");
    finish("readiness", "cancelled");
    clearTimer();
    cancelStart();
    waiting.current = false;
    failed.current = false;
    setLoading(false);
    clock.release(owner);
  }, [cancelStart, clearTimer, clock, finish, owner]);
  const timeout = useCallback((el: HTMLMediaElement) => {
    if (timer.current !== null) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      failed.current = true;
      finish("seek", "timeout");
      finish("readiness", "timeout");
      finish("start", "timeout");
      cancelStart();
      el.pause();
      setLoading(false);
      waiting.current = false;
      clock.release(owner);
      onError(previewProblem("PREVIEW_READY_TIMEOUT", `Preview ${kind} did not become ready to play within 5 seconds.`));
    }, 5000);
  }, [cancelStart, clock, finish, kind, onError, owner]);
  const wait = useCallback((el: HTMLMediaElement) => {
    if (failed.current) return;
    waiting.current = true;
    begin("readiness");
    setLoading(true);
    clock.hold(owner);
    cancelStart();
    timeout(el);
  }, [begin, cancelStart, clock, owner, timeout]);
  const ready = useCallback((el: HTMLMediaElement) => {
    if (failed.current || !waiting.current || el.readyState < 2 || el.seeking) return;
    waiting.current = false;
    finish("readiness");
    clearTimer();
    setLoading(false);
    clock.release(owner);
  }, [clearTimer, clock, finish, owner]);
  const start = useCallback((el: HTMLMediaElement) => {
    if (failed.current || waiting.current || pending.current || !clock.playing || clock.buffering || !el.paused) return;
    pending.current = true;
    begin("start");
    const current = ++request.current;
    setLoading(true);
    el.muted = true;
    clock.startPending(starter);
    if (!pending.current || current !== request.current || !clock.playing || clock.buffering) {
      cancelStart();
      return;
    }
    timeout(el);
    void el.play().then(() => {
      if (current !== request.current) {
        if ((!clock.playing || inactive?.current) && el.isConnected) el.pause();
        return;
      }
      pending.current = false;
      finish("start");
      clearTimer();
      setLoading(false);
      if (!clock.playing || clock.buffering) el.pause();
      clock.startFinished(starter);
    }).catch((error: unknown) => {
      if (current !== request.current) return;
      pending.current = false;
      finish("start", "failed");
      failed.current = true;
      clearTimer();
      setLoading(false);
      clock.startFinished(starter);
      onError(playbackProblem(error));
    });
  }, [begin, cancelStart, clearTimer, clock, finish, inactive, onError, starter, timeout]);
  useEffect(() => () => {
    finish("seek", "cancelled");
    finish("readiness", "cancelled");
    clearTimer();
    cancelStart();
    clock.release(owner);
  }, [cancelStart, clearTimer, clock, finish, owner]);

  return { loading, wait, ready, start, cancelStart, reset, beginTiming: begin, finishTiming: finish, timings: values };
}

function PreviewLayer({
  config, project, clock, active, visible, preloading, retained, endTarget, retryToken, onError, segment, segmentIdentity, timingEnabled, timingRow, recordTrace, preparePlaybackEnd, warmPlayback, regionalPreview,
}: {
  config: EngineConfig;
  project: Project;
  clock: PlayheadClock;
  active: ActiveClip;
  visible: boolean;
  preloading: boolean;
  retained: boolean;
  endTarget: ActiveClip | null;
  retryToken: number;
  onError: (problem: PreviewProblem) => void;
  segment?: SegmentBlob;
  segmentIdentity?: string;
  timingEnabled: boolean;
  timingRow: number;
  recordTrace: RecordTrace;
  preparePlaybackEnd: boolean;
  warmPlayback: boolean;
  regionalPreview?: RegionalPreview | null;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const primaryVideo = useRef<HTMLVideoElement>(null);
  const warmVideo = useRef<HTMLVideoElement>(null);
  const prepareWarmRef = useRef<() => void>(() => undefined);
  const warmState = useRef<{ identity: string; key: string; target: number | null; awaitingSeek: boolean; failed: boolean } | null>(null);
  const setPrimaryVideo = useCallback((element: HTMLVideoElement | null) => {
    const previous = primaryVideo.current;
    primaryVideo.current = element;
    if (!video.current || video.current === previous) video.current = element;
  }, []);
  const setWarmVideo = useCallback((element: HTMLVideoElement | null) => {
    const previous = warmVideo.current;
    if (previous && previous !== element) {
      if (video.current === previous) video.current = primaryVideo.current;
      previous.pause();
      previous.removeAttribute("src");
      previous.load();
    }
    warmVideo.current = element;
    if (!element) warmState.current = null;
    else prepareWarmRef.current();
  }, []);
  const endVideo = useRef<HTMLVideoElement | null>(null);
  const endState = useRef<{ identity: string; key: string; target: number | null; awaitingSeek: boolean; ready: boolean; failed: boolean } | null>(null);
  const usingEnd = useRef(false);
  const image = useRef<HTMLImageElement>(null);
  const [regionalReady, setRegionalReady] = useState(false);
  const regionalSource = useCallback(() => active.asset.kind === "image" ? image.current : video.current, [active.asset.kind]);
  const cropFrame = useRef<HTMLDivElement>(null);
  const loadedKey = useRef<string | null>(null);
  const continuity = useRef<{ key: string; sourceOffset: number; speed: number; holding: boolean } | null>(null);
  const playFailed = useRef(false);
  const preloadFailed = useRef(false);
  const preloadSeeked = useRef(false);
  const preloadIdentity = useRef("");
  const wasPreloading = useRef(false);
  const syncing = useRef(false);
  const selectedSource = useRef<{ base: string; key: string; url: string; offset: number; segment?: SegmentBlob } | null>(null);
  const retiredSegments = useRef<SegmentBlob[]>([]);
  const rejectedSegment = useRef<string | null>(null);
  const syncRef = useRef<() => void>(() => undefined);
  const [segmentFailure, setSegmentFailure] = useState(false);
  const [pausedSegmentSource, setPausedSegmentSource] = useState(false);
  const fallbackSegment = useCallback(() => {
    const old = selectedSource.current?.segment;
    if (!old) return false;
    rejectedSegment.current = old.key;
    console.warn("Experimental segment playback failed; using the existing preview source.");
    setSegmentFailure(true);
    selectedSource.current = null;
    retiredSegments.current.push(old);
    loadedKey.current = null;
    syncRef.current();
    return true;
  }, []);
  const selectSource = useCallback((asset: ActiveClip["asset"], sourceTime: number) => {
    const base = sourceBase(asset);
    const previous = selectedSource.current;
    const covers = (file: SegmentBlob) => !file.pausedOnly ||
      (!clock.playing && !preloading && sourceTime >= file.startSeconds &&
        sourceTime < file.startSeconds + file.durationSeconds);
    if (!previous || previous.base !== base || (previous.segment && previous.segment.identity !== segmentIdentity) ||
      (previous.segment && !covers(previous.segment)) || preloading || !clock.playing) {
      const candidate = segment && segment.identity === segmentIdentity && segment.key !== rejectedSegment.current &&
        asset.id === active.asset.id && covers(segment) ? segment : undefined;
      const key = candidate ? `${base}|segment:${candidate.key}` : base;
      if (!previous || previous.key !== key || previous.segment !== candidate) {
        candidate?.retain();
        if (previous?.segment) retiredSegments.current.push(previous.segment);
        selectedSource.current = { base, key, url: candidate?.url ?? (asset.proxyPath ? proxyUrl(config, asset.id) : imageUrl(config, asset.id)),
          offset: candidate?.startSeconds ?? 0, segment: candidate };
      }
    }
    return selectedSource.current!;
  }, [active.asset.id, clock, config, preloading, segment, segmentIdentity]);
  const inactive = useRef(preloading || retained);
  useLayoutEffect(() => { inactive.current = preloading || retained; }, [preloading, retained]);
  const reportMediaError = useCallback((problem: PreviewProblem) => {
    if (fallbackSegment()) return;
    playFailed.current = true;
    onError(problem);
  }, [fallbackSegment, onError]);
  const { loading, wait, ready, start, cancelStart, reset, beginTiming, finishTiming, timings } =
    useMediaBuffer(clock, reportMediaError, "video", timingEnabled && !preloading && !retained, active.clip.timelineStart, timingRow, recordTrace, inactive);

  const prepareEnd = useCallback(() => {
    const el = endVideo.current;
    if (!el || !endTarget) return;
    const { clip, asset } = endTarget;
    const selected = selectedSource.current;
    if (!selected || selected.base !== sourceBase(asset)) return;
    const source = preparePlaybackEnd && selected.segment?.pausedOnly
      ? { key: selected.base, url: asset.proxyPath ? proxyUrl(config, asset.id) : imageUrl(config, asset.id), offset: 0 }
      : selected;
    const key = source.key;
    const identity = `${key}|${clip.id}|${clip.timelineStart}|${clip.sourceIn}|${clip.sourceOut}|${clip.speed}|${project.settings.fps.num}/${project.settings.fps.den}`;
    if (endState.current?.identity !== identity) {
      const previousKey = endState.current?.key;
      endState.current = { identity, key, target: null, awaitingSeek: false, ready: false, failed: false };
      el.pause();
      if (previousKey !== key) el.src = source.url;
    }
    const state = endState.current;
    if (state.failed || el.readyState < 1) return;
    const wanted = clampToProxy(sourceSeconds(clip, clipEnd(clip) - 1, project.settings.fps) - source.offset, el.duration, project.settings.fps);
    if (state.target !== wanted) {
      state.target = wanted;
      state.ready = false;
      if (Math.abs(el.currentTime - wanted) > 0.000001) {
        state.awaitingSeek = true;
        el.currentTime = wanted;
        return;
      }
      state.awaitingSeek = false;
    }
    state.ready = !state.awaitingSeek && el.readyState >= 2 && !el.seeking && Math.abs(el.currentTime - wanted) <= 0.000001;
  }, [config, endTarget, preparePlaybackEnd, project.settings.fps]);

  const setEndVideo = useCallback((element: HTMLVideoElement | null) => {
    const previous = endVideo.current;
    if (previous && previous !== element) {
      previous.pause();
      previous.removeAttribute("src");
      previous.load();
    }
    endVideo.current = element;
    if (element) prepareEnd();
    else endState.current = null;
  }, [prepareEnd]);

  const prepareWarm = useCallback(() => {
    const el = warmVideo.current;
    const selected = selectedSource.current;
    if (!el || !warmPlayback || clock.playing || preloading || retained || !selected?.segment?.pausedOnly) return;
    const frame = Math.min(clock.frame, Math.max(0, timelineDuration(project) - 1));
    const current = activeVisualClipsAt(project, frame).find(({ track }) => track.id === active.track.id);
    if (!current || current.asset.kind !== "video" || sourceBase(current.asset) !== selected.base) return;
    const key = selected.base;
    const identity = playbackIdentity(project, current);
    if (warmState.current?.identity !== identity) {
      const previousKey = warmState.current?.key;
      warmState.current = { identity, key, target: null, awaitingSeek: false, failed: false };
      el.pause();
      el.muted = true;
      if (previousKey !== key) el.src = current.asset.proxyPath ? proxyUrl(config, current.asset.id) : imageUrl(config, current.asset.id);
    }
    const state = warmState.current;
    if (state.failed || el.readyState < 1) return;
    const target = clampToProxy(sourceSeconds(current.clip, clock.position, project.settings.fps), el.duration, project.settings.fps);
    if (state.target !== target) {
      state.target = target;
      state.awaitingSeek = Math.abs(el.currentTime - target) > 0.000001;
      if (state.awaitingSeek) el.currentTime = target;
    }
  }, [active.track.id, clock, config, preloading, project, retained, warmPlayback]);
  useLayoutEffect(() => { prepareWarmRef.current = prepareWarm; }, [prepareWarm]);

  const sync = useCallback(() => {
    if (syncing.current) return;
    syncing.current = true;
    try {
      if (retained) {
        video.current?.pause();
        if (video.current) video.current.muted = true;
        video.current?.classList.add("hidden");
        endVideo.current?.classList.add("hidden");
        reset();
        return;
      }
      if (preloading) {
        const el = video.current;
        if (!el) return;
        if (!wasPreloading.current) {
          reset();
          el.pause();
          el.muted = true;
          preloadSeeked.current = false;
          continuity.current = null;
        }
        wasPreloading.current = true;
        const source = selectSource(active.asset, sourceSeconds(active.clip, active.clip.timelineStart, project.settings.fps));
        const key = source.key;
        const identity = `${key}|${active.clip.id}|${active.clip.timelineStart}|${active.clip.sourceIn}|${active.clip.sourceOut}|${active.clip.speed}|${project.settings.fps.num}/${project.settings.fps.den}`;
        if (preloadIdentity.current !== identity) {
          preloadIdentity.current = identity;
          preloadFailed.current = false;
          preloadSeeked.current = false;
          continuity.current = null;
        }
        if (preloadFailed.current) return;
        if (loadedKey.current !== key) {
          loadedKey.current = key;
          preloadSeeked.current = false;
          el.muted = true;
          el.pause();
          el.src = source.url;
        }
        const wanted = clampToProxy(sourceSeconds(active.clip, active.clip.timelineStart, project.settings.fps) - source.offset, el.duration, project.settings.fps);
        if (el.readyState >= 1 && !preloadSeeked.current) {
          preloadSeeked.current = true;
          if (needsSeek(el.currentTime, wanted, false, project.settings.fps)) el.currentTime = wanted;
        }
        if (preloadSeeked.current && el.readyState >= 2 && !el.seeking && !needsSeek(el.currentTime, wanted, false, project.settings.fps)) {
          continuity.current = { key, sourceOffset: active.clip.sourceIn - active.clip.timelineStart * active.clip.speed,
            speed: active.clip.speed, holding: false };
        }
        return;
      }
      if (!clock.playing && video.current === warmVideo.current && primaryVideo.current) {
        warmVideo.current?.pause();
        if (warmVideo.current) { warmVideo.current.muted = true; warmVideo.current.classList.add("hidden"); }
        video.current = primaryVideo.current;
        loadedKey.current = null;
        continuity.current = null;
      }
      const frame = Math.min(clock.frame, Math.max(0, timelineDuration(project) - 1));
      const current = activeVisualClipsAt(project, frame).find(({ track }) => track.id === active.track.id);
      if (!current) {
        video.current?.pause();
        reset();
        return;
      }
      if (current.clip.id !== active.clip.id && !(clipEnd(active.clip) === current.clip.timelineStart &&
        active.clip.assetId === current.clip.assetId && active.clip.sourceOut === current.clip.sourceIn &&
        active.clip.speed === current.clip.speed)) {
        video.current?.pause();
        reset();
        return;
      }
      const mediaElement = current.asset.kind === "image" ? image.current : video.current;
      if (current.clip.crop && mediaElement) {
        mediaElement.style.transform = "";
        mediaElement.style.opacity = "";
        if (endVideo.current) {
          endVideo.current.style.transform = "";
          endVideo.current.style.opacity = "";
        }
      } else if (cropFrame.current) {
        cropFrame.current.style.transform = "";
        cropFrame.current.style.opacity = "";
      }
      const element = current.clip.crop ? cropFrame.current : mediaElement;
      if (element) {
        const focusGeometry = fittedSize(project.settings, current.asset);
        const transform = animatedTransform(current.clip.animations, clipDuration(current.clip),
          frame - current.clip.timelineStart, current.clip.transform, current.clip.zoomRanges, focusGeometry);
        element.style.transform = `translate(${(transform.x - 0.5) * 100}%, ${(transform.y - 0.5) * 100}%) scale(${transform.scale})`;
        element.style.opacity = String(transform.opacity);
        if (!current.clip.crop && endVideo.current) {
          endVideo.current.style.transform = element.style.transform;
          endVideo.current.style.opacity = element.style.opacity;
        }
      }

      if (current.asset.kind === "image") {
        reset();
        const el = image.current;
        if (!el) return;
        const key = `${current.asset.id}|${current.asset.contentHash}|${current.asset.sourcePath}`;
        if (loadedKey.current !== key) {
          loadedKey.current = key;
          el.src = imageUrl(config, current.asset.id);
        }
        return;
      }

      let el = video.current;
      if (!el) return;
      if (preloadFailed.current) {
        loadedKey.current = null;
        preloadFailed.current = false;
      }
      el.muted = !current.clip.audioLinked || current.track.muted || clock.starting;
      el.volume = current.clip.volume ?? 1;
      const sourceTime = sourceSeconds(current.clip, frame, project.settings.fps);
      const oldSegment = selectedSource.current?.segment;
      if (oldSegment?.pausedOnly && loadedKey.current === selectedSource.current?.key && el.readyState >= 1 &&
        sourceTime >= oldSegment.startSeconds && sourceTime < oldSegment.startSeconds + oldSegment.durationSeconds &&
        Number.isFinite(el.duration) && el.duration > 0 &&
        sourceTime - oldSegment.startSeconds > Math.max(0, el.duration - project.settings.fps.den / project.settings.fps.num)) {
        console.warn("Experimental segment is shorter than its requested range; using the existing preview source.");
        fallbackSegment();
      }
      const source = selectSource(current.asset, sourceTime);
      const key = source.key;
      const warm = warmVideo.current;
      const prepared = warmState.current;
      const warmTarget = warm && clampToProxy(sourceSeconds(current.clip, clock.position, project.settings.fps), warm.duration, project.settings.fps);
      if (clock.playing && oldSegment?.pausedOnly && warm && prepared && prepared.key === key &&
        prepared.identity === playbackIdentity(project, current) &&
        !prepared.failed && !prepared.awaitingSeek && prepared.target !== null && warmTarget !== null &&
        Math.abs(prepared.target - warmTarget) <= 0.000001 && Math.abs(warm.currentTime - warmTarget) <= 0.000001 &&
        warm.readyState >= 2 && !warm.seeking) {
        reset();
        el.pause();
        el.muted = true;
        el.classList.add("hidden");
        video.current = warm;
        el = warm;
        el.style.transform = primaryVideo.current?.style.transform ?? "";
        el.style.opacity = primaryVideo.current?.style.opacity ?? "";
        el.muted = !current.clip.audioLinked || current.track.muted || clock.starting;
        el.volume = current.clip.volume ?? 1;
        loadedKey.current = key;
        continuity.current = { key, sourceOffset: current.clip.sourceIn - current.clip.timelineStart * current.clip.speed,
          speed: current.clip.speed, holding: false };
        setPausedSegmentSource(false);
      }
      const changed = loadedKey.current !== key;
      if (changed) {
        reset();
        loadedKey.current = key;
        setPausedSegmentSource(Boolean(source.segment?.pausedOnly));
        playFailed.current = false;
        el.pause();
        if (oldSegment?.pausedOnly && clock.playing) wait(el);
        el.src = source.url;
      }
      if (playFailed.current) return;

      const fps = project.settings.fps;
      const sourceOffset = current.clip.sourceIn - current.clip.timelineStart * current.clip.speed;
      let discontinuous = continuity.current?.key !== key || continuity.current.sourceOffset !== sourceOffset ||
        continuity.current.speed !== current.clip.speed;
      const currentFrame = Math.min(frame, Math.max(0, clipEnd(current.clip) - 1));
      const next = current.track.clips.find((clip) => frame + 1 >= clip.timelineStart && frame + 1 < clipEnd(clip));
      const nextAsset = next && project.assets.find((asset) => asset.id === next.assetId);
      const contiguous = next && next.id !== current.clip.id && next.assetId === current.clip.assetId &&
        next.sourceIn === current.clip.sourceOut && next.speed === current.clip.speed;
      const holdBoundary = !next || !nextAsset || (next.id !== current.clip.id && !contiguous);
      const enteringHold = holdBoundary && !continuity.current?.holding;
      continuity.current = { key, sourceOffset, speed: current.clip.speed, holding: holdBoundary };
      const wanted = clampToProxy(sourceSeconds(current.clip, holdBoundary ? currentFrame : clock.position, fps) - source.offset, el.duration, fps);
      const preparedEnd = endVideo.current;
      const endReady = Boolean(clock.playing && holdBoundary && endTarget?.clip.id === current.clip.id &&
        endTarget.track.id === current.track.id && endState.current?.ready && !endState.current.failed &&
        endState.current.key === key && preparedEnd && preparedEnd.readyState >= 2 && !preparedEnd.seeking &&
        endState.current.target !== null && Math.abs(endState.current.target - wanted) <= 0.000001);
      el.classList.toggle("hidden", !visible || endReady);
      preparedEnd?.classList.toggle("hidden", !visible || !endReady);
      if (wasPreloading.current && needsSeek(el.currentTime, wanted, false, fps)) discontinuous = true;
      wasPreloading.current = false;
      el.playbackRate = clock.rate * current.clip.speed;
      el.preservesPitch = true;
      if (!clock.playing || clock.buffering || holdBoundary) {
        cancelStart();
        el.pause();
      }
      if (endReady) {
        if (!usingEnd.current) reset();
        usingEnd.current = true;
        return;
      }
      const leavingEnd = usingEnd.current;
      usingEnd.current = false;
      if (changed || discontinuous || enteringHold || leavingEnd || needsSeek(el.currentTime, wanted, clock.playing && !holdBoundary, fps)) {
        el.currentTime = wanted;
      }
      if (el.readyState < 2 || el.seeking) wait(el);
      else {
        ready(el);
        if (!holdBoundary) start(el);
      }
    } finally {
      try { prepareEnd(); prepareWarm(); }
      finally {
        for (const file of retiredSegments.current.splice(0)) file.release();
        syncing.current = false;
      }
    }
  }, [active, cancelStart, clock, endTarget, fallbackSegment, preloading, prepareEnd, prepareWarm, project, ready, reset, retained, selectSource, start, visible, wait]);
  useLayoutEffect(() => { syncRef.current = sync; }, [sync]);

  useEffect(() => {
    loadedKey.current = null;
    continuity.current = null;
    playFailed.current = false;
    reset();
  }, [reset, retryToken]);
  useEffect(() => sync(), [retryToken, sync]);
  useEffect(() => { prepareEnd(); sync(); }, [prepareEnd, sync]);
  useEffect(() => {
    const el = video.current;
    return () => {
      if (!el) return;
      el.pause();
      el.removeAttribute("src");
      el.load();
    };
  }, [active.asset.kind]);
  useEffect(() => () => {
    selectedSource.current?.segment?.release();
    selectedSource.current = null;
    for (const file of retiredSegments.current.splice(0)) file.release();
  }, []);
  useClockTick(clock, sync);
  useEffect(() => clock.onState(sync), [clock, sync]);

  const mediaError = useCallback(() => {
    const code = video.current?.error?.code;
    if (fallbackSegment()) return;
    if (preloading || retained) {
      preloadFailed.current = true;
      continuity.current = null;
      console.warn("Preview preloading failed; playback will retry when the clip is active.");
      return;
    }
    playFailed.current = true;
    video.current?.pause();
    onError(mediaProblem(code));
    reset();
  }, [fallbackSegment, onError, preloading, reset, retained]);

  const transform = active.clip.transform;
  const style = transform ? {
    transform: `translate(${(transform.x - 0.5) * 100}%, ${(transform.y - 0.5) * 100}%) scale(${transform.scale})`,
    opacity: transform.opacity,
  } : undefined;
  const crop = active.clip.crop;
  const window = crop ? cropWindow(crop, active.asset) : undefined;
  const fitted = crop ? fittedSize(project.settings, active.asset, crop) : undefined;
  const sourceFit = fittedSize(project.settings, active.asset);
  const mediaStyle = window ? {
    left: `${-window.left / window.width * 100}%`, top: `${-window.top / window.height * 100}%`,
    width: `${100 / window.width}%`, height: `${100 / window.height}%`,
  } : style;
  const media = active.asset.kind === "image" ? (
    <img
      ref={image}
      style={mediaStyle}
      className={visible ? "" : "hidden"}
      alt={`${active.asset.name} preview`}
      onError={() => onError(previewProblem("PREVIEW_IMAGE_FAILED", "The preview image load failed."))}
    />
  ) : (
    <>
    <video
      ref={setPrimaryVideo}
      style={mediaStyle}
      className={visible ? "" : "hidden"}
      playsInline
      preload="auto"
      onLoadedMetadata={(event) => { if (event.currentTarget === video.current) sync(); }}
      onLoadedData={(event) => { if (event.currentTarget === video.current) { ready(event.currentTarget); sync(); } }}
      onCanPlay={(event) => { if (event.currentTarget === video.current) { ready(event.currentTarget); sync(); } }}
      onSeeking={(event) => { if (event.currentTarget === video.current) beginTiming("seek"); }}
      onSeeked={(event) => { if (event.currentTarget === video.current) { finishTiming("seek"); ready(event.currentTarget); sync(); } }}
      onWaiting={(event) => { if (event.currentTarget === video.current && !preloading && !retained && clock.playing && !continuity.current?.holding) wait(event.currentTarget); }}
      onError={(event) => { if (event.currentTarget === video.current) mediaError(); }}
    />
    {warmPlayback && <video
      ref={setWarmVideo}
      style={mediaStyle}
      className="hidden"
      aria-label="Experimental prepared playback source"
      muted
      playsInline
      preload="auto"
      onLoadedMetadata={(event) => { if (event.currentTarget === video.current) sync(); else prepareWarm(); }}
      onLoadedData={(event) => { if (event.currentTarget === video.current) { ready(event.currentTarget); sync(); } else prepareWarm(); }}
      onCanPlay={(event) => { if (event.currentTarget === video.current) { ready(event.currentTarget); sync(); } else prepareWarm(); }}
      onSeeking={(event) => { if (event.currentTarget === video.current) beginTiming("seek"); }}
      onSeeked={(event) => {
        if (event.currentTarget === video.current) { finishTiming("seek"); ready(event.currentTarget); sync(); }
        else {
          const state = warmState.current;
          if (state && state.target !== null && !event.currentTarget.seeking &&
            Math.abs(event.currentTarget.currentTime - state.target) <= 0.000001) state.awaitingSeek = false;
          prepareWarm();
        }
      }}
      onWaiting={(event) => { if (event.currentTarget === video.current && clock.playing && !continuity.current?.holding) wait(event.currentTarget); }}
      onError={(event) => {
        if (event.currentTarget === video.current) mediaError();
        else {
          if (warmState.current) warmState.current.failed = true;
          console.warn("Experimental playback-source preparation failed; playback will use the normal source switch.");
        }
      }}
    />}
    {endTarget && <video
      key={`${endTarget.asset.id}|${endTarget.asset.contentHash}|${endTarget.asset.proxyPath ?? endTarget.asset.sourcePath}`}
      ref={setEndVideo}
      style={mediaStyle}
      className="hidden"
      aria-label={preloading ? "Experimental prepared upcoming final frame" :
        retained ? "Experimental retained final frame" : "Experimental prepared final frame"}
      muted
      playsInline
      preload="auto"
      onLoadedMetadata={() => { prepareEnd(); sync(); }}
      onLoadedData={() => { prepareEnd(); sync(); }}
      onCanPlay={() => { prepareEnd(); sync(); }}
      onSeeked={(event) => {
        const state = endState.current;
        if (state && state.target !== null && !event.currentTarget.seeking &&
          Math.abs(event.currentTarget.currentTime - state.target) <= 0.000001) state.awaitingSeek = false;
        prepareEnd();
        sync();
      }}
      onError={() => {
        if (endState.current) endState.current.failed = true;
        console.warn("Experimental final-frame preparation failed; playback will use the normal seek.");
        sync();
      }}
    />}
    {loading && <span role="status" className="preview-loading">Loading {selectedSource.current?.segment ? "preview" : active.asset.proxyPath ? "optimized preview" : "original"}...</span>}
    {pausedSegmentSource && !loading && !preloading && !retained &&
      <Diagnostic><span role="status">Paused segment source</span></Diagnostic>}
    {segmentFailure && !preloading && !retained && <Diagnostic><span role="status">Segment playback failed; using the fallback source.</span></Diagnostic>}
    </>
  );
  return (<>
    <div ref={cropFrame} className="preview-media-frame" style={{ ...(crop ? style : {}), visibility: regionalReady ? "hidden" : undefined }}>
      <div className={crop ? "preview-picture preview-crop-window" : "preview-picture"} style={fitted ? {
        left: `${((1 - sourceFit.width) / 2 + sourceFit.width * (window?.left ?? 0)) * 100}%`,
        top: `${((1 - sourceFit.height) / 2 + sourceFit.height * (window?.top ?? 0)) * 100}%`,
        width: `${fitted.width * 100}%`, height: `${fitted.height * 100}%`,
      } : undefined}>{media}</div>
    </div>
    {(regionalPreview?.design ?? active.clip.regionalAnimation) && visible && <RegionalClipPreview
      key={JSON.stringify([active.clip.id, regionalPreview?.design ?? active.clip.regionalAnimation])}
      project={project} active={active} clock={clock} design={(regionalPreview?.design ?? active.clip.regionalAnimation)!} source={regionalSource} onReady={setRegionalReady} />}
    {timingEnabled && !preloading && !retained && active.asset.kind === "video" && <PreviewTimings kind="video" row={timingRow} values={timings} />}
  </>);
}

function AudioPreviewLayer({
  config, project, clock, active, retryToken, onError, timingEnabled, timingRow, recordTrace,
}: {
  config: EngineConfig;
  project: Project;
  clock: PlayheadClock;
  active: ActiveClip;
  retryToken: number;
  onError: (problem: PreviewProblem) => void;
  timingEnabled: boolean;
  timingRow: number;
  recordTrace: RecordTrace;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const loadedKey = useRef<string | null>(null);
  const continuity = useRef<{ key: string; sourceOffset: number; speed: number } | null>(null);
  const playFailed = useRef(false);
  const syncing = useRef(false);
  const reportMediaError = useCallback((problem: PreviewProblem) => {
    playFailed.current = true;
    onError(problem);
  }, [onError]);
  const { loading, wait, ready, start, cancelStart, reset, beginTiming, finishTiming, timings } =
    useMediaBuffer(clock, reportMediaError, "audio", timingEnabled, active.clip.timelineStart, timingRow, recordTrace);

  const sync = useCallback(() => {
    if (syncing.current) return;
    syncing.current = true;
    try {
      const frame = Math.min(clock.frame, Math.max(0, timelineDuration(project) - 1));
      const current = activeAudioClipsAt(project, frame).find(({ track }) => track.id === active.track.id);
      const el = audio.current;
      if (!el || !current) {
        el?.pause();
        reset();
        return;
      }
      const key = `${current.asset.id}|${current.asset.contentHash}|${current.asset.sourcePath}`;
      if (loadedKey.current !== key) {
        reset();
        loadedKey.current = key;
        playFailed.current = false;
        el.pause();
        el.src = audioUrl(config, current.asset.id);
      }
      el.muted = current.track.muted || clock.starting;
      el.volume = current.clip.volume ?? 1;
      const sourceDuration = current.asset.durationFrames * (current.asset.fps?.den ?? 1) /
        (current.asset.fps?.num ?? 1000) * (project.settings.fps.num / project.settings.fps.den);
      el.loop = current.clip.sourceOut > sourceDuration;
      if (playFailed.current || current.track.muted) {
        el.pause();
        reset();
        return;
      }

      const wanted = audioSourceSeconds(current, clock.position, project.settings.fps);
      el.playbackRate = clock.rate * current.clip.speed;
      el.preservesPitch = true;
      if (!clock.playing || clock.buffering) {
        cancelStart();
        el.pause();
      }
      if (el.readyState >= 1) {
        const sourceOffset = current.clip.sourceIn - current.clip.timelineStart * current.clip.speed;
        const discontinuous = continuity.current?.key !== key || continuity.current.sourceOffset !== sourceOffset ||
          continuity.current.speed !== current.clip.speed;
        if (discontinuous || needsSeek(el.currentTime, wanted, clock.playing, project.settings.fps)) el.currentTime = wanted;
        continuity.current = { key, sourceOffset, speed: current.clip.speed };
      }
      if (el.readyState < 2 || el.seeking) wait(el);
      else start(el);
    } finally { syncing.current = false; }
  }, [active, cancelStart, clock, config, project, reset, start, wait]);

  useEffect(() => {
    loadedKey.current = null;
    continuity.current = null;
    playFailed.current = false;
    reset();
    audio.current?.pause();
    audio.current?.removeAttribute("src");
  }, [reset, retryToken]);
  useEffect(() => sync(), [retryToken, sync]);
  useEffect(() => () => {
    audio.current?.pause();
  }, []);
  useClockTick(clock, sync);
  useEffect(() => clock.onState(sync), [clock, sync]);

  const mediaError = useCallback(() => {
    playFailed.current = true;
    audio.current?.pause();
    onError(mediaProblem(audio.current?.error?.code));
    reset();
  }, [onError, reset]);

  return <><audio ref={audio} preload="auto" onLoadedMetadata={sync}
    onLoadedData={(event) => { ready(event.currentTarget); sync(); }}
    onCanPlay={(event) => { ready(event.currentTarget); sync(); }}
    onSeeking={() => beginTiming("seek")}
    onSeeked={(event) => { finishTiming("seek"); ready(event.currentTarget); sync(); }}
    onWaiting={(event) => { if (clock.playing && !active.track.muted) wait(event.currentTarget); }}
    onError={mediaError} aria-label={`Audio preview ${active.asset.name}`} />
    {loading && <span role="status" className="preview-loading">Loading audio...</span>}
    {timingEnabled && <PreviewTimings kind="audio" row={timingRow} values={timings} />}</>;
}

const sourceIdentity = (asset: Project["assets"][number]) => `${asset.id}|${asset.sourcePath}|${asset.contentHash}`;

export function Preview({ config, project: currentProject, folder, clock, experiments, regionalPreview, proxyStates, offline, onRefreshStatus, refreshingStatus = false,
  onPreviewJob, previewJobBusy = false, canvas, textControls, diagnosticsTarget }: Props) {
  const { playing } = useClockState(clock);
  const [snapping, setSnapping] = useState(true);
  const [viewZoom, setViewZoom] = useState(100);
  const viewport = useRef<HTMLDivElement>(null);
  const viewFrame = useRef<HTMLDivElement>(null);
  const zoomAnchor = useRef<{ x: number; y: number } | null>(null);
  const changeViewZoom = (value: number) => {
    const next = Math.min(400, Math.max(25, value));
    if (next === viewZoom) return;
    const view = viewport.current;
    const frame = viewFrame.current;
    if (view && frame) {
      const bounds = view.getBoundingClientRect();
      const picture = frame.getBoundingClientRect();
      if (picture.width > 0 && picture.height > 0) {
        zoomAnchor.current = {
          x: Math.max(0, Math.min(1, (bounds.left + view.clientWidth / 2 - picture.left) / picture.width)),
          y: Math.max(0, Math.min(1, (bounds.top + view.clientHeight / 2 - picture.top) / picture.height)),
        };
      }
    }
    setViewZoom(next);
  };
  useLayoutEffect(() => {
    const view = viewport.current;
    const frame = viewFrame.current;
    const anchor = zoomAnchor.current;
    zoomAnchor.current = null;
    if (!view || !frame || !anchor) return;
    const bounds = view.getBoundingClientRect();
    const picture = frame.getBoundingClientRect();
    view.scrollLeft += picture.left + anchor.x * picture.width - bounds.left - view.clientWidth / 2;
    view.scrollTop += picture.top + anchor.y * picture.height - bounds.top - view.clientHeight / 2;
  }, [viewZoom]);
  const regionalPresent = currentProject.tracks.some((track) => track.clips.some((clip) => clip.regionalAnimation));
  const experimentalEndFrame = experiments.endFrame && !regionalPresent;
  const conservativeEndFrame = experiments.conservativeEndFrame && !regionalPresent;
  const experimentalSegments = experiments.segments && !regionalPresent;
  const warmPlayback = import.meta.env.DEV && experiments.warmPlayback === true && conservativeEndFrame && experimentalSegments;
  const expandedPreparation = experimentalEndFrame || (experimentalSegments && !conservativeEndFrame);
  const timingEnabled = import.meta.env.DEV && experiments.timings === true;
  const [traceEvents, setTraceEvents] = useState<TraceEvent[]>([]);
  const traceId = useRef(0);
  const boundaryOwner = useRef(Symbol("preview boundary")).current;
  const boundaryTiming = useRef<{ time: number; frame: number } | null>(null);
  const timingEnabledRef = useRef(timingEnabled);
  const recordTrace = useCallback((text: string) => {
    const event = { id: ++traceId.current, text };
    setTraceEvents((previous) => [...previous.slice(-99), event]);
  }, []);
  const finishBoundaryTiming = useCallback((outcome: "complete" | "interrupted") => {
    const started = boundaryTiming.current;
    boundaryTiming.current = null;
    if (started) recordTrace(`boundary hold ${started.frame}: frame ${started.frame} → ${clock.frame}, ${Math.round(performance.now() - started.time)} ms (${outcome})`);
  }, [clock, recordTrace]);
  const holdBoundary = useCallback((frame: number) => {
    if (timingEnabledRef.current && !boundaryTiming.current) boundaryTiming.current = { time: performance.now(), frame };
    clock.hold(boundaryOwner);
  }, [boundaryOwner, clock]);
  useLayoutEffect(() => {
    timingEnabledRef.current = timingEnabled;
    if (!timingEnabled) boundaryTiming.current = null;
  }, [timingEnabled]);
  useEffect(() => {
    setTraceEvents([]);
    if (!timingEnabled) return;
    const pending: Partial<Record<"buffering" | "starting", { time: number; frame: number }>> = {};
    const observe = () => {
      if (!clock.playing) finishBoundaryTiming("interrupted");
      for (const phase of ["buffering", "starting"] as const) {
        const active = clock.playing && clock[phase];
        const started = pending[phase];
        if (active && !started) pending[phase] = { time: performance.now(), frame: clock.frame };
        else if (!active && started) {
          delete pending[phase];
          recordTrace(`clock ${phase}: frame ${started.frame} → ${clock.frame}, ${Math.round(performance.now() - started.time)} ms (${clock.playing ? "complete" : "interrupted"})`);
        }
      }
    };
    observe();
    return clock.onState(observe);
  }, [clock, finishBoundaryTiming, recordTrace, timingEnabled]);
  const [playbackSources, setPlaybackSources] = useState(() => new Map(
    currentProject.assets.map((asset) => [sourceIdentity(asset), asset.proxyPath])));
  useEffect(() => {
    if (!playing) setPlaybackSources(new Map(currentProject.assets.map((asset) => [sourceIdentity(asset), asset.proxyPath])));
  }, [currentProject.assets, playing]);
  const project = useMemo(() => !playing ? currentProject : ({
    ...currentProject,
    assets: currentProject.assets.map((asset) => ({
      ...asset, proxyPath: playbackSources.has(sourceIdentity(asset)) ? playbackSources.get(sourceIdentity(asset))! : asset.proxyPath,
    })),
  }), [currentProject, playbackSources, playing]);
  const segmentPreview = useSegmentPreview(experimentalSegments, config, project, folder, clock, offline);
  const [layers, setLayers] = useState<ActiveClip[]>([]);
  const [nextLayers, setNextLayers] = useState<ActiveClip[]>([]);
  const [nextEndLayers, setNextEndLayers] = useState<ActiveClip[]>([]);
  const [endLayer, setEndLayer] = useState<ActiveClip | null>(null);
  const [, setRetentionVersion] = useState(0);
  const retentionWindow = useRef<{ start: number; end: number } | null>(null);
  const [audioLayers, setAudioLayers] = useState<ActiveClip[]>([]);
  const layersKey = useRef("");
  const nextLayerKey = useRef("");
  const nextEndLayerKey = useRef("");
  const endLayerKey = useRef("");
  const audioLayersKey = useRef("");
  const mediaTracks = useRef(new Set<string>());
  const [overlay, setOverlay] = useState<Overlay>("empty");
  const [previewError, setPreviewError] = useState<PreviewProblem | null>(null);
  const [audioError, setAudioError] = useState<PreviewProblem | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const { groups, groupEnds, upcoming } = useMemo(() => {
    const groups = new Map<string, string>();
    const groupEnds = new Map<string, ActiveClip>();
    const upcoming: ActiveClip[] = [];
    for (const track of project.tracks) {
      if (track.kind === "audio") continue;
      const clips = [...track.clips].sort((a, b) => a.timelineStart - b.timelineStart);
      let previous: typeof clips[number] | undefined;
      for (const clip of clips) {
        const asset = project.assets.find((item) => item.id === clip.assetId);
        const contiguous = previous && clipEnd(previous) === clip.timelineStart &&
          previous.assetId === clip.assetId && previous.sourceOut === clip.sourceIn && previous.speed === clip.speed;
        const group = contiguous && previous ? groups.get(previous.id) : undefined;
        const groupId = group ?? `${project.id}:${track.id}:${clip.id}`;
        groups.set(clip.id, groupId);
        if (asset?.kind === "video" && !offline?.has(asset.id)) groupEnds.set(groupId, { clip, track, asset });
        if (asset?.kind === "video" && !offline?.has(asset.id) && !contiguous) upcoming.push({ clip, track, asset });
        previous = clip;
      }
    }
    upcoming.sort((a, b) => a.clip.timelineStart - b.clip.timelineStart);
    return { groups, groupEnds, upcoming };
  }, [offline, project]);
  const mediaBoundaries = useMemo(() => {
    const boundaries = new Set<number>();
    for (const track of project.tracks) {
      if (track.kind === "audio" && track.muted) continue;
      for (const clip of track.clips) {
        const asset = project.assets.find((item) => item.id === clip.assetId);
        if (!asset || offline?.has(asset.id) || (track.kind !== "audio" && asset.kind !== "video")) continue;
        const previous = track.clips.find((item) => clipEnd(item) === clip.timelineStart);
        if (previous && previous.assetId === clip.assetId && previous.sourceOut === clip.sourceIn &&
          previous.speed === clip.speed) continue;
        boundaries.add(clip.timelineStart);
      }
    }
    return [...boundaries].sort((a, b) => a - b);
  }, [offline, project]);

  const sync = useCallback(() => {
    const end = timelineDuration(project);
    const frame = Math.min(clock.frame, Math.max(0, end - 1));
    if (retentionWindow.current && (frame < retentionWindow.current.start || frame > retentionWindow.current.end)) {
      retentionWindow.current = null;
      setRetentionVersion((version) => version + 1);
    }
    const active = activeVisualClipsAt(project, frame);
    const activeAudio = activeAudioClipsAt(project, frame);
    const nextTracks = new Set([
      ...active.filter(({ asset }) => asset.kind === "video" && !offline?.has(asset.id))
        .map(({ clip }) => `video:${groups.get(clip.id)}`),
      ...activeAudio.filter(({ asset, track }) => !track.muted && !offline?.has(asset.id)).map(({ track }) => `audio:${track.id}`),
    ]);
    const entering = [...nextTracks].some((id) => !mediaTracks.current.has(id));
    mediaTracks.current = nextTracks;
    if (entering && clock.playing) holdBoundary(frame);
    const nextKey = activeKey(active);
    if (nextKey !== layersKey.current) {
      layersKey.current = nextKey;
      setLayers(active);
      setPreviewError(null);
    }
    const horizon = frame + 5 * project.settings.fps.num / project.settings.fps.den *
      (clock.playing ? (experimentalEndFrame ? Math.max(1, clock.rate) : clock.rate) : 1);
    const candidates: ActiveClip[] = [];
    if (clock.playing || conservativeEndFrame || experimentalEndFrame || experimentalSegments) {
      for (const candidate of upcoming) {
        if (candidate.clip.timelineStart <= frame) continue;
        if (candidate.clip.timelineStart > horizon) break;
        candidates.push(candidate);
        if (candidates.length === (expandedPreparation ? EXPERIMENTAL_UPCOMING_LIMIT : 1)) break;
      }
    }
    const candidateKey = activeKey(candidates);
    if (candidateKey !== nextLayerKey.current) {
      nextLayerKey.current = candidateKey;
      setNextLayers(candidates);
    }
    const candidateEnds = experimentalEndFrame ? candidates.flatMap(({ clip }) => {
      const target = groupEnds.get(groups.get(clip.id) ?? "");
      return target && clipEnd(target.clip) <= horizon ? [target] : [];
    }) : [];
    const candidateEndsKey = activeKey(candidateEnds);
    if (candidateEndsKey !== nextEndLayerKey.current) {
      nextEndLayerKey.current = candidateEndsKey;
      setNextEndLayers(candidateEnds);
    }
    const endCandidate = experimentalEndFrame || conservativeEndFrame ? active.flatMap(({ clip }) => {
      const target = groupEnds.get(groups.get(clip.id) ?? "");
      return target && clipEnd(target.clip) <= horizon ? [target] : [];
    }).sort((a, b) => clipEnd(a.clip) - clipEnd(b.clip) ||
      a.track.order - b.track.order || a.track.id.localeCompare(b.track.id) || a.clip.id.localeCompare(b.clip.id))[0] ?? null : null;
    const endKey = endCandidate ? `${activeKey([endCandidate])}:${endCandidate.asset.id}` : "";
    if (endKey !== endLayerKey.current) {
      endLayerKey.current = endKey;
      setEndLayer(endCandidate);
    }
    const nextAudioKey = activeKey(activeAudio);
    if (nextAudioKey !== audioLayersKey.current) {
      audioLayersKey.current = nextAudioKey;
      setAudioLayers(activeAudio);
      setAudioError(null);
    }
    const activeText = project.textTracks.some((track) => track.visible && track.clips.some((clip) =>
      frame >= clip.timelineStart && frame < clip.timelineStart + clip.durationFrames));
    if (active.length === 0 && !activeText) {
      setOverlay(activeAudio.length > 0 ? "audio" : end === 0 ? "empty" : "gap");
    } else {
      setOverlay("none");
    }
  }, [clock, conservativeEndFrame, experimentalEndFrame, experimentalSegments, expandedPreparation, groupEnds, groups, holdBoundary, offline, project, upcoming]);

  useClockTick(clock, sync);
  useEffect(() => clock.onState(sync), [clock, sync]);
  useEffect(() => {
    sync();
  }, [sync]);
  useEffect(() => clock.onAdvance((from, to) => {
    let low = 0, high = mediaBoundaries.length;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (mediaBoundaries[middle]! <= from) low = middle + 1;
      else high = middle;
    }
    const boundary = mediaBoundaries[low];
    if (boundary === undefined || boundary > to) return to;
    if (timingEnabledRef.current) recordTrace(`boundary guard: frame ${boundary}`);
    holdBoundary(boundary);
    return boundary;
  }), [clock, holdBoundary, mediaBoundaries, recordTrace]);
  useEffect(() => {
    finishBoundaryTiming(clock.playing ? "complete" : "interrupted");
    clock.release(boundaryOwner);
  }, [audioLayers, boundaryOwner, clock, finishBoundaryTiming, layers, offline]);
  useEffect(() => () => clock.release(boundaryOwner), [boundaryOwner, clock]);

  const reportError = useCallback((problem: PreviewProblem) => {
    clock.pause();
    setPreviewError(problem);
    setOverlay("error");
  }, [clock]);
  const reportAudioError = useCallback((problem: PreviewProblem) => {
    clock.pause();
    setAudioError(problem);
  }, [clock]);

  const retry = useCallback(() => {
    setPreviewError(null);
    setOverlay("none");
    setRetryToken((token) => token + 1);
  }, []);

  const offlineLayers = [...layers, ...audioLayers].filter(({ asset }) => offline?.has(asset.id));
  const mediaUnavailable = offlineLayers.length > 0;
  const visibleOverlay = previewError ? "error" : overlay;
  type VisualSlot = { active: ActiveClip; preloading: boolean; retained: boolean; group: string; key: string;
    endTarget: ActiveClip | null; fpsKey: string; projectId: string };
  const previousSlots = useRef<VisualSlot[]>([]);
  const slots: VisualSlot[] = [];
  const usedKeys = new Set<string>();
  const nextGroups = new Set(expandedPreparation ? nextLayers.map(({ clip }) => groups.get(clip.id)) : []);
  const fpsKey = `${project.settings.fps.num}/${project.settings.fps.den}`;
  const warmGroup = useRef<string | null>(null);
  if (!warmPlayback) warmGroup.current = null;
  else if (!playing) {
    const activeGroups = layers.map(({ clip }) => groups.get(clip.id));
    if (!activeGroups.includes(warmGroup.current ?? undefined)) {
      warmGroup.current = activeGroups.find((group) => group && segmentPreview.segments.get(group)?.pausedOnly) ?? null;
    }
    if (!warmGroup.current) warmGroup.current = activeGroups.find((group) => group && segmentPreview.segments.get(group)?.pausedOnly) ?? null;
  }
  const addSlot = (active: ActiveClip, preloading: boolean) => {
    const group = groups.get(active.clip.id) ?? `${active.track.id}:${active.clip.id}`;
    const available = (slot: VisualSlot) => !usedKeys.has(slot.key);
    const matching = previousSlots.current.find((slot) => available(slot) && slot.group === group)
      ?? (!preloading ? previousSlots.current.find((slot) =>
        available(slot) && !slot.preloading && !slot.retained && !nextGroups.has(slot.group) &&
        (!expandedPreparation || slot.projectId === project.id) &&
        slot.active.track.id === active.track.id) : undefined);
    let key = matching?.key ?? `video:${group}`;
    if (!matching) {
      while (previousSlots.current.some((slot) => slot.key === key) || usedKeys.has(key)) key += ":new";
    }
    usedKeys.add(key);
    const target = preloading ? nextEndLayers.find((item) => groups.get(item.clip.id) === group) ?? null
      : endLayer && groups.get(endLayer.clip.id) === group ? endLayer : null;
    const previousTarget = matching?.endTarget;
    const endTarget = target && previousTarget && matching.fpsKey === fpsKey && matching.projectId === project.id &&
      activeKey([target]) === activeKey([previousTarget]) ? previousTarget : target;
    slots.push({ active, preloading, retained: false, group, key, fpsKey, projectId: project.id, endTarget });
  };
  layers.filter(({ asset }) => !offline?.has(asset.id)).forEach((active) => addSlot(active, false));
  nextLayers.filter(({ asset }) => !offline?.has(asset.id)).forEach((active) => addSlot(active, true));
  if (expandedPreparation) {
    const frame = Math.min(clock.frame, Math.max(0, timelineDuration(project) - 1));
    const retained = previousSlots.current.filter((slot) => {
      if (usedKeys.has(slot.key) || slot.preloading || slot.active.asset.kind !== "video" ||
        slot.projectId !== project.id || slot.fpsKey !== fpsKey ||
        offline?.has(slot.active.asset.id) || frame < clipEnd(slot.active.clip) ||
        frame - clipEnd(slot.active.clip) > 5 * project.settings.fps.num / project.settings.fps.den) return false;
      const track = project.tracks.find((item) => item.id === slot.active.track.id);
      const clip = track?.clips.find((item) => item.id === slot.active.clip.id);
      const asset = project.assets.find((item) => item.id === clip?.assetId);
      return Boolean(track && clip && asset && clip.assetId === slot.active.clip.assetId &&
        activeKey([{ track, clip, asset }]) === activeKey([slot.active]));
    }).sort((a, b) => clipEnd(b.active.clip) - clipEnd(a.active.clip))[0];
    if (retained) {
      const usedBudget = slots.filter((slot) => slot.preloading).length +
        slots.filter((slot) => slot.endTarget).length + 1;
      slots.push({ ...retained, preloading: false, retained: true,
        endTarget: usedBudget < EXPERIMENTAL_PREVIEW_BUDGET ? retained.endTarget : null });
    }
  }
  useLayoutEffect(() => {
    previousSlots.current = slots;
    const retained = slots.find((slot) => slot.retained);
    retentionWindow.current = retained ? {
      start: clipEnd(retained.active.clip),
      end: clipEnd(retained.active.clip) + 5 * project.settings.fps.num / project.settings.fps.den,
    } : null;
  });
  const fitTarget = activeVisualClipsAt(project, Math.min(clock.frame, Math.max(0, timelineDuration(project) - 1)))
    .find(({ clip }) => clip.id === canvas?.selectedClipId);
  const fitDisabledReason = canvas?.disabledReason ?? (!fitTarget ? "Select a picture at the playhead to fit it to the canvas."
    : fitTarget.track.locked ? "Unlock the track before fitting this clip."
    : mediaUnavailable || visibleOverlay !== "none" ? "The selected picture is unavailable." : undefined);
  const refreshControl = onRefreshStatus && (
    <button onClick={onRefreshStatus} disabled={refreshingStatus}>
      {refreshingStatus ? "Refreshing preview status..." : "Refresh preview status"}
    </button>
  );
  const hasGuidance = Boolean((audioError && !mediaUnavailable) || offlineLayers.length ||
    (!mediaUnavailable && (visibleOverlay === "error" || layers.some(({ asset }) =>
      asset.kind === "video" && proxyStates?.get(asset.id)?.state === "failed"))));

  return (
    <DiagnosticTarget.Provider value={diagnosticsTarget ?? null}>
    <div className="preview-content">
    {regionalPresent && (experiments.endFrame || experiments.conservativeEndFrame || experiments.segments) &&
      <span role="status">Playback experiments are paused while this project contains regional animations.</span>}
    {experimentalSegments && <Diagnostic><span>Experimental segments when available; longer groups use paused windows and fall back for playback.</span></Diagnostic>}
    {experimentalSegments && segmentPreview.preparing && <Diagnostic><span role="status">Preparing nearby segments; fallback playback remains available.</span></Diagnostic>}
    {experimentalSegments && segmentPreview.warning && <Diagnostic><span role="status">{segmentPreview.warning}</span></Diagnostic>}
    <div className="preview-viewport" ref={viewport} role="region" aria-label="Preview viewport" tabIndex={0}
      onKeyDown={(event) => {
        if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) event.stopPropagation();
      }}>
      {audioError && !mediaUnavailable && (
        <div className="audio-preview-error">
          <RecoveryErrorNotice config={config} problem={audioError} />
          <button onClick={() => { setAudioError(null); setRetryToken((token) => token + 1); }}>Retry audio</button>
          {refreshControl}
        </div>
      )}
      {offlineLayers.length > 0 && (
        <div className="preview-error">
          <RecoveryErrorNotice config={config} problem={previewProblem("PREVIEW_OFFLINE",
            "The latest media-status check reported offline originals.")} />
          <p>Unavailable: {[...new Set(offlineLayers.map(({ asset }) => asset.name))].join(", ")}</p>
          {refreshControl}
        </div>
      )}
      {!mediaUnavailable && layers.filter(({ asset }) => asset.kind === "video").map(({ track, asset }) => {
        const state = proxyStates?.get(asset.id);
        return state?.state === "failed" && <RecoveryErrorNotice key={track.id} config={config} recordUnknown={false}
          problem={previewProblem("PREVIEW_JOB_FAILED", state.message ?? "Optimization failed without details.",
            "preview-prepare", "job", state.diagnosticId)} />;
      })}
      {!mediaUnavailable && visibleOverlay === "error" && (
        <div className="preview-error">
          {previewError && <RecoveryErrorNotice config={config} problem={previewError} />}
          <button onClick={retry}>Retry preview</button>
          {refreshControl}
        </div>
      )}
    <div className="preview-viewport-content">
    <div ref={viewFrame} className="preview-frame" style={{
      aspectRatio: `${project.settings.width} / ${project.settings.height}`,
      width: `min(${viewZoom}cqw, ${viewZoom * project.settings.width / project.settings.height}cqh)`,
    }}>
      <div className="preview-canvas">
      {timingEnabled && <Diagnostic><output aria-label="preview boundary trace">
        {traceEvents.length ? [...traceEvents].reverse().map((event) => <div key={event.id}>{event.text}</div>) : "No playback boundary events yet."}
      </output></Diagnostic>}
      {slots.sort((a, b) => a.active.track.order - b.active.track.order).map(({ active, preloading, retained, endTarget, key, group }) => (
        <PreviewLayer
          key={experimentalSegments ? `${key}:${group}` : key}
          config={config}
          project={project}
          clock={clock}
          active={active}
          visible={!preloading && !retained && !mediaUnavailable && visibleOverlay === "none"}
          preloading={preloading}
          retained={retained}
          endTarget={endTarget}
          retryToken={retryToken}
          onError={reportError}
          segment={experimentalSegments ? segmentPreview.segments.get(group) : undefined}
          segmentIdentity={experimentalSegments ? segmentPreview.identities.get(group) : undefined}
          timingEnabled={timingEnabled}
          timingRow={layers.findIndex((layer) => layer.track.id === active.track.id)}
          recordTrace={recordTrace}
          preparePlaybackEnd={conservativeEndFrame && experimentalSegments}
          warmPlayback={warmPlayback && warmGroup.current === group && !preloading && !retained}
          regionalPreview={import.meta.env.DEV && !preloading && !retained && regionalPreview?.clipId === active.clip.id ? regionalPreview : null}
        />
      ))}
      {audioLayers.filter(({ asset }) => !offline?.has(asset.id)).map((active) => (
        <AudioPreviewLayer
          key={active.track.id}
          config={config}
          project={project}
          clock={clock}
          active={active}
          retryToken={retryToken}
          onError={reportAudioError}
          timingEnabled={timingEnabled}
          timingRow={layers.length + audioLayers.findIndex((layer) => layer.track.id === active.track.id)}
          recordTrace={recordTrace}
        />
      ))}
      {canvas && !mediaUnavailable && visibleOverlay === "none" && (
        <CanvasEditLayer project={project} clock={clock} offline={offline} snapping={snapping} {...canvas} />
      )}
      </div>
      {!mediaUnavailable && overlay === "empty" && <span className="placeholder">{project.assets.length ? "Add a clip to the timeline" : "Import media to begin"}</span>}
      {!mediaUnavailable && overlay === "gap" && <span className="placeholder">No clip here</span>}
      {!mediaUnavailable && overlay === "audio" && <span className="placeholder">No video at playhead; audio track is active</span>}
      {(mediaUnavailable || visibleOverlay === "error") && <span className="placeholder">Preview unavailable - see guidance above</span>}
      <PreviewText project={project} clock={clock} controls={textControls} />
      <PreviewCaptions project={project} clock={clock} />
    </div>
    </div>
    </div>
        <div className="preview-tools">
          <div className="preview-view-zoom" aria-label="Preview view zoom" data-preview-view-control>
            <button aria-label="Zoom out preview view" title="Zoom out the editor view; export is unchanged"
              disabled={viewZoom <= 25} onClick={() => changeViewZoom(viewZoom - 25)}>−</button>
            <span>{viewZoom}% of fit</span>
            <button aria-label="Zoom in preview view" title="Zoom in the editor view; export is unchanged"
              disabled={viewZoom >= 400} onClick={() => changeViewZoom(viewZoom + 25)}>+</button>
            <button onClick={() => changeViewZoom(100)} title="Fit the export frame in the preview viewport">Fit preview</button>
          </div>
          {hasGuidance && <button onClick={() => viewport.current?.scrollTo({ top: 0 })}>View preview problem</button>}
          {canvas && <>
          {canvas.cropControls && <button aria-pressed={canvas.cropControls.active} disabled={Boolean(fitDisabledReason)}
            title={fitDisabledReason ?? "Toggle crop edge and corner handles. Choose the crop constraint in Properties or the right-click menu."}
            onClick={() => { clock.pause(); canvas.cropControls?.onActive(!canvas.cropControls.active); }}>Crop</button>}
          <button disabled={Boolean(fitDisabledReason) || canvas.cropControls?.active}
            title={fitDisabledReason ?? (canvas.cropControls?.active ? "Exit Crop mode before resizing or fitting the picture." : "Center the clip and reset its base scale to 100%. Crop, opacity and animations stay unchanged.")}
            onClick={() => {
              if (!fitTarget || fitDisabledReason || canvas.cropControls?.active) return;
              clock.pause();
              canvas.onCommit(fitTarget.clip.id, fitToCanvasTransform(fitTarget.clip));
            }}>Fit to canvas</button>
          <button aria-pressed={snapping} onClick={() => setSnapping((on) => !on)}
            title="Snap pictures to the canvas center, edges and other pictures while dragging. Hold Alt to move freely.">
            Snap {snapping ? "on" : "off"}
          </button>
          </>}
        </div>
      {!mediaUnavailable && layers.some(({ asset }) => asset.kind === "video") && (
        <div className="preview-source-status">
          {layers.filter(({ asset }) => asset.kind === "video").map(({ track, asset }) => {
            const state = proxyStates?.get(asset.id);
            const pending = state?.state === "queued" || state?.state === "running";
            return <div key={track.id}>
              <span>{asset.name}: {asset.proxyPath ? `Optimized preview${experimentalSegments ? " available" : ""}` : experimentalSegments ? "Original available" : "Editing original"}
                {pending ? ` · Optimizing preview: ${state.state === "queued" ? "queued" : `${state.percent}%`}` : ""}
                {state?.state === "cancelled" ? " · Optimization cancelled" : ""}
                {state?.state === "failed" ? " · Optimization failed; see preview guidance" : ""}
                {!asset.proxyPath && currentProject.assets.find((candidate) => candidate.id === asset.id)?.proxyPath ? " · Optimized preview ready; pause to switch" : ""}
              </span>
              {onPreviewJob && (!asset.proxyPath || pending) && (
                <button disabled={previewJobBusy} onClick={() => onPreviewJob(asset.id, pending ? "cancel" : "prepare")}>
                  {pending ? "Cancel preparation" : state?.state === "failed" ? "Retry optimized preview" : "Prepare optimized preview"}
                </button>
              )}
            </div>;
          })}
        </div>
      )}
    </div>
    </DiagnosticTarget.Provider>
  );
}
