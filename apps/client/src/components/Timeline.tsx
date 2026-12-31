import { captureFor } from "../diagnosticEvents.js";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Copy, ClipboardPaste, Pause, Play, Scissors, SkipBack, SkipForward, Trash2 } from "lucide-react";
import { createPortal } from "react-dom";
import { ClipZoomsSchema, TrackNameSchema, type ClipZoom, type Command, type Project } from "@ve/schema";
import { applyCommand, assetDurationInProjectFrames, clipDuration, clipEnd, formatTimecode } from "@ve/timeline-core";
import type { PlayheadClock } from "../clock.js";
import { timelineDuration } from "../playback.js";
import { DEFAULT_ZOOM, MAX_ZOOM, MIN_ZOOM, clampZoom, framesToPx, pxToFrame, rulerTicks, snapClipFrame } from "../timelineMath.js";
import { useClockState, useClockTick } from "../useClock.js";
import { ASSET_DRAG_TYPE } from "../assets.js";
import { SUBTITLE_DRAG_TYPE } from "./SubtitleAssets.js";
import { CaptionWorkspace, type CaptionEdit, type CaptionDraft, type TextTools } from "./CaptionWorkspace.js";
import { Volume2, VolumeX } from "lucide-react";
import { TrackMenu } from "./AddTrackMenu.js";
import { TrackDeletionDialog } from "./TrackDeletion.js";
import { fitMediaDrop, mediaTrackLinks } from "../timelineOps.js";
import { resolveShortcut } from "../shortcuts.js";
import { TextTimelineRows } from "./TextTimelineRows.js";
import { useFollowPreference } from "../useFollowPreference.js";
import { TooltipButton } from "./TooltipButton.js";

type Props = {
  project: Project;
  clock: PlayheadClock;
  selectedClipId: string | null;
  selectedZoomRangeId?: string | null;
  selectedTrackId?: string | null;
  offline: ReadonlySet<string>;
  message: string | null;
  onSelect: (clipId: string | null) => void;
  onSelectZoomRange?: (clipId: string, rangeId: string) => void;
  onZoom?: (clipId: string, zoomRanges?: ClipZoom[]) => void;
  onZoomPreview?: (clipId: string, zoomRanges: ClipZoom[] | null | undefined) => void;
  onSelectTrack?: (trackId: string | null) => void;
  onDropAsset?: (assetId: string, timelineStart: number, trackId: string | null) => void;
  onDropSubtitle?: (id: string, trackId?: string) => void;
  onSplit: () => void;
  onDelete: () => void;
  onSplitAudio?: () => void;
  onCopyClip?: (clipId: string) => void;
  onPasteClip?: () => void;
  hasCopiedClip?: boolean;
  onTrim: (clipId: string, sourceIn: number, sourceOut: number) => void;
  onMoveClip?: (clipId: string, timelineStart: number, trackId: string) => void;
  onAddVisualTrack: () => void;
  onAddAudioTrack?: () => void;
  onRemoveTrack?: (trackId: string, confirmed?: Project) => void;
  onRenameTrack?: (trackId: string, name: string) => void;
  onLockTrack?: (trackId: string, locked: boolean) => void;
  onReorderVisualTrack: (trackId: string, direction: -1 | 1) => void;
  onToggleTrackMuted?: (trackId: string, muted: boolean) => void;
  mutationsDisabled?: boolean;
  captionEditor?: React.Ref<CaptionEdit>;
  textInspector?: HTMLDivElement | null;
  textTools?: TextTools | undefined;
  onCueSelection?: (active: boolean, canDelete: boolean) => void;
  canDeleteCue?: boolean;
  fromTitle?: (select: () => void) => void;
  onTitle?: (trackId: string, id: string) => void;
  onCaptionDraft?: (draft: CaptionDraft | null) => void;
  dialogueConfig?: import("../engine.js").EngineConfig;
  onCaptionCommands?: (commands: Command[], direct?: boolean) => Promise<boolean>;

  onTextCommands?: (commands: Command[]) => Promise<boolean>;
  onAddTextTrack?: () => void;
  /** Unsaved Properties zoom ranges for one clip; null means the draft removes all ranges. */
  zoomDraft?: { clipId: string; zoomRanges: ClipZoom[] | null } | null;
};

const RATES = [0.5, 1, 1.5, 2];
const TAIL_SECONDS = 5;
const TRACK_LABEL_WIDTH = 160;
const EDGE_SCROLL_ZONE = 48;
const MAX_EDGE_SCROLL_PX = 12;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
type TrimDraft = { clipId: string; timelineStart: number; sourceIn: number; sourceOut: number };
type ZoomMarkerDrag = {
  pointerId: number; clipId: string; rangeId: string; edge: "start" | "end";
  initial: ClipZoom[]; draft: ClipZoom[];
};
type Gesture =
  | { kind: "scrub"; session?: ReturnType<typeof captureFor> }
  | { kind: "trim"; pointerId: number; pointerStartFrame: number; initial: TrimDraft; draft: TrimDraft; edge: "left" | "right" }
  | {
      kind: "move";
      pointerId: number;
      pointerStartFrame: number;
      pointerStartX: number;
      initialStart: number;
      durationFrames: number;
      clipId: string;
      initialTrackId: string;
      draftTrackId: string | null;
      trackKind: "audio" | "video" | "overlay";
      dragging: boolean;
      draftStart: number;
      guideFrame: number | null;
    };

function Timecode({ clock, project }: { clock: PlayheadClock; project: Project }) {
  const ref = useRef<HTMLSpanElement>(null);
  const fps = project.settings.fps;
  const update = useCallback(() => {
    if (ref.current) ref.current.textContent = formatTimecode(clock.frame, fps);
  }, [clock, fps]);
  useClockTick(clock, update);
  return <span className="timecode" ref={ref} aria-label="Playhead time" />;
}

export function Timeline({
  project, clock, selectedClipId, selectedZoomRangeId = null, selectedTrackId = null, offline, message, onSelect, onSelectZoomRange, onZoom, onZoomPreview,
  onSelectTrack = () => undefined,
  onSplit, onDelete, onTrim, zoomDraft = null, onSplitAudio,
  onCopyClip, onPasteClip, hasCopiedClip = false,
  onDropAsset,
  onDropSubtitle,
  onMoveClip = () => undefined, onAddVisualTrack, onAddAudioTrack = () => undefined,
  onRemoveTrack = () => undefined,
  onRenameTrack = () => undefined, onLockTrack = () => undefined,
  onReorderVisualTrack, onToggleTrackMuted = () => undefined,
  mutationsDisabled = false,
  dialogueConfig, captionEditor, fromTitle, onTitle, onCaptionDraft, onCaptionCommands, textInspector, textTools, onCueSelection, canDeleteCue, onTextCommands, onAddTextTrack,
}: Props) {
  const fps = project.settings.fps;
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const followPreference = useFollowPreference();
  const [following, setFollowing] = useState(followPreference.enabled);
  const followEnabled = useRef(followPreference.enabled);
  const scrollLeft = useRef(0);
  const [cueHost, setCueHost] = useState<HTMLDivElement | null>(null);
  const [captionScrollLeft, setCaptionScrollLeft] = useState(0);
  const zoomScroll = useRef<number | null>(null);
  const { playing, rate } = useClockState(clock);
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const zoomMarkerDrag = useRef<ZoomMarkerDrag | null>(null);
  const edgePointerX = useRef<number | null>(null);
  const edgePointerY = useRef<number | null>(null);
  const edgeScrollFrame = useRef<number | null>(null);
  const [trimDraftProject, setTrimDraftProject] = useState<Project | null>(null);
  const [snapGuideFrame, setSnapGuideFrame] = useState<number | null>(null);
  const [blockedDrop, setBlockedDrop] = useState(false);
  const [assetDropFrame, setAssetDropFrame] = useState<number | null>(null);
  const [context, setContext] = useState<{ clipId: string | null; x: number; y: number } | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  const closeContext = () => { setContext(null); scroller.current?.focus(); };
  useEffect(() => { setContext(null); }, [project, mutationsDisabled]);
  useEffect(() => {
    if (!context) return;
    (menu.current?.querySelector<HTMLButtonElement>("button:not(:disabled)") ?? menu.current)?.focus();
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) setContext(null);
    };
    const close = () => setContext(null);
    document.addEventListener("pointerdown", dismiss);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [context]);
  useLayoutEffect(() => {
    if (!context || !menu.current) return;
    const bounds = menu.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(context.x, window.innerWidth - bounds.width));
    const y = Math.max(0, Math.min(context.y, window.innerHeight - bounds.height));
    if (x !== context.x || y !== context.y) setContext({ ...context, x, y });
  }, [context]);

  const duration = timelineDuration(project);
  const canSplitAudio = project.tracks.some((track) => track.kind !== "audio" && !track.locked && track.clips.some((clip) =>
    clip.id === selectedClipId && clip.audioLinked &&
    project.assets.some((asset) => asset.id === clip.assetId && asset.kind === "video" && asset.hasAudio)));
  const displayDuration = timelineDuration(trimDraftProject ?? project);
  const totalSeconds = (displayDuration * fps.den) / fps.num;
  const width = TRACK_LABEL_WIDTH + Math.max(framesToPx(displayDuration, fps, zoom) + TAIL_SECONDS * zoom, 400);
  const ticks = useMemo(() => rulerTicks(totalSeconds + TAIL_SECONDS, fps, zoom), [totalSeconds, fps, zoom]);
  const tracks = [...(trimDraftProject ?? project).tracks].sort((a, b) => b.order - a.order);
  const visualTracks = tracks.filter((track) => track.kind !== "audio");
  const audioTracks = tracks.filter((track) => track.kind === "audio");
  const laneTracks = [...visualTracks, ...audioTracks];
  const selectedTrack = project.tracks.find((track) => track.id === selectedTrackId);
  const [trackName, setTrackName] = useState("");
  const [trackNameError, setTrackNameError] = useState<string | null>(null);
  useEffect(() => {
    setTrackName(selectedTrack?.name ?? "");
    setTrackNameError(null);
  }, [selectedTrack?.id, selectedTrack?.name]);

  useEffect(() => clock.configure(fps, duration), [clock, fps, duration]);

  const suspendFollow = useCallback(() => {
    followEnabled.current = false;
    setFollowing(false);
  }, []);

  const scrollTo = useCallback((left: number) => {
    const box = scroller.current;
    if (!box) return;
    box.scrollLeft = Math.max(0, Math.min(left, box.scrollWidth - box.clientWidth));
    scrollLeft.current = box.scrollLeft;
    if (textInspector === undefined) setCaptionScrollLeft(box.scrollLeft);
  }, [textInspector]);

  const changeZoom = (value: number, fit = false) => {
    const next = clampZoom(value);
    const box = scroller.current;
    if (box) {
      const playheadX = TRACK_LABEL_WIDTH + framesToPx(clock.position, fps, zoom) - box.scrollLeft;
      const anchorX = playheadX >= TRACK_LABEL_WIDTH && playheadX <= box.clientWidth - 24
        ? playheadX : TRACK_LABEL_WIDTH + Math.max(0, box.clientWidth - TRACK_LABEL_WIDTH) / 2;
      const seconds = (box.scrollLeft + anchorX - TRACK_LABEL_WIDTH) / zoom;
      zoomScroll.current = fit ? 0 : TRACK_LABEL_WIDTH + seconds * next - anchorX;
      if (next === zoom) {
        scrollTo(zoomScroll.current);
        zoomScroll.current = null;
      }
    }
    setZoom(next);
  };
  useLayoutEffect(() => {
    if (zoomScroll.current === null) return;
    scrollTo(zoomScroll.current);
    zoomScroll.current = null;
  }, [scrollTo, zoom]);

  const placeHead = useCallback(() => {
    const el = head.current;
    if (!el) return;
    const x = TRACK_LABEL_WIDTH + framesToPx(clock.position, fps, zoom);
    el.style.transform = `translateX(${x}px)`;
    const box = scroller.current;
    // Detect user scrolling even if its scroll event has not run before this tick.
    if (box && Math.abs(box.scrollLeft - scrollLeft.current) > 1) {
      scrollLeft.current = box.scrollLeft;
      suspendFollow();
    }
    if (box && followEnabled.current && clock.playing &&
      (x > box.scrollLeft + box.clientWidth - 24 || x < box.scrollLeft + TRACK_LABEL_WIDTH)) {
      scrollTo(x - TRACK_LABEL_WIDTH - 48);
    }
  }, [clock, fps, scrollTo, suspendFollow, zoom]);
  useClockTick(clock, placeHead);

  const seekFromPointer = (clientX: number) => {
    const rect = content.current?.getBoundingClientRect();
    if (rect) clock.seek(pxToFrame(clientX - rect.left - TRACK_LABEL_WIDTH, fps, zoom));
  };

  const updateZoomMarker = (clientX: number) => {
    const current = zoomMarkerDrag.current;
    const rect = content.current?.getBoundingClientRect();
    const clip = current && project.tracks.flatMap((track) => track.clips).find((item) => item.id === current.clipId);
    if (!current || !rect || !clip) return;
    const frame = pxToFrame(clientX - rect.left - TRACK_LABEL_WIDTH, fps, zoom);
    const percent = (frame - clip.timelineStart) / clipDuration(clip) * 100;
    const index = current.initial.findIndex((range) => range.id === current.rangeId);
    const range = current.initial[index];
    if (!range) return;
    const previousEnd = index > 0 ? current.initial[index - 1]!.endPercent : 0;
    const nextStart = index < current.initial.length - 1 ? current.initial[index + 1]!.startPercent : 100;
    const startPercent = current.edge === "start"
      ? clamp(percent, Math.max(0, previousEnd), range.endPercent - 0.01) : range.startPercent;
    const endPercent = current.edge === "end"
      ? clamp(percent, range.startPercent + 0.01, Math.min(100, nextStart)) : range.endPercent;
    const candidate = current.initial.map((item) => item.id === range.id ? { ...item, startPercent, endPercent } : item);
    const parsed = ClipZoomsSchema.safeParse(candidate);
    if (!parsed.success) return;
    current.draft = parsed.data;
    onZoomPreview?.(current.clipId, parsed.data);
  };

  const finishZoomMarkerDrag = (cancelled: boolean) => {
    const current = zoomMarkerDrag.current;
    if (!current) return;
    zoomMarkerDrag.current = null;
    if (cancelled || JSON.stringify(current.initial) === JSON.stringify(current.draft)) onZoomPreview?.(current.clipId, undefined);
    else onZoom?.(current.clipId, current.draft);
  };

  const stopEdgeScroll = useCallback(() => {
    edgePointerX.current = null;
    edgePointerY.current = null;
    if (edgeScrollFrame.current !== null) cancelAnimationFrame(edgeScrollFrame.current);
    edgeScrollFrame.current = null;
  }, []);

  const clearGesture = useCallback(() => {
    stopEdgeScroll();
    gesture.current = null;
    setTrimDraftProject(null);
    setSnapGuideFrame(null);
    setBlockedDrop(false);
  }, [stopEdgeScroll]);

  useEffect(() => {
    const cancelEdit = (event: KeyboardEvent) => {
      const current = gesture.current;
      if (event.key !== "Escape" || !current || current.kind === "scrub") return;
      event.preventDefault();
      event.stopPropagation();
      clearGesture();
      const element = content.current;
      if (element?.hasPointerCapture?.(current.pointerId)) element.releasePointerCapture(current.pointerId);
    };
    window.addEventListener("keydown", cancelEdit, true);
    return () => window.removeEventListener("keydown", cancelEdit, true);
  }, [clearGesture]);

  const updateTrim = (clientX: number) => {
    const current = gesture.current;
    const rect = content.current?.getBoundingClientRect();
    if (current?.kind !== "trim" || !rect) return;
    const pointerFrame = pxToFrame(clientX - rect.left - TRACK_LABEL_WIDTH, fps, zoom);
    const deltaFrames = pointerFrame - current.pointerStartFrame;
    const clip = project.tracks.flatMap((track) => track.clips).find((clip) => clip.id === current.initial.clipId);
    if (!clip) return;
    const sourceDelta = Math.round(deltaFrames * clip.speed);
    let draft: TrimDraft;
    if (current.edge === "left") {
      const sourceIn = Math.min(current.initial.sourceOut - 1, Math.max(0, current.initial.sourceIn + sourceDelta));
      draft = { ...current.initial, sourceIn, timelineStart: current.initial.timelineStart +
        clipDuration(clip) - clipDuration({ ...clip, sourceIn }) };
    } else {
      const asset = project.assets.find((item) => item.id === project.tracks.flatMap((track) => track.clips).find((clip) => clip.id === current.initial.clipId)?.assetId);
      const clipTrack = project.tracks.find((track) => track.clips.some((clip) => clip.id === current.initial.clipId));
      const maximum = asset && asset.kind !== "image" && clipTrack?.kind !== "audio"
        ? assetDurationInProjectFrames(asset, fps) : Number.MAX_SAFE_INTEGER;
      const sourceOut = Math.min(maximum, Math.max(current.initial.sourceIn + 1,
        current.initial.sourceOut + sourceDelta));
      draft = { ...current.initial, sourceOut };
    }
    current.draft = draft;
    const result = applyCommand(project, {
      type: "TrimClip",
      clipId: draft.clipId,
      sourceIn: draft.sourceIn,
      sourceOut: draft.sourceOut,
    });
    if (result.ok) setTrimDraftProject(result.project);
  };

  const trackAtPointer = (clientY: number, fallbackTrackId: string) => {
    const lanes = [...(content.current?.querySelectorAll<HTMLElement>(".tl-lane") ?? [])];
    for (const lane of lanes) {
      const bounds = lane.getBoundingClientRect();
      if (bounds.height > 0 && clientY >= bounds.top && clientY < bounds.bottom) {
        return lane.dataset.trackId ?? fallbackTrackId;
      }
    }
    return lanes.some((lane) => lane.getBoundingClientRect().height > 0) ? null : fallbackTrackId;
  };

  const updateMove = (clientX: number, clientY: number) => {
    const current = gesture.current;
    const rect = content.current?.getBoundingClientRect();
    if (current?.kind !== "move" || !rect) return;
    const destinationTrackId = trackAtPointer(clientY, current.initialTrackId);
    if (!current.dragging && Math.abs(clientX - current.pointerStartX) < 3 &&
      (!destinationTrackId || destinationTrackId === current.initialTrackId)) return;
    current.dragging = true;
    setBlockedDrop(false);
    let timelineStart = Math.max(0, current.initialStart +
      pxToFrame(clientX - rect.left - TRACK_LABEL_WIDTH, fps, zoom) - current.pointerStartFrame);
    const destinationTrack = destinationTrackId && project.tracks.find((track) => track.id === destinationTrackId);
    let guideFrame: number | null = null;
    if (!destinationTrack || destinationTrack.locked ||
      ((destinationTrack.kind === "audio") !== (current.trackKind === "audio"))) {
      current.draftTrackId = null;
      current.draftStart = timelineStart;
      current.guideFrame = null;
      setSnapGuideFrame(null);
      setTrimDraftProject(null);
      return;
    }
    if (current.trackKind !== "audio") {
      const candidates = [
        Math.round(clock.frame),
        ...project.tracks
          .filter((track) => track.kind !== "audio")
          .flatMap((track) => track.clips)
          .filter((clip) => clip.id !== current.clipId)
          .flatMap((clip) => [clip.timelineStart, clipEnd(clip)]),
      ];
      const snapped = snapClipFrame(timelineStart, current.durationFrames, candidates, fps, zoom);
      if (snapped) {
        timelineStart = snapped.startFrame;
        guideFrame = snapped.guideFrame;
      }
    }
    const fitted = fitMediaDrop(destinationTrack.clips, current.clipId, timelineStart, current.durationFrames);
    if (fitted === null) {
      current.draftTrackId = null;
      setBlockedDrop(true);
      setSnapGuideFrame(null);
      setTrimDraftProject(null);
      return;
    }
    if (fitted !== timelineStart) {
      guideFrame = fitted < timelineStart ? fitted + current.durationFrames : fitted;
      timelineStart = fitted;
    }
    current.draftStart = timelineStart;
    current.draftTrackId = destinationTrackId;
    current.guideFrame = guideFrame;
    setSnapGuideFrame(guideFrame);
    const result = applyCommand(project, {
      type: "MoveClip", clipId: current.clipId, timelineStart, trackId: destinationTrackId,
    });
    if (result.ok) setTrimDraftProject(result.project);
    else {
      current.draftTrackId = null;
      setTrimDraftProject(null);
    }
  };

  const scrollAtEdge = () => {
    edgeScrollFrame.current = null;
    const box = scroller.current;
    const pointerX = edgePointerX.current;
    const pointerY = edgePointerY.current;
    const current = gesture.current;
    if (!box || pointerX === null || pointerY === null ||
      (current?.kind !== "move" && !(current?.kind === "trim" && current.edge === "right"))) return;
    const bounds = box.getBoundingClientRect();
    const distanceToEdge = bounds.right - pointerX;
    if (bounds.width === 0 || pointerX < bounds.left || distanceToEdge > EDGE_SCROLL_ZONE) {
      edgePointerX.current = null;
      return;
    }

    const progress = (EDGE_SCROLL_ZONE - distanceToEdge) / EDGE_SCROLL_ZONE;
    const scrollBy = Math.max(1, Math.ceil(MAX_EDGE_SCROLL_PX * progress));
    box.scrollLeft = Math.min(box.scrollWidth - box.clientWidth, box.scrollLeft + scrollBy);
    if (current.kind === "move") updateMove(pointerX, pointerY);
    else updateTrim(pointerX);
    edgeScrollFrame.current = requestAnimationFrame(scrollAtEdge);
  };

  const updateEdgeScroll = (clientX: number, clientY: number) => {
    const box = scroller.current;
    const current = gesture.current;
    if (!box || (current?.kind !== "move" && !(current?.kind === "trim" && current.edge === "right"))) {
      stopEdgeScroll();
      return;
    }
    const bounds = box.getBoundingClientRect();
    if (bounds.width === 0 || clientX < bounds.right - EDGE_SCROLL_ZONE) {
      stopEdgeScroll();
      return;
    }
    edgePointerX.current = clientX;
    edgePointerY.current = clientY;
    if (edgeScrollFrame.current === null) edgeScrollFrame.current = requestAnimationFrame(scrollAtEdge);
  };

  useEffect(() => () => {
    edgePointerX.current = null;
    if (edgeScrollFrame.current !== null) cancelAnimationFrame(edgeScrollFrame.current);
  }, []);

  const finishMove = (clientX: number, clientY: number) => {
    const current = gesture.current;
    if (current?.kind !== "move") return;
    updateMove(clientX, clientY);
    if (!current.dragging) {
      seekFromPointer(clientX);
    } else if (current.draftTrackId &&
      (current.initialStart !== current.draftStart || current.initialTrackId !== current.draftTrackId)) {
      onMoveClip(current.clipId, current.draftStart, current.draftTrackId);
    }
  };

  const [deletion, setDeletion] = useState<{ owner: Project; track: Project["tracks"][number]; name: string }>();
  const links = deletion ? mediaTrackLinks(deletion.owner, deletion.track) : [];
  const mediaHeader = (track: (typeof laneTracks)[number]) => {
    const audio = track.kind === "audio";
    const group = audio ? audioTracks : visualTracks;
    const index = group.indexOf(track);
    const description = `${track.kind} track ${index + 1}`;
    const name = track.name ?? `${audio ? "Audio" : track.kind === "video" ? "Video" : "Overlay"} ${index + 1}`;
    const mute = `${track.muted ? "Unmute" : "Mute"} ${description}`;
    const Sound = track.muted ? VolumeX : Volume2;
    return <div className="tl-track-label" onPointerDown={event => event.stopPropagation()}>
      <button className="tl-track-select" title={name + (track.locked ? " (locked)" : "")}
        aria-label={`Select ${description}`} aria-pressed={track.id === selectedTrackId}
        onClick={() => onSelectTrack(track.id)}>{track.locked ? "[L] " : ""}{name}</button>
      <button className="track-icon" aria-label={mute} aria-pressed={track.muted}
        data-hint={audio ? mute : track.muted ? "Play this track's video sound again" : "Silence this track's video sound (picture stays visible)"}
        disabled={mutationsDisabled} onClick={() => onToggleTrackMuted(track.id, !track.muted)}>
        <Sound size={15} aria-hidden="true" />
      </button>
      <TrackMenu manage={`Manage ${description}`} disabled={mutationsDisabled} actions={[
        ...(audio ? [] : [
          { label: `Raise ${description}`, disabled: index === 0,
            title: "Bring this track in front", run: () => onReorderVisualTrack(track.id, 1) },
          { label: `Lower ${description}`, disabled: index === group.length - 1,
            title: "Send this track behind", run: () => onReorderVisualTrack(track.id, -1) },
        ]),
        { label: track.clips.length ? `Delete ${description}…` : `Remove ${description}`, disabled: track.locked,
          title: track.locked ? "Unlock the track before removing it" : track.clips.length ? "Review track deletion" : "Remove this empty track",
          run: () => track.clips.length ? setDeletion({ owner: project, track, name }) : onRemoveTrack(track.id) },
      ]} />
    </div>;
  };

  return (
    <>
      {deletion && <TrackDeletionDialog name={deletion.name} count={deletion.track.clips.length}
        kind={deletion.track.kind} stale={deletion.owner !== project} disabled={mutationsDisabled}
        links={links.map(({ track, count, detach }) => {
          const group = track.kind === "audio" ? audioTracks : visualTracks;
          const number = group.findIndex(other => other.id === track.id) + 1;
          return { name: track.name ?? `${track.kind} ${number}`, count, blocked: track.locked && detach.length > 0 };
        })}
        close={() => setDeletion(undefined)} confirm={() => onRemoveTrack(deletion.track.id, deletion.owner)} />}
      {selectedTrack && (
        <form className="track-controls" aria-label="Selected track settings" onSubmit={(event) => {
          event.preventDefault();
          if (mutationsDisabled) return;
          const parsed = TrackNameSchema.safeParse(trackName);
          if (!parsed.success) {
            setTrackNameError("Enter a track name containing 1-80 characters.");
            return;
          }
          setTrackNameError(null);
          if (parsed.data !== selectedTrack.name) onRenameTrack(selectedTrack.id, parsed.data);
        }}>
          <label>
            Track name
            <input aria-label="Track name" value={trackName} maxLength={80}
              placeholder="Use the default track label" disabled={mutationsDisabled}
              onChange={(event) => { setTrackName(event.target.value); setTrackNameError(null); }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  setTrackName(selectedTrack.name ?? "");
                  setTrackNameError(null);
                }
              }} />
          </label>
          <button type="submit" disabled={mutationsDisabled || trackName.trim() === selectedTrack.name}>Rename track</button>
          <button type="button" aria-pressed={selectedTrack.locked} disabled={mutationsDisabled}
            onClick={() => onLockTrack(selectedTrack.id, !selectedTrack.locked)}>
            {selectedTrack.locked ? "Unlock track" : "Lock track"}
          </button>
          {selectedTrack.locked && <span className="muted">Locked: clip edits and track removal are disabled.</span>}
          {trackNameError && <span role="alert" className="error">{trackNameError}</span>}
        </form>
      )}
      <div className="transport">
        {followPreference.error && <span role="alert" className="error">{followPreference.error}</span>}
        <button onClick={() => clock.stepFrame(-1)} disabled={duration === 0}
          aria-label="Previous frame" data-hint="Pause and move back one project frame (Left arrow)"><SkipBack size={16} aria-hidden="true" /></button>
        <button className="primary" onClick={() => clock.toggle()} disabled={duration === 0}         aria-label={playing ? "Pause" : "Play"}
                  data-hint={playing ? "Pause (Space)" : "Play (Space)"}>
          {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
        </button>
        <button onClick={() => clock.stepFrame(1)} disabled={duration === 0}
          aria-label="Next frame" data-hint="Pause and move forward one project frame (Right arrow)"><SkipForward size={16} aria-hidden="true" /></button>
        <Timecode clock={clock} project={project} />
        <span className="muted">/ {formatTimecode(duration, fps)}</span>
        <TooltipButton onClick={onSplit} disabled={duration === 0 || mutationsDisabled} label="Split"
          description="Split a clip at the playhead (S)." disabledReason={mutationsDisabled ? "Wait until editing is available." : "Add a clip before splitting."}>
          <Scissors size={16} aria-hidden="true" /></TooltipButton>
        <TooltipButton onClick={onDelete} disabled={(!selectedClipId && !canDeleteCue) || mutationsDisabled} label="Delete"
          description="Delete the selected clip (Delete)." disabledReason={mutationsDisabled ? "Wait until editing is available." : "Select a clip to delete."}>
          <Trash2 size={16} aria-hidden="true" /></TooltipButton>
        {onCopyClip && <TooltipButton onClick={() => selectedClipId && onCopyClip(selectedClipId)}
          disabled={!selectedClipId || mutationsDisabled} label="Copy clip" description="Copy the selected clip (Ctrl+C)."
          disabledReason={mutationsDisabled ? "Wait until editing is available." : "Select a clip to copy."}>
          <Copy size={16} aria-hidden="true" /></TooltipButton>}
        {onPasteClip && <TooltipButton onClick={onPasteClip} disabled={!hasCopiedClip || mutationsDisabled}
          label="Paste clip" description="Paste at the playhead on the selected track, or the original if none is selected (Ctrl+V)."
          disabledReason={mutationsDisabled ? "Wait until editing is available." : "Copy a clip before pasting."}>
          <ClipboardPaste size={16} aria-hidden="true" /></TooltipButton>}
        {onSplitAudio && (
          <button onClick={onSplitAudio} disabled={!canSplitAudio || mutationsDisabled}
            data-hint={canSplitAudio ? "Move the selected video clip's sound to an audio track" : "Select a video clip that still plays its own sound"}>Split audio</button>
        )}
        <TrackMenu disabled={mutationsDisabled} actions={[
          { label: "Visual", run: onAddVisualTrack },
          { label: "Audio", run: onAddAudioTrack },
          ...(onAddTextTrack ? [{ label: "Text", run: onAddTextTrack }] : []),

        ]} />
        <label className="inline playback-rate">
          Speed
          <select value={rate} onChange={(e) => clock.setRate(Number(e.target.value))} aria-label="Playback speed">
            {RATES.map((r) => (
              <option key={r} value={r}>{r}×</option>
            ))}
          </select>
        </label>
        <span className="spacer" />
        {blockedDrop && <span role="status">No room on either side. Move or trim first.</span>}
        {message && <span role="alert" className="error">{message}</span>}
        <button aria-pressed={following} data-hint="Manual horizontal scrolling turns follow off; enable to return to the playhead"
          onClick={() => {
            const next = !followEnabled.current;
            followEnabled.current = next;
            setFollowing(next);
            if (next) scrollTo(framesToPx(clock.position, fps, zoom) - 48);
          }}>Follow playhead</button>
        <button onClick={() => {
          const box = scroller.current;
          if (box) changeZoom(Math.max(1, box.clientWidth - TRACK_LABEL_WIDTH - 80) / (totalSeconds + TAIL_SECONDS), true);
        }} disabled={duration === 0} data-hint="Show the entire timeline">Fit timeline</button>
        <button onClick={() => changeZoom(zoom / 1.5)} disabled={zoom <= MIN_ZOOM} aria-label="Zoom out">−</button>
        <button onClick={() => changeZoom(zoom * 1.5)} disabled={zoom >= MAX_ZOOM} aria-label="Zoom in">+</button>
      </div>
      <div className="timeline-tracks">
      <div className="tl-scroll" ref={scroller} tabIndex={0} role="region" aria-label="Timeline scroll area"
        onWheel={(event) => {
          if (event.deltaX !== 0 || (event.shiftKey && event.deltaY !== 0)) suspendFollow();
        }}
        onScroll={(event) => {
          const left = event.currentTarget.scrollLeft;
          if (Math.abs(left - scrollLeft.current) > 1) suspendFollow();
          scrollLeft.current = left;
          if (textInspector === undefined) setCaptionScrollLeft(left);
        }}>
        <div
          className="tl-content"
          ref={content}
          style={{ width }}
          onContextMenu={(event) => {
            if (!onCopyClip && !onPasteClip) return;
            const target = event.target as HTMLElement;
            if (target.closest("input, textarea, select, [contenteditable=true]")) return;
            event.preventDefault();
            clock.pause();
            const clipId = target.closest<HTMLElement>("[data-clip-id]")?.dataset.clipId ?? null;
            const trackId = target.closest<HTMLElement>(".tl-lane")?.dataset.trackId;
            if (clipId) onSelect(clipId);
            if (trackId) onSelectTrack(trackId);
            setContext({ clipId, x: event.clientX, y: event.clientY });
          }}
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes(SUBTITLE_DRAG_TYPE)) {
              event.preventDefault();
              setAssetDropFrame(null);
              event.dataTransfer.dropEffect = mutationsDisabled || !onDropSubtitle ? "none" : "copy";
              return;
            }
            if (!event.dataTransfer.types.includes(ASSET_DRAG_TYPE)) return;
            event.preventDefault();
            if (mutationsDisabled || !onDropAsset) {
              event.dataTransfer.dropEffect = "none";
              setAssetDropFrame(null);
              return;
            }
            clock.pause();
            event.dataTransfer.dropEffect = "copy";
            const rect = event.currentTarget.getBoundingClientRect();
            setAssetDropFrame(pxToFrame(event.clientX - rect.left - TRACK_LABEL_WIDTH, fps, zoom));
          }}
          onDragLeave={(event) => {
            if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
              setAssetDropFrame(null);
            }
          }}
          onDrop={(event) => {
            if (event.dataTransfer.types.includes(SUBTITLE_DRAG_TYPE)) {
              event.preventDefault();
              setAssetDropFrame(null);
              if (mutationsDisabled || !onDropSubtitle) return;
              const lane = (event.target as Element).closest<HTMLElement>(".tl-lane,.caption-axis");
              onDropSubtitle(event.dataTransfer.getData(SUBTITLE_DRAG_TYPE), lane ? lane.dataset.textTrack ?? "" : undefined);
              return;
            }
            if (!event.dataTransfer.types.includes(ASSET_DRAG_TYPE)) return;
            event.preventDefault();
            setAssetDropFrame(null);
            if (mutationsDisabled || !onDropAsset) return;
            clock.pause();
            const rect = event.currentTarget.getBoundingClientRect();
            const timelineStart = pxToFrame(event.clientX - rect.left - TRACK_LABEL_WIDTH, fps, zoom);
            const lane = (event.target as HTMLElement).closest<HTMLElement>(".tl-lane");
            onDropAsset(event.dataTransfer.getData(ASSET_DRAG_TYPE), timelineStart, lane?.dataset.trackId ?? selectedTrackId);
          }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            const target = e.target as HTMLElement;
            const clipEl = target.closest<HTMLElement>("[data-clip-id]");
            const lane = target.closest<HTMLElement>(".tl-lane");
            if (lane?.dataset.trackId) onSelectTrack(lane.dataset.trackId);
            const zoomMarker = target.closest<HTMLElement>("[data-zoom-range-id]");
            if (zoomMarker && clipEl?.dataset.clipId && zoomMarker.dataset.zoomRangeId) {
              const clipId = clipEl.dataset.clipId;
              const rangeId = zoomMarker.dataset.zoomRangeId;
              const edge = zoomMarker.dataset.zoomEdge;
              onSelect(clipId);
              onSelectZoomRange?.(clipId, rangeId);
              if (edge === "start" || edge === "end") {
                const track = project.tracks.find((item) => item.clips.some((candidate) => candidate.id === clipId));
                const clip = track?.clips.find((candidate) => candidate.id === clipId);
                const ranges = zoomDraft?.clipId === clipId ? zoomDraft.zoomRanges : clip?.zoomRanges;
                if (!mutationsDisabled && !track?.locked && clip && ranges?.some((range) => range.id === rangeId)) {
                  clock.pause();
                  zoomMarkerDrag.current = { pointerId: e.pointerId, clipId, rangeId, edge, initial: ranges, draft: ranges };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }
              }
              return;
            }
            // Empty-space clicks keep the selected clip so Properties stays on it.
            if (clipEl?.dataset.clipId) onSelect(clipEl.dataset.clipId);
            const edge = target.closest<HTMLElement>("[data-trim-handle]")?.dataset.trimHandle;
            if (clipEl && clipEl.dataset.trackLocked !== "true") {
              const rect = content.current?.getBoundingClientRect();
              const pointerStartFrame = rect
                ? pxToFrame(e.clientX - rect.left - TRACK_LABEL_WIDTH, fps, zoom)
                : 0;
              const clip = project.tracks.flatMap((track) => track.clips).find((candidate) => candidate.id === clipEl.dataset.clipId);
              const track = project.tracks.find((candidate) => candidate.clips.some((item) => item.id === clip?.id));
              if (clip && track) {
                clock.pause();
                if (edge === "left" || edge === "right") {
                  if (mutationsDisabled) return;
                  e.preventDefault();
                  const initial = { clipId: clip.id, timelineStart: clip.timelineStart, sourceIn: clip.sourceIn, sourceOut: clip.sourceOut };
                  gesture.current = { kind: "trim", pointerId: e.pointerId, pointerStartFrame, initial, draft: initial, edge };
                  setTrimDraftProject(project);
                  e.currentTarget.setPointerCapture(e.pointerId);
                  return;
                }
                gesture.current = {
                  kind: "move",
                  pointerId: e.pointerId,
                  pointerStartFrame,
                  pointerStartX: e.clientX,
                  initialStart: clip.timelineStart,
                  durationFrames: clipEnd(clip) - clip.timelineStart,
                  draftStart: clip.timelineStart,
                  clipId: clip.id,
                  initialTrackId: track.id,
                  draftTrackId: track.id,
                  trackKind: track.kind,
                  dragging: false,
                  guideFrame: null,
                };
                e.currentTarget.setPointerCapture(e.pointerId);
                return;
              }
            }
            gesture.current = { kind: "scrub", session: import.meta.env.DEV ? captureFor(clock) : undefined };
            e.currentTarget.setPointerCapture(e.pointerId);
            seekFromPointer(e.clientX);
          }}
          onPointerMove={(e) => {
            if (zoomMarkerDrag.current?.pointerId === e.pointerId) updateZoomMarker(e.clientX);
            else if (gesture.current?.kind === "trim") {
              updateTrim(e.clientX);
              updateEdgeScroll(e.clientX, e.clientY);
            } else if (gesture.current?.kind === "move") {
              updateMove(e.clientX, e.clientY);
              updateEdgeScroll(e.clientX, e.clientY);
            }
            else if (gesture.current?.kind === "scrub") seekFromPointer(e.clientX);
          }}
          onPointerUp={(event) => {
            if (zoomMarkerDrag.current?.pointerId === event.pointerId) {
              updateZoomMarker(event.clientX);
              finishZoomMarkerDrag(false);
              return;
            }
            if (gesture.current?.kind === "trim") updateTrim(event.clientX);
            const current = gesture.current;
            if (current?.kind === "trim" &&
              (current.initial.sourceIn !== current.draft.sourceIn || current.initial.sourceOut !== current.draft.sourceOut)) {
              onTrim(current.draft.clipId, current.draft.sourceIn, current.draft.sourceOut);
            }
            if (current?.kind === "scrub") current.session?.emit(clock.frame, { kind: "seek" });
            if (current?.kind === "move") finishMove(event.clientX, event.clientY);
            clearGesture();
          }}
          onLostPointerCapture={(event) => {
            const current = gesture.current;
            if (current && current.kind !== "scrub" && current.pointerId === event.pointerId) clearGesture();
          }}
          onPointerCancel={(event) => {
            if (zoomMarkerDrag.current?.pointerId === event.pointerId) {
              finishZoomMarkerDrag(true);
              return;
            }
            clearGesture();
          }}
        >
          <div className="tl-ruler">
            <span className="tl-track-label">Tracks</span>
            {ticks.map((t) => (
              <span key={t.seconds} className="tl-tick" style={{ left: TRACK_LABEL_WIDTH + t.px }}>{t.label}</span>
            ))}
          </div>
          <div ref={setCueHost} className="subtitle-rows" />
          <TextTimelineRows project={project} clock={clock} zoom={zoom} labelWidth={TRACK_LABEL_WIDTH}
            selectedClipId={selectedClipId} selectedTrackId={selectedTrackId} disabled={mutationsDisabled}
            onSelect={onSelect} onSelectTrack={onSelectTrack} onCommands={onTextCommands} />
          {tracks.length === 0 && project.textTracks.length === 0 && !("dialogueTracks" in project ? project.dialogueTracks.length : project.captionCues.length) && <p className="placeholder tl-empty">Add media or a text track to start.</p>}
          {laneTracks.map((track) => (
            <div
              key={track.id}
              className={`tl-lane${track.locked ? " locked-track" : ""}${track.kind === "audio" ? " audio-lane" : ""}${track.muted ? " muted" : ""}${track.id === selectedTrackId ? " selected-track" : ""}`}
              data-track-id={track.id}
              data-track-locked={track.locked}
              data-track-selected={track.id === selectedTrackId}
            >
              {mediaHeader(track)}
              {track.clips.map((clip) => {
                const asset = project.assets.find((a) => a.id === clip.assetId);
                const clipWidth = framesToPx(clipDuration(clip), fps, zoom);
                // Two 8px handles, two borders and at least 8px to grab.
                const compact = clipWidth < 26;
                const zoomRanges = track.kind === "audio" ? []
                  : zoomDraft?.clipId === clip.id ? zoomDraft.zoomRanges ?? [] : clip.zoomRanges ?? [];
                const zoomLabel = zoomRanges.map((range) =>
                  `${Math.round(range.startScale * 100)}% → ${Math.round(range.endScale * 100)}%`).join(", ");
                return (
                  <div
                    key={clip.id}
                    data-clip-id={clip.id}
                    data-compact={compact || undefined}
                    data-track-kind={track.kind}
                    data-track-locked={track.locked}
                    className={`tl-clip${track.kind === "audio" ? " audio" : ""}${clip.id === selectedClipId ? " selected" : ""}${offline.has(clip.assetId) ? " offline" : ""}${gesture.current?.kind === "move" && gesture.current.clipId === clip.id && gesture.current.initialTrackId !== gesture.current.draftTrackId ? " moving" : ""}`}
                    style={{
                      left: TRACK_LABEL_WIDTH + framesToPx(clip.timelineStart, fps, zoom),
                      width: clipWidth,
                    }}
                    title={`${offline.has(clip.assetId) ? `${asset?.name ?? "Media"} (offline)` : asset?.name ?? ""}${track.kind !== "audio" && !clip.audioLinked ? " · sound on audio track" : ""}${zoomLabel ? ` · Zoom ${zoomLabel}` : ""}${compact && zoom < MAX_ZOOM && !track.locked && !mutationsDisabled ? " - Drag to move. Zoom in to trim." : ""}`}
                  >
                    {!compact && (asset?.name ?? "Missing media")}
                    {zoomRanges.length > 0 && (
                    <span className="tl-zoom" data-testid={`zoom-markers-${clip.id}`} aria-label={`Zoom ${zoomLabel}`}>
                      {zoomRanges.map((range, index) => {
                        const start = Math.min(100, Math.max(0, range.startPercent));
                        const end = Math.min(100, Math.max(0, range.endPercent));
                        return <span key={range.id}>
                          <button type="button" className={`tl-zoom-range${selectedZoomRangeId === range.id ? " selected" : ""}`}
                            data-zoom-range-id={range.id} aria-label={`Select zoom range ${index + 1}`}
                            aria-pressed={selectedZoomRangeId === range.id}
                            style={{ left: `${start}%`, width: `${end - start}%` }}
                            onClick={() => onSelectZoomRange?.(clip.id, range.id)} />
                          {range.startPercent >= 0 && range.startPercent <= 100 && (
                            <button type="button" className="tl-zoom-point start" data-zoom-range-id={range.id} data-zoom-edge="start"
                              aria-label={`Zoom range ${index + 1} start`} style={{ left: `${start}%` }}
                              onClick={() => onSelectZoomRange?.(clip.id, range.id)} />
                          )}
                          {range.endPercent >= 0 && range.endPercent <= 100 && (
                            <button type="button" className="tl-zoom-point end" data-zoom-range-id={range.id} data-zoom-edge="end"
                              aria-label={`Zoom range ${index + 1} end`} style={{ left: `${end}%` }}
                              onClick={() => onSelectZoomRange?.(clip.id, range.id)} />
                          )}
                        </span>;
                      })}
                      </span>
                    )}
                    {(!compact || zoom === MAX_ZOOM) && !mutationsDisabled && !track.locked && (
                      <>
                        <button className="tl-trim-handle left" data-trim-handle="left" title="" data-hint="Drag to trim the start of this clip."
                          aria-label={`Trim start of ${asset?.name ?? "clip"}`} />
                        <button className="tl-trim-handle right" data-trim-handle="right" title="" data-hint="Drag to trim the end of this clip."
                          aria-label={`Trim end of ${asset?.name ?? "clip"}`} />
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
          <div className="tl-playhead" ref={head} aria-hidden="true" />
          {assetDropFrame !== null && (
            <div
              className="tl-snap-guide"
              style={{ left: TRACK_LABEL_WIDTH + framesToPx(assetDropFrame, fps, zoom) }}
              aria-hidden="true"
            />
          )}
          {snapGuideFrame !== null && (
            <div
              className="tl-snap-guide"
              style={{ left: TRACK_LABEL_WIDTH + framesToPx(snapGuideFrame, fps, zoom) }}
              aria-hidden="true"
            />
          )}
        </div>
      </div>
      {onCaptionCommands && <CaptionWorkspace config={dialogueConfig} ref={captionEditor} fromTitle={fromTitle} onDraft={onCaptionDraft} project={project} clock={clock} zoom={zoom} width={width}
        selectedTitleId={selectedClipId ?? undefined} onTitle={onTitle} textTools={textTools}
        labelWidth={TRACK_LABEL_WIDTH} scrollLeft={captionScrollLeft}
        onScroll={(delta) => { suspendFollow(); scrollTo(scrollLeft.current + delta); }}
        onCommands={onCaptionCommands} disabled={mutationsDisabled} inspector={textInspector} laneHost={cueHost} onCueSelection={onCueSelection} />}
      </div>
      {context && createPortal(
        <div ref={menu} className="asset-context-menu" role="menu" tabIndex={-1} aria-label="Timeline clip actions"
          style={{ left: context.x, top: context.y }}
          onContextMenu={(event) => event.preventDefault()}
          onBlur={(event) => {
            if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setContext(null);
          }}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === "Escape") { event.preventDefault(); closeContext(); return; }
            const shortcut = resolveShortcut(event, (event.target as HTMLElement).tagName);
            if (shortcut === "copy" || shortcut === "paste") {
              event.preventDefault();
              if (!event.repeat && !mutationsDisabled) {
                if (shortcut === "copy" && context.clipId && onCopyClip) { closeContext(); onCopyClip(context.clipId); }
                if (shortcut === "paste" && hasCopiedClip && onPasteClip) { closeContext(); onPasteClip(); }
              }
              return;
            }
            if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
            if (!items.length) return;
            const index = items.indexOf(document.activeElement as HTMLButtonElement);
            const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
              : (index + (event.key === "ArrowUp" ? -1 : 1) + items.length) % items.length;
            items[next]?.focus();
          }}>
          <button role="menuitem" disabled={!context.clipId || !onCopyClip || mutationsDisabled}
            onClick={() => { const id = context.clipId; closeContext(); if (id) onCopyClip?.(id); }}>Copy clip</button>
          <button role="menuitem" disabled={!hasCopiedClip || !onPasteClip || mutationsDisabled}
            onClick={() => { closeContext(); onPasteClip?.(); }}>Paste at playhead</button>
        </div>, document.body,
      )}
    </>
  );
}
