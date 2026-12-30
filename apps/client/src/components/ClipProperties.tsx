import { configuredSettings, MotionControls, optionId, readMotion } from "./MotionControls.js";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { regionalDurationError, ANIMATION_CATALOG, bounceCurve, CLIP_ANIMATION_OPTIONS, animationFrames, animationDurationError, ClipAnimationsSchema, ClipSpeedSchema, ClipVolumeSchema, ClipZoomSchema, ClipZoomsSchema, tryRegionalAnimation,
  TransformSchema, ZoomEasingSchema, ZOOM_SCALE_MAX, ZOOM_SCALE_MIN, type ClipAnimations, type ClipZoom, type Asset, type Clip, type Project, type Track,
  type AnimationLibrary, type RegionalAnimation, type Transform } from "@ve/schema";
import { clipDuration, findClip, formatTimecode } from "@ve/timeline-core";
import { CropProperties } from "./CropProperties.js";
import type { CropControls } from "../cropEdit.js";
import type { EngineConfig, HealthResult } from "../engine.js";
import { getAnimationLibrary } from "../projectApi.js";
import { RangeBar, type BarHandle } from "./RangeBar.js";
export { pickBarHandle } from "./RangeBar.js";

export type PropertyEditHandle = { finish: () => Promise<boolean>; dirty: () => boolean };
export type PropertyDraftStatus = "editing" | "invalid" | null;
type DraftGroup = "Speed" | "Volume" | "Appearance" | "Zoom";
const APPEARANCE_ERROR = "Use position -1000 to 1000%, zoom 1 to 1000%, and opacity 0 to 100%.";
const parseVolume = (raw: string) => ClipVolumeSchema.safeParse(raw.trim() === "" ? NaN : Number(raw) / 100);
const parseSpeed = (raw: string) => ClipSpeedSchema.safeParse(raw.trim() === "" ? NaN : Number(raw));

type Props = {
  onDraftStatus?: (status: PropertyDraftStatus) => void;
  config?: EngineConfig;
  health?: HealthResult | null;
  creatorOpen?: boolean;
  project: Project;
  selectedClipId: string | null;
  disabledReason?: string;
  onTransform: (clipId: string, transform?: Transform) => void;
  /** Unsaved appearance shown in Preview while dragging; null restores the saved appearance. */
  onAppearancePreview?: (clipId: string, transform: Transform | null) => void;
  onSpeed: (clipId: string, speed: number) => void;
  /** Saves the clip's own sound level; undefined resets it to 100%. */
  onVolume?: (clipId: string, volume?: number) => void;
  onMotionPreview?: (clipId: string, animation?: RegionalAnimation, frame?: number) => void;
  motionPreviewActive?: boolean;
  onAnimations: (clipId: string, animations?: ClipAnimations, regionalAnimation?: RegionalAnimation) => void;
  onZoom?: (clipId: string, zoomRanges?: ClipZoom[]) => void;
  /** Unsaved zoom ranges shown in Preview; null previews no ranges and undefined restores saved ranges. */
  onZoomPreview?: (clipId: string, zoomRanges: ClipZoom[] | null | undefined) => void;
  selectedZoomRangeId?: string | null;
  onSelectZoomRange?: (rangeId: string) => void;
  focusEditRangeId?: string | null;
  onFocusEdit?: (clipId: string, rangeId: string | null) => void;
  /** Current timeline frame, read when setting a zoom point at the playhead. */
  playheadFrame?: () => number;
  /** Appearance being dragged on the canvas; shown read-only in the sliders until it is saved. */
  liveTransform?: Transform | null;
  cropControls?: CropControls;
  cropEditor?: React.Ref<PropertyEditHandle>;
  onCropStatus?: (status: PropertyDraftStatus) => void;
};

type Settle = "drag" | "step" | "type" | "settle";
const STEP_COMMIT_DELAY_MS = 400;
const clean = (value: number) => String(Number(value.toFixed(6)));
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Debounces rapid -/+ clicks into one commit; a pending burst still commits on unmount. */
function useStepCommit(commit: () => void, onIdleUnmount?: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const idleRef = useRef(onIdleUnmount);
  idleRef.current = onIdleUnmount;
  useEffect(() => () => {
    if (timer.current) { clearTimeout(timer.current); commitRef.current(); }
    else idleRef.current?.();
  }, []);
  const cancel = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  return {
    cancel,
    flush: () => { cancel(); commitRef.current(); },
    schedule: () => { cancel(); timer.current = setTimeout(() => { timer.current = null; commitRef.current(); }, STEP_COMMIT_DELAY_MS); },
  };
}

/** State mirrored in a ref so delayed commits read the latest value. */
function useLatest<T>(initial: T | (() => T)) {
  const [value, setValue] = useState(initial);
  const ref = useRef(value);
  const set = (next: T) => { ref.current = next; setValue(next); };
  return [value, set, ref] as const;
}

function SliderField({ label, value, min, max, sliderMin = min, sliderMax = max, step = 1, slider = true, onValue, onSettle }: {
  label: string; value: string; min: number; max: number; sliderMin?: number; sliderMax?: number; step?: number;
  /** False when a shared RangeBar provides the slider. */
  slider?: boolean;
  onValue: (value: string, kind: Settle) => void; onSettle?: () => void;
}) {
  const numeric = Number(value);
  const nudge = (delta: number) => {
    const base = value.trim() !== "" && Number.isFinite(numeric) ? numeric : min;
    onValue(clean(clamp(Math.round(base / step) * step + delta * step, min, max)), "step");
  };
  return <div className="slider-field">
    <label>{label}<input type="number" min={min} max={max} step="any" value={value} required
      onChange={(event) => onValue(event.target.value, "type")} onBlur={onSettle} /></label>
    <div className="slider-row">
      <button type="button" aria-label={`Decrease ${label}`} onClick={() => nudge(-1)}>−</button>
      {slider ? <input type="range" data-hint={`${label}. Drag or use the arrow keys to adjust.`} aria-label={`${label} slider`} min={sliderMin} max={sliderMax} step={step}
        value={Number.isFinite(numeric) ? clamp(numeric, sliderMin, sliderMax) : sliderMin}
        onChange={(event) => onValue(event.target.value, "drag")}
        onPointerUp={onSettle} onKeyUp={onSettle} onBlur={onSettle} /> : <span className="slider-spacer" />}
      <button type="button" aria-label={`Increase ${label}`} onClick={() => nudge(1)}>+</button>
    </div>
  </div>;
}

const APPEARANCE = [
  { key: "scale", label: "Zoom (%)", min: 1, max: 1000, sliderMin: 10, sliderMax: 400 },
  { key: "x", label: "Center X (%)", min: -1000, max: 1000, sliderMin: -100, sliderMax: 200 },
  { key: "y", label: "Center Y (%)", min: -1000, max: 1000, sliderMin: -100, sliderMax: 200 },
  { key: "opacity", label: "Opacity (%)", min: 0, max: 100, sliderMin: 0, sliderMax: 100 },
] as const;
type AppearanceValues = Record<(typeof APPEARANCE)[number]["key"], string>;
type ZoomValues = { start: string; end: string; startScale: string; endScale: string; easing: string; focusX: string; focusY: string };
const ZOOM_ERROR = "Keep zoom ranges ordered and non-overlapping, with continuous scales from 25% to 400%.";
// Only describe the saved interval. Drafts must not hide their own controls mid-edit.
function zoomContext({ startPercent, endPercent }: ClipZoom) {
  if (endPercent <= 0) return { label: "Completed", description: "This zoom finished before or at the start of this clip." };
  if (startPercent >= 100) return { label: "After clip", description: "This zoom starts at or after the end of this clip." };
  if (startPercent >= 0 && endPercent <= 100) return null;
  const description = startPercent < 0
    ? endPercent > 100 ? "This zoom spans the entire clip." : "This zoom is already in progress at the start of this clip."
    : "This zoom is still in progress at the end of this clip.";
  return { label: "Partially visible", description };
}

type SectionState = { open: ReadonlySet<string>; onToggle: (name: string, open: boolean) => void };

/** A collapsible section whose open state survives saves; only a new selection collapses it. */
function Section({ name, sections, children }: { name: string; sections: SectionState; children: ReactNode }) {
  return <details open={sections.open.has(name)}>
    <summary onClick={(event) => {
      event.preventDefault();
      sections.onToggle(name, !sections.open.has(name));
    }}>{name}</summary>
    {children}
  </details>;
}

function PropertiesForm({ health, onMotionPreview, motionPreviewActive, onDraftStatus, config, creatorOpen, clip, track, asset, project, disabledReason, onTransform, onAppearancePreview, onSpeed, onVolume, onAnimations,
  onZoom, onZoomPreview, selectedZoomRangeId, onSelectZoomRange, focusEditRangeId, onFocusEdit,
  playheadFrame, liveTransform, cropControls, sections, noticeArea }:
  Omit<Props, "selectedClipId"> & { clip: Clip; track: Track; asset: Asset; sections: SectionState; noticeArea: HTMLDivElement | null }) {
  const [speed, setSpeed, speedRef] = useLatest(String(clip.speed));
  const current = clip.transform ?? { x: 0.5, y: 0.5, scale: 1, opacity: 1 };
  const percent = (value: number) => String(Number((value * 100).toFixed(6)));
  const [appearance, setAppearance, appearanceRef] = useLatest<AppearanceValues>(() => ({
    x: percent(current.x), y: percent(current.y), scale: percent(current.scale), opacity: percent(current.opacity),
  }));
  const [error, setError] = useState<string | null>(null);
  // Each group owns its warning until corrected or the keyed form is replaced.
  const [drafts, setDrafts] = useState<Partial<Record<DraftGroup, string>>>({});
  const markDraft = (group: DraftGroup, state: string | undefined) => {
    setDrafts((previous) => previous[group] === state ? previous : { ...previous, [group]: state });
  };
  const warnings = Object.entries(drafts).filter(([, state]) => state && state !== "editing");
  const status = warnings.length ? "invalid" : Object.values(drafts).includes("editing") ? "editing" : null;
  useEffect(() => { onDraftStatus?.(status); }, [onDraftStatus, status]);
  useEffect(() => () => onDraftStatus?.(null), [onDraftStatus]);
  const fps = project.settings.fps.num / project.settings.fps.den;
  const clipFrames = clipDuration(clip);
  const savedPercent = (saved: ClipAnimations["entrance"] | ClipAnimations["exit"]) => !saved ? undefined
    : "durationPercent" in saved ? saved.durationPercent : Number((saved.durationFrames / clipFrames * 100).toFixed(2));
  const defaultPercent = Math.min(50, Math.max(1, Math.round(CLIP_ANIMATION_OPTIONS[0]!.defaultSeconds * fps / clipFrames * 100)));
  const savedBounce = clip.animations?.entrance?.id === "entrance.bounce" ? clip.animations.entrance : undefined;
  const initialBounce = { heightPercent: savedBounce?.heightPercent ?? 20, bounciness: savedBounce?.bounciness ?? 50 };
  const [bounce, setBounce] = useState(initialBounce);
  const [automaticLength, setAutomaticLength] = useState(!savedBounce);
  const curve = bounceCurve(bounce.heightPercent, bounce.bounciness);
  const bouncePercent = (settings: typeof bounce, remaining: number) => {
    const path = bounceCurve(settings.heightPercent, settings.bounciness);
    const length = Math.max(path.minimumFrames, Math.round(path.end * fps / 30) + 1);
    return clean(Math.min(remaining, length * 100 / clipFrames));
  };
  const initialMotion = { entrance: readMotion(clip.animations?.entrance), exit: readMotion(clip.animations?.exit) };
  const [motion, setMotion] = useState(initialMotion);
  const initialAnimationDraft = () => ({
    entrance: { id: optionId(clip.animations?.entrance), percent: String(savedPercent(clip.animations?.entrance) ?? defaultPercent) },
    exit: { id: optionId(clip.animations?.exit),
      percent: String(savedPercent(clip.animations?.exit) ?? defaultPercent) },
  });
  const [animationDraft, setAnimationDraft] = useState(initialAnimationDraft);
  const [animationMode, setAnimationMode] = useState<"regular" | "custom">(clip.regionalAnimation ? "custom" : "regular");
  const [library, setLibrary] = useState<AnimationLibrary | null>(null);
  const [loadingDesigns, setLoadingDesigns] = useState(false);
  const [selectedDesign, setSelectedDesign] = useState(clip.regionalAnimation ? "saved" : "");
  const [customPercent, setCustomPercent] = useState(() => ({
    entrance: String(savedPercent(clip.regionalAnimation?.regions.find((region) => region.entrance)?.entrance) ?? clean(100 / 6)),
    exit: String(savedPercent(clip.regionalAnimation?.regions.find((region) => region.exit)?.exit) ?? clean(100 / 6)),
  }));
  const resetAnimationDraft = () => {
    setBounce(initialBounce);
    setAutomaticLength(!savedBounce);
    onMotionPreview?.(clip.id);
    setAnimationMode(clip.regionalAnimation ? "custom" : "regular");
    setAnimationDraft(initialAnimationDraft());
    setMotion(initialMotion);
    setSelectedDesign(clip.regionalAnimation ? "saved" : "");
    setCustomPercent({
      entrance: String(savedPercent(clip.regionalAnimation?.regions.find((region) => region.entrance)?.entrance) ?? clean(100 / 6)),
      exit: String(savedPercent(clip.regionalAnimation?.regions.find((region) => region.exit)?.exit) ?? clean(100 / 6)),
    });
    setError(null);
  };
  const customDesign = selectedDesign === "saved" ? clip.regionalAnimation : library?.designs.find((design) => design.id === selectedDesign);
  const [refresh, setRefresh] = useState(0);
  const [libraryError, setLibraryError] = useState("");
  const showDesigns = animationMode === "custom" && sections.open.has("Animations") && !creatorOpen;
  const engineUrl = config?.url, engineToken = config?.token;
  useEffect(() => {
    if (!showDesigns) return;
    if (engineUrl === undefined || engineToken === undefined) {
      setLoadingDesigns(false);
      setLibraryError("Saved designs are unavailable without an engine connection.");
      return;
    }
    let active = true;
    setLoadingDesigns(true);
    setLibraryError("");
    void getAnimationLibrary({ url: engineUrl, token: engineToken }).then(result => {
      if (!active) return;
      setLoadingDesigns(false);
      if (!result.ok) { setLibraryError(`Could not load saved designs. ${result.message}`); return; }
      setLibrary(result.data);
      setSelectedDesign(id => id === "saved" || result.data.designs.some(design => design.id === id) ? id : "");
    });
    return () => { active = false; };
  }, [showDesigns, engineUrl, engineToken, refresh]);
  const unavailableDesign = animationMode === "custom" && selectedDesign !== "saved" && (loadingDesigns || Boolean(libraryError));
  const reason = disabledReason ?? (track.locked ? "Unlock this track to change clip properties." : undefined);
  const disabled = Boolean(reason);
  // Avoids resending an identical edit (e.g. blur right after release) before the confirmed clip arrives.
  const sent = useRef<{ speed?: number; zoom?: string; volume?: number }>({});
  const [volume, setVolume, volumeRef] = useLatest(String(Math.round((clip.volume ?? 1) * 100)));
  const hasSound = asset.hasAudio && (track.kind === "audio" || clip.audioLinked);

  const commitVolume = () => {
    if (disabled || !onVolume) return;
    const parsed = parseVolume(volumeRef.current);
    if (!parsed.success) return;
    markDraft("Volume", undefined);
    if (parsed.data !== (clip.volume ?? 1) && sent.current.volume !== parsed.data) {
      sent.current.volume = parsed.data;
      onVolume(clip.id, parsed.data === 1 ? undefined : parsed.data);
    }
  };
  const volumeStep = useStepCommit(commitVolume);
  const changeVolume = (value: string, kind: Settle) => {
    if (disabled) return;
    setVolume(value);
    markDraft("Volume", parseVolume(value).success ? "editing" : "Enter a clip volume from 0% to 100%.");
    if (kind === "step") volumeStep.schedule();
  };

  const commitSpeed = () => {
    if (disabled) return;
    const parsed = parseSpeed(speedRef.current);
    if (!parsed.success) return;
    markDraft("Speed", undefined);
    if (parsed.data !== clip.speed && sent.current.speed !== parsed.data) {
      sent.current.speed = parsed.data;
      onSpeed(clip.id, parsed.data);
    }
  };
  const speedStep = useStepCommit(commitSpeed);
  const changeSpeed = (value: string, kind: Settle) => {
    if (disabled) return;
    setSpeed(value);
    markDraft("Speed", parseSpeed(value).success ? "editing" : "Enter a clip speed from 0.25x to 4x.");
    if (kind === "step") speedStep.schedule();
  };

  const parseAppearance = (values: AppearanceValues) => {
    if (Object.values(values).some((value) => value.trim() === "")) return null;
    const parsed = TransformSchema.safeParse({
      x: Number(values.x) / 100, y: Number(values.y) / 100, scale: Number(values.scale) / 100, opacity: Number(values.opacity) / 100,
    });
    return parsed.success ? parsed.data : null;
  };
  const commitAppearance = () => {
    if (disabled || cropControls?.active) return;
    const parsed = parseAppearance(appearanceRef.current);
    if (!parsed) return;
    markDraft("Appearance", undefined);
    if (parsed.x !== current.x || parsed.y !== current.y || parsed.scale !== current.scale || parsed.opacity !== current.opacity) {
      onTransform(clip.id, parsed);
    } else {
      onAppearancePreview?.(clip.id, null);
    }
  };
  // A pending -/+ burst still saves when the selection changes; otherwise drop any unsaved preview.
  const appearanceStep = useStepCommit(commitAppearance, () => onAppearancePreview?.(clip.id, null));
  const changeAppearance = (key: keyof AppearanceValues, value: string, kind: Settle) => {
    if (disabled || cropControls?.active) return;
    const next = { ...appearanceRef.current, [key]: value };
    setAppearance(next);
    const parsed = parseAppearance(next);
    markDraft("Appearance", parsed ? "editing" : APPEARANCE_ERROR);
    if (!parsed) return;
    onAppearancePreview?.(clip.id, parsed);
    if (kind === "step") appearanceStep.schedule();
  };

  // Older sessions may support these presets without advertising a catalog.
  const reported = health?.state === "ok" ? health.health.clipAnimations : undefined;
  // Check the exact version that Apply will send, including untouched legacy zooms.
  const phaseDraft = (phase: "entrance" | "exit") => {
    const saved = clip.animations?.[phase];
    const draft = animationDraft[phase];
    const durationPercent = draft.percent.trim() === "" ? NaN : Number(draft.percent);
    const sameLength = saved && optionId(saved) === draft.id && savedPercent(saved) === durationPercent;
    const length = sameLength && "durationFrames" in saved ? { durationFrames: saved.durationFrames } : { durationPercent };
    const settings = draft.id === "entrance.bounce" ? { id: draft.id, version: 1, ...bounce }
      : configuredSettings(draft.id, motion[phase], saved);
    return { ...settings, ...length };
  };
  const selectedPresets = animationMode === "regular" ? CLIP_ANIMATION_OPTIONS.filter(item =>
    animationDraft[item.phase].id === item.id).map(item => ({ name: item.name, ...phaseDraft(item.phase) }))
    : customDesign?.regions.flatMap(region => [region.entrance, region.exit].flatMap(item =>
      item ? [{ name: CLIP_ANIMATION_OPTIONS.find(preset => preset.id === optionId(item))?.name ?? item.id, ...item }] : [])) ?? [];
  const unsupported = reported && selectedPresets.find(item =>
    !reported.some(candidate => candidate.id === item.id && candidate.version === item.version));
  const unverified = health?.state === "ok" && !reported && selectedPresets.some(item =>
    !ANIMATION_CATALOG.some(original => original.id === item.id && original.version === item.version));
  const animationActive = { entrance: animationDraft.entrance.id !== "none", exit: animationDraft.exit.id !== "none" };
  const animationPercent = (phase: "entrance" | "exit") => animationActive[phase] ? Number(animationDraft[phase].percent) || 0 : 0;
  const minimumPercent = (phase: "entrance" | "exit") =>
    animationDraft[phase].id === phase + ".zoom" ? Math.min(1, Number(clean(200 / clipFrames))) :
    animationDraft[phase].id === "entrance.bounce" ? Math.min(1, Number(clean(curve.minimumFrames * 100 / clipFrames))) :
    animationDraft[phase].id === phase + ".pop" ? Math.min(1, Number(clean(300 / clipFrames))) : 1;
  const setAnimationPercent = (phase: "entrance" | "exit", value: string, automatic = false) => {
    if (phase === "entrance") setAutomaticLength(automatic);
    setAnimationDraft((previous) => ({ ...previous, [phase]: { ...previous[phase], percent: value } }));
  };
  const barHandle = (phase: "entrance" | "exit"): BarHandle | undefined => {
    if (!animationActive[phase]) return undefined;
    const other = animationPercent(phase === "entrance" ? "exit" : "entrance");
    return { label: `${phase === "entrance" ? "Entrance" : "Exit"} length (% of clip)`,
      hint: phase === "entrance" ? "Drag right to lengthen the entrance." : "Drag left to lengthen the exit.", value: animationPercent(phase),
      onChange: (value) => setAnimationPercent(phase, clean(clamp(value, minimumPercent(phase), Math.max(1, 100 - other)))) };
  };
  const customActive = {
    entrance: customDesign?.regions.some((region) => region.entrance) ?? false,
    exit: customDesign?.regions.some((region) => region.exit) ?? false,
  };
  const customLength = (phase: "entrance" | "exit") => customActive[phase] ? Number(customPercent[phase]) || 0 : 0;
  const timedDesign = customDesign && tryRegionalAnimation(customDesign, customLength("entrance"), customLength("exit"));
  const appliedFrames = timedDesign?.success ? animationFrames({
    entrance: timedDesign.data.regions.find(region => region.entrance)?.entrance,
    exit: timedDesign.data.regions.find(region => region.exit)?.exit,
  }, clipFrames) : undefined;
  const timingProblem = timedDesign?.success ? regionalDurationError(timedDesign.data, clipFrames) : undefined;
  const previewable = !timingProblem && !unsupported && showDesigns && !disabled && !unavailableDesign && timedDesign?.success &&
    (["entrance", "exit"] as const).every(phase => !customActive[phase] || customLength(phase) >= 1);
  // Clear a temporary render when the draft, target, or editing context changes.
  const previewKey = previewable ? JSON.stringify(timedDesign.data) : null;
  useEffect(() => () => onMotionPreview?.(clip.id), [clip.id, previewKey, onMotionPreview]);
  const customBarHandle = (phase: "entrance" | "exit"): BarHandle | undefined => {
    if (!customActive[phase]) return undefined;
    const other = customLength(phase === "entrance" ? "exit" : "entrance");
    return { label: `${phase === "entrance" ? "Entrance" : "Exit"} length (% of clip)`,
      hint: phase === "entrance" ? "Drag right to lengthen the entrance." : "Drag left to lengthen the exit.", value: customLength(phase),
      onChange: (value) => setCustomPercent((previous) => ({
        ...previous, [phase]: clean(clamp(value, 1, Math.max(1, 100 - other))),
      })) };
  };

  const zoomRanges = clip.zoomRanges ?? [];
  const selectedZoom = zoomRanges.find((range) => range.id === selectedZoomRangeId) ?? zoomRanges[0];
  const selectedZoomIndex = selectedZoom ? zoomRanges.findIndex((range) => range.id === selectedZoom.id) : -1;
  const [zoom, setZoom, zoomRef] = useLatest<ZoomValues | null>(() => selectedZoom ? {
    start: clean(selectedZoom.startPercent), end: clean(selectedZoom.endPercent),
    startScale: percent(selectedZoom.startScale), endScale: percent(selectedZoom.endScale),
    easing: selectedZoom.easing, focusX: percent(selectedZoom.focus.x), focusY: percent(selectedZoom.focus.y),
  } : null);
  const parseZoom = (values: ZoomValues) => {
    if (!selectedZoom || Object.values(values).some((value) => value.trim() === "")) return null;
    // Split ranges can share an exact boundary that the displayed decimal rounds.
    // Keep untouched values at full precision so real overlaps still fail validation.
    const timing = (value: string, saved: number) => value === clean(saved) ? saved : Number(value);
    const ratio = (value: string, saved: number) => value === percent(saved) ? saved : Number(value) / 100;
    const parsed = ClipZoomSchema.safeParse({ ...selectedZoom,
      startPercent: timing(values.start, selectedZoom.startPercent),
      endPercent: timing(values.end, selectedZoom.endPercent),
      startScale: ratio(values.startScale, selectedZoom.startScale),
      endScale: ratio(values.endScale, selectedZoom.endScale), easing: values.easing,
      focus: { x: ratio(values.focusX, selectedZoom.focus.x), y: ratio(values.focusY, selectedZoom.focus.y) } });
    return parsed.success ? parsed.data : null;
  };
  const updateZoomRanges = (range: ClipZoom) => {
    const current = [...zoomRanges];
    const index = current.findIndex((item) => item.id === range.id);
    if (index < 0) return null;
    current[index] = range;
    if (current[index + 1] && current[index + 1]!.startScale !== range.endScale) {
      current[index + 1] = { ...current[index + 1]!, startScale: range.endScale };
    }
    current.sort((a, b) => a.startPercent - b.startPercent);
    const parsed = ClipZoomsSchema.safeParse(current);
    return parsed.success ? parsed.data : null;
  };
  const sendZoom = (next: ClipZoom[] | undefined) => {
    const key = JSON.stringify(next ?? null);
    if (key === JSON.stringify(clip.zoomRanges ?? null) || sent.current.zoom === key) { onZoomPreview?.(clip.id, undefined); return; }
    sent.current.zoom = key;
    onZoom?.(clip.id, next);
  };
  const commitZoom = () => {
    if (disabled || !zoomRef.current) return;
    const parsed = parseZoom(zoomRef.current);
    const ranges = parsed && updateZoomRanges(parsed);
    if (!ranges) return;
    markDraft("Zoom", undefined);
    setError(null);
    sendZoom(ranges);
  };
  const zoomStep = useStepCommit(commitZoom, () => onZoomPreview?.(clip.id, undefined));
  const changeZoom = (key: keyof ZoomValues, value: string, kind: Settle) => {
    if (disabled || !zoomRef.current) return;
    const next = { ...zoomRef.current, [key]: value };
    setZoom(next);
    const parsed = parseZoom(next);
    const ranges = parsed && updateZoomRanges(parsed);
    setError(null);
    markDraft("Zoom", ranges ? "editing" : ZOOM_ERROR);
    if (!ranges) return;
    onZoomPreview?.(clip.id, ranges);
    if (kind === "step") zoomStep.schedule();
    else if (kind === "settle") zoomStep.flush();
  };
  const zoomPoint = (side: "start" | "end") => Number(zoom?.[side]);
  // Handles keep at least 1% apart so the start always stays before the end.
  const zoomHandle = (side: "start" | "end"): BarHandle | undefined => zoom ? {
    label: `Transition ${side} time (% of clip)`, value: clamp(zoomPoint(side), 0, 100),
    onChange: (value) => changeZoom(side, clean(side === "start"
      ? clamp(value, 0, Math.max(0, zoomPoint("end") - 1)) : clamp(value, Math.min(100, zoomPoint("start") + 1), 100)), "drag"),
  } : undefined;
  const setPointAtPlayhead = (side: "start" | "end") => {
    const frame = (playheadFrame?.() ?? clip.timelineStart) - clip.timelineStart;
    if (frame < 0 || frame > clipFrames) { setError("Move the playhead inside this clip, then set the transition point."); return; }
    const value = clean(Number((frame / clipFrames * 100).toFixed(2)));
    const other = zoomPoint(side === "start" ? "end" : "start");
    if (side === "start" ? Number(value) >= other : Number(value) <= other) {
      setError(side === "start" ? "Transition start must be before transition end." : "Transition end must be after transition start.");
      return;
    }
    changeZoom(side, value, "settle");
  };
  const addZoomRange = () => {
    if (disabled) return;
    const occupied = [...zoomRanges].sort((a, b) => a.startPercent - b.startPercent)
      .map((range) => [clamp(range.startPercent, 0, 100), clamp(range.endPercent, 0, 100)] as const);
    const gaps: Array<{ start: number; end: number }> = [];
    let cursor = 0;
    for (const [start, end] of occupied) {
      if (start > cursor) gaps.push({ start: cursor, end: start });
      cursor = Math.max(cursor, end);
    }
    if (cursor < 100) gaps.push({ start: cursor, end: 100 });
    const desired = clamp(((playheadFrame?.() ?? clip.timelineStart) - clip.timelineStart) / clipFrames * 100, 0, 100);
    const gap = gaps.find((item) => desired >= item.start && desired < item.end && item.end - desired > 0.01)
      ?? gaps.find((item) => item.end - item.start > 0.01);
    if (!gap || gap.end - gap.start <= 0.01) { setError("There is no available space for another zoom range in this clip."); return; }
    const startPercent = Number(clean(desired >= gap.start && desired < gap.end ? desired : gap.start));
    const span = Math.min(20, gap.end - startPercent);
    const endPercent = Number(clean(startPercent + span));
    const previous = [...zoomRanges].filter((range) => range.endPercent <= startPercent).sort((a, b) => a.endPercent - b.endPercent).at(-1);
    const following = [...zoomRanges].filter((range) => range.startPercent >= endPercent).sort((a, b) => a.startPercent - b.startPercent)[0];
    const startScale = previous?.endScale ?? following?.startScale ?? 1;
    const endScale = following?.startScale ?? (startScale < 2 ? Math.min(ZOOM_SCALE_MAX, startScale * 1.5) : startScale * 0.75);
    const range: ClipZoom = {
      id: crypto.randomUUID(), version: 1, startPercent, endPercent, startScale, endScale,
      easing: "smoothstep", focus: { x: 0.5, y: 0.5 },
    };
    const next = [...zoomRanges, range].sort((a, b) => a.startPercent - b.startPercent);
    const parsed = ClipZoomsSchema.safeParse(next);
    if (!parsed.success) { setError(ZOOM_ERROR); return; }
    setError(null);
    onZoom?.(clip.id, parsed.data);
    onSelectZoomRange?.(range.id);
    onFocusEdit?.(clip.id, null);
  };
  const removeSelectedZoom = () => {
    if (!selectedZoom || disabled) return;
    const next = zoomRanges.filter((range) => range.id !== selectedZoom.id).map((range) => ({ ...range }));
    const removedIndex = zoomRanges.findIndex((range) => range.id === selectedZoom.id);
    const previous = zoomRanges[removedIndex - 1];
    if (previous && next[removedIndex]) next[removedIndex] = { ...next[removedIndex]!, startScale: previous.endScale };
    zoomStep.cancel();
    const saved = next.length ? next : undefined;
    onZoomPreview?.(clip.id, next.length ? next : null);
    sendZoom(saved);
    onFocusEdit?.(clip.id, null);
    if (next.length) onSelectZoomRange?.(next[Math.min(removedIndex, next.length - 1)]!.id);
  };

  const context = selectedZoom && zoomContext(selectedZoom);
  const timingControls = selectedZoom && zoom && <>
    <RangeBar min={0} max={100} disabled={disabled} start={zoomHandle("start")} end={zoomHandle("end")}
      fills={[[clamp(zoomPoint("start"), 0, 100), clamp(zoomPoint("end"), 0, 100)]]} onSettle={zoomStep.flush} />
    <p className="muted range-bar-caption"><span>Transition starts</span><span>Transition ends</span></p>
    <div className="row">
      <button type="button" onClick={() => setPointAtPlayhead("start")}>Set transition start at playhead</button>
      <button type="button" onClick={() => setPointAtPlayhead("end")}>Set transition end at playhead</button>
    </div>
    {(["start", "end"] as const).map((side) => <SliderField key={side} label={`Transition ${side} time (% of clip)`}
      value={zoom[side]} min={Math.min(0, Number(clean(selectedZoom.startPercent)))}
      max={Math.max(100, Number(clean(selectedZoom.endPercent)))} slider={false}
      onValue={(value, kind) => changeZoom(side, value, kind)} onSettle={zoomStep.flush} />)}
  </>;

  return <>
    <strong>{asset.name}</strong>
    <dl className="clip-info">
      <dt>Track</dt><dd>{track.name ?? track.kind}</dd>
      <dt>Start</dt><dd>{formatTimecode(clip.timelineStart, project.settings.fps)}</dd>
      <dt>Duration</dt><dd>{formatTimecode(clipDuration(clip), project.settings.fps)}</dd>
      <dt>Playback speed</dt><dd>{clip.speed}x</dd>
    </dl>
    {reason && <p className="muted">{reason}</p>}
    {asset.kind !== "image" && <form aria-label="Clip speed" onSubmit={(event) => {
      event.preventDefault();
      speedStep.flush();
    }}>
      <fieldset disabled={disabled}>
        <legend>Speed</legend>
        <SliderField label="Clip speed (x)" value={speed} min={0.25} max={4} step={0.05}
          onValue={changeSpeed} onSettle={speedStep.flush} />
        <p className="muted">Releasing the slider, leaving the box or pressing Enter saves; − / + change by 0.05x. Preserves audio pitch. Changes duration and shifts later clips on this track only; other tracks stay fixed.</p>
      </fieldset>
    </form>}
    {hasSound && onVolume && <form aria-label="Clip volume" onSubmit={(event) => {
      event.preventDefault();
      volumeStep.flush();
    }}>
      <fieldset disabled={disabled}>
        <legend>Volume</legend>
        <SliderField label="Clip volume (%)" value={volume} min={0} max={100} step={1}
          onValue={changeVolume} onSettle={volumeStep.flush} />
        <p className="muted">Lowers this clip's own sound in Preview and export, e.g. background music under a voice-over. Releasing the slider, leaving the box or pressing Enter saves one Undo step.</p>
      </fieldset>
    </form>}
    {track.kind !== "audio" && <form aria-label="Clip appearance" onSubmit={(event) => {
      event.preventDefault();
      appearanceStep.flush();
    }}>
      <Section name="Appearance" sections={sections}>
      <fieldset disabled={disabled || cropControls?.active}>
        <legend>Appearance</legend>
        {cropControls?.active && <p className="muted">Exit Crop mode before moving or resizing the picture.</p>}
        {APPEARANCE.map((field) => <SliderField key={field.key} label={field.label}
          value={liveTransform ? percent(liveTransform[field.key]) : appearance[field.key]}
          min={field.min} max={field.max} sliderMin={field.sliderMin} sliderMax={field.sliderMax}
          onValue={(value, kind) => changeAppearance(field.key, value, kind)} onSettle={appearanceStep.flush} />)}
        <p className="muted">Preview updates while you drag; releasing a slider, leaving a box or pressing Enter saves one Undo step. − / + change by 1%. Sliders show common ranges; type a value for the full range.</p>
        <p className="muted">50% / 50% centers the fitted image. Applies to this clip in preview and export.</p>
        <div className="row">
          <button type="button" onClick={() => {
            appearanceStep.cancel();
            setAppearance({ x: "50", y: "50", scale: "100", opacity: "100" });
            setError(null);
            markDraft("Appearance", undefined);
            if (clip.transform) onTransform(clip.id);
            else onAppearancePreview?.(clip.id, null);
          }}>Reset appearance</button>
        </div>
      </fieldset>
      </Section>
    </form>}
    {track.kind !== "audio" && <form aria-label="Clip animations" onSubmit={(event) => {
      event.preventDefault();
      if (disabled || unsupported || (animationMode === "custom" && timingProblem)) return;
      if (animationMode === "custom") {
        if (unavailableDesign) return;
        if (!customDesign) { setError("Choose a saved custom design first."); return; }
        const entrance = Number(customPercent.entrance), exit = Number(customPercent.exit);
        const hasEntrance = customDesign.regions.some((region) => region.entrance);
        const hasExit = customDesign.regions.some((region) => region.exit);
        if ((hasEntrance && (!Number.isFinite(entrance) || entrance < 1 || entrance > 100)) ||
            (hasExit && (!Number.isFinite(exit) || exit < 1 || exit > 100)) ||
            (hasEntrance && hasExit && entrance + exit > 100)) {
          setError("Choose lengths from 1% to 100%; entrance and exit together cannot exceed 100%."); return;
        }
        const candidate = tryRegionalAnimation(customDesign, entrance, exit);
        if (!candidate.success) { setError("This custom design or its timing is invalid."); return; }
        setError(null);
        onMotionPreview?.(clip.id);
        if (JSON.stringify(candidate.data) !== JSON.stringify(clip.regionalAnimation)) onAnimations(clip.id, undefined, candidate.data);
        return;
      }
      const candidate = Object.fromEntries(
        (["entrance", "exit"] as const).filter(phase => animationActive[phase]).map(phase => [phase, phaseDraft(phase)]));
      const invalid = animationDurationError(candidate as ClipAnimations, clipFrames);
      const parsed = ClipAnimationsSchema.safeParse(candidate);
      if (invalid || !parsed.success) { setError(invalid ?? "Choose an animation length from 1% to 100% of the clip."); return; }
      setError(null);
      if (clip.regionalAnimation || JSON.stringify(parsed.data) !== JSON.stringify(clip.animations ?? {})) {
        onAnimations(clip.id, parsed.data.entrance || parsed.data.exit ? parsed.data : undefined);
      }
    }}>
      <Section name="Animations" sections={sections}>
        <fieldset disabled={disabled}>
          <legend>Entrance and exit</legend>
          <label>Animation type<select value={animationMode} onChange={(event) => {
            setAnimationMode(event.target.value === "custom" ? "custom" : "regular"); setError(null);
          }}>
            <option value="regular">Regular animations</option>
            <option value="custom">Custom animations</option>
          </select></label>
          {(clip.regionalAnimation ? animationMode === "regular" : animationMode === "custom" && clip.animations) &&
            <p className="muted">Applying will replace the clip's current animation. Undo restores it.</p>}
          {animationMode === "custom" ? <>
            <button type="button" disabled={loadingDesigns} onClick={() => setRefresh(value => value + 1)}>
              {loadingDesigns ? "Loading designs..." : libraryError ? "Retry loading designs" : "Refresh designs"}
            </button>
            {libraryError && <p role="alert" className="error">{libraryError}</p>}
            <label>Custom design<select value={selectedDesign} onChange={(event) => {
              const id = event.target.value;
              const design = id === "saved" ? clip.regionalAnimation : library?.designs.find((item) => item.id === id);
              if (design?.regions.some((region) => region.entrance) && design.regions.some((region) => region.exit)) {
                setCustomPercent((previous) => {
                  const entrance = Number(previous.entrance), exit = Number(previous.exit);
                  if (!Number.isFinite(entrance) || !Number.isFinite(exit) ||
                    entrance < 1 || entrance > 100 || exit < 1 || exit > 100 || entrance + exit <= 100) return previous;
                  const adjustedEntrance = Math.min(99, entrance);
                  return { entrance: clean(adjustedEntrance), exit: clean(Math.min(exit, 100 - adjustedEntrance)) };
                });
              }
              setSelectedDesign(id);
            }}>
              <option value="">Choose a saved design</option>
              {clip.regionalAnimation && <option value="saved">Current snapshot: {clip.regionalAnimation.name}</option>}
              {library?.designs.map((design) => <option key={design.id} value={design.id}>{design.name}</option>)}
            </select></label>
            {!loadingDesigns && !libraryError && library && !library.designs.length && <p>Save a design in Motion Lab first.</p>}
            {(customActive.entrance || customActive.exit) && <>
              <RangeBar min={0} max={100} reverseEnd disabled={disabled}
                start={customBarHandle("entrance")} end={customBarHandle("exit")}
                fills={[
                  ...(customActive.entrance ? [[0, customLength("entrance")] as [number, number]] : []),
                  ...(customActive.exit ? [[100 - customLength("exit"), 100] as [number, number]] : []),
                ]} />
              <p className="muted range-bar-caption"><span>Entrance →</span><span>← Exit</span></p>
            </>}
            {(["entrance", "exit"] as const).filter((phase) => customActive[phase]).map((phase) => {
                const label = phase === "entrance" ? "Entrance" : "Exit";
                const remaining = Math.max(1, 100 - customLength(phase === "entrance" ? "exit" : "entrance"));
                const frames = appliedFrames?.[phase] ?? Math.round(clipFrames * customLength(phase) / 100);
                const effects = (["shake", "tint"] as const).filter(kind =>
                  customDesign?.regions.some(region => region.effects?.[phase][kind])).map(kind => kind === "shake" ? "Shake" : "Tint");
                return <div key={phase}>
                  <SliderField label={`${label} length (% of clip)`} value={customPercent[phase]} min={1} max={remaining} slider={false}
                    onValue={(value) => setCustomPercent((previous) => ({ ...previous, [phase]: value }))} />
                  <p className="muted">≈ {(frames / fps).toFixed(2)} s ({frames} frames).
                    {effects.length > 0 && ` Includes ${effects.join(" and ")}.`}
                    {frames < 2 ? " Too short to show. Increase the phase to at least two frames." : ""}</p>
                </div>;
              })}
            {onMotionPreview && customDesign && <>
              <div className="row">
                {(["entrance", "exit"] as const).filter(phase => customActive[phase]).map(phase =>
                  <button key={phase} type="button" data-hint="Jump to this phase and play or scrub without applying changes." disabled={!previewable || (appliedFrames?.[phase] ?? 0) < 2}
                    onClick={() => {
                      if (!previewable || !appliedFrames) return;
                      const offset = phase === "entrance" ? 0 : clipFrames - appliedFrames.exit;
                      onMotionPreview(clip.id, timedDesign.data, clip.timelineStart + offset);
                    }}>Preview {phase}</button>)}
                {motionPreviewActive && <button type="button" onClick={() => onMotionPreview(clip.id)}>End preview</button>}
              </div>
              {motionPreviewActive && <p role="status">Temporary preview. Play or scrub the timeline. Apply animations to keep these changes.</p>}
            </>}
            <p className="muted">Drag the entrance handle from the left and the exit handle from the right; together they can use up to 100% of the clip. Changing designs may shorten timing to fit. Timing is shared across regions. Applying stores a snapshot in the project; later library changes do not affect it.</p>
          </> : <>
          {(["entrance", "exit"] as const).map((phase) => {
            const label = phase === "entrance" ? "Entrance" : "Exit";
            const other = animationPercent(phase === "entrance" ? "exit" : "entrance");
            const remaining = Math.max(1, 100 - other);
            return <label key={phase}>{label} animation<select value={animationDraft[phase].id} onChange={(event) => {
              const id = event.target.value;
              const preset = CLIP_ANIMATION_OPTIONS.find(item => item.id === id);
              const minimumFrames = id === phase + ".zoom" ? 2 : 3;
              const suggestedFrames = Math.max(minimumFrames, Math.round(fps * (preset?.defaultSeconds ?? 0.5)));
              const percent = id === "entrance.bounce" ? bouncePercent(bounce, remaining)
                : id === phase + ".zoom" || id === phase + ".pop" ? clean(Math.min(remaining, suggestedFrames * 100 / clipFrames))
                : clean(clamp(Number(animationDraft[phase].percent) || defaultPercent, 1, remaining));
              if (id === "entrance.bounce") setAutomaticLength(true);
              setAnimationDraft(previous => ({ ...previous, [phase]: { id, percent } }));
              setError(null);
            }}>
              <option value="none">None</option>
              {CLIP_ANIMATION_OPTIONS.filter((item) => item.phase === phase).map((item) =>
                <option key={item.id} value={item.id}>{item.name}</option>)}
            </select></label>;
          })}
          {(animationActive.entrance || animationActive.exit) && <>
            <RangeBar min={0} max={100} reverseEnd disabled={disabled} start={barHandle("entrance")} end={barHandle("exit")}
              fills={[
                ...(animationActive.entrance ? [[0, animationPercent("entrance")] as [number, number]] : []),
                ...(animationActive.exit ? [[100 - animationPercent("exit"), 100] as [number, number]] : []),
              ]} />
            <p className="muted range-bar-caption"><span>Entrance →</span><span>← Exit</span></p>
          </>}
          {(["entrance", "exit"] as const).filter((phase) => animationActive[phase]).map((phase) => {
            const label = phase === "entrance" ? "Entrance" : "Exit";
            const draft = animationDraft[phase];
            const remaining = Math.max(1, 100 - animationPercent(phase === "entrance" ? "exit" : "entrance"));
            const definition = CLIP_ANIMATION_OPTIONS.find((item) => item.id === draft.id);
            const value = Number(draft.percent);
            const frames = Number.isFinite(value) && value > 0 ? Math.round(clipFrames * value / 100) : 0;
            return <div key={phase}>
              {definition && <p className="muted">{definition.name}: {definition.description}</p>}
              {draft.id !== "entrance.bounce" && <MotionControls id={draft.id} phase={phase} values={motion[phase]}
                onChange={next => { setMotion(current => ({ ...current, [phase]: next })); setError(null); }}
                slider={(title, amount, max, change) => <SliderField label={title} value={amount} min={0} max={max} onValue={change} />} />}
              {draft.id === "entrance.bounce" && <>
                {(["heightPercent", "bounciness"] as const).map(key => {
                  const title = key === "heightPercent" ? "Drop height" : "Bounciness";
                  return <label key={key}>{title} {bounce[key]}%
                    <input type="range" aria-label={title} min={0} max={key === "heightPercent" ? 40 : 100}
                      value={bounce[key]} onChange={event => {
                        const next = { ...bounce, [key]: Number(event.target.value) };
                        setBounce(next);
                        if (automaticLength) setAnimationPercent("entrance", bouncePercent(next, remaining), true);
                        setError(null);
                      }} />
                  </label>;
                })}
                <p className="muted">{curve.arcs.length - 1} {curve.arcs.length === 2 ? "rebound" : "rebounds"} · {automaticLength ? "Automatic length" : "Manual length"}</p>
                {!automaticLength && <button type="button" onClick={() =>
                  setAnimationPercent("entrance", bouncePercent(bounce, remaining), true)}>Use automatic length</button>}
                {frames < curve.minimumFrames && <p role="status">Bounce needs at least {curve.minimumFrames} frames.</p>}
              </>}
              <SliderField label={`${label} length (% of clip)`} value={draft.percent} min={minimumPercent(phase)} max={remaining} slider={false}
                onValue={(next) => setAnimationPercent(phase, next)} />
              <p className="muted">≈ {(frames / fps).toFixed(2)} s ({frames} frames) at the current clip length.
                {draft.id === phase + ".pop" && frames < 3 ? " Pop needs at least three frames."
                  : frames < 2 ? " Too short to show. Increase the percentage." : ""}</p>
            </div>;
          })}
          <p className="muted">Drag the entrance handle from the left and the exit handle from the right; together they can use up to 100% of the clip. Lengths rescale when you trim or change speed. Animations only affect the picture. Audio is unchanged.</p>
          </>}
          {animationMode === "custom" && timingProblem && <p role="alert" className="error">{timingProblem}</p>}
          {unsupported && <p className="error" role="alert">
            This engine does not support {unsupported.name} v{unsupported.version}. Restart the app to load updates or choose another animation.
          </p>}
          {unverified && <p role="status">This engine cannot confirm support for the selected animation. If you just updated the editor, restart before applying.</p>}
          <div className="row">
            <button type="submit" disabled={unavailableDesign || Boolean(unsupported) || (animationMode === "custom" && !!timingProblem)}>Apply animations</button>
            <button type="button" onClick={resetAnimationDraft}>Cancel animation draft</button>
            <button type="button" onClick={() => {
              setAnimationDraft({ entrance: { id: "none", percent: String(defaultPercent) }, exit: { id: "none", percent: String(defaultPercent) } });
              setSelectedDesign("");
              setError(null);
              if (clip.animations || clip.regionalAnimation) onAnimations(clip.id);
            }}>Remove animations</button>
          </div>
        </fieldset>
      </Section>
    </form>}
    {track.kind !== "audio" && onZoom && <form aria-label="Clip zoom" onSubmit={(event) => {
      event.preventDefault();
      zoomStep.flush();
    }}>
      <Section name="Zoom" sections={sections}>
        <fieldset disabled={disabled}>
          <legend>Zoom ranges</legend>
          <p className="muted">The start handle begins the scale transition; the end handle finishes it. Later ranges start at the previous range's ending scale.</p>
          <div className="row"><button type="button" onClick={addZoomRange}>Add zoom range</button></div>
          {selectedZoom && zoom && <>
            <label>Selected range
              <select aria-label="Zoom range" value={selectedZoom.id} onChange={(event) => onSelectZoomRange?.(event.target.value)}>
                {zoomRanges.map((range, index) => {
                  const info = zoomContext(range);
                  const label = info?.label ?? `${Math.round(range.startPercent)}%–${Math.round(range.endPercent)}%`;
                  return <option key={range.id} value={range.id}>Range {index + 1} ({label})</option>;
                })}
              </select>
            </label>
            <p className="zoom-range-summary">
              Range {selectedZoomIndex + 1} · {context?.label ?? `${zoom.start || "—"}%–${zoom.end || "—"}%`} · {zoom.startScale || "—"}% → {zoom.endScale || "—"}%
            </p>
            {context ? <>
              <p className="muted">{context.description} This clip keeps its own zoom settings.</p>
              <details className="zoom-advanced" key={selectedZoom.id}>
                <summary>Show transition timing</summary>
                <div className="zoom-advanced-content">
                  <p className="muted">0% is the clip start and 100% is the end. Values outside this interval preserve the original motion after a split.</p>
                  {timingControls}
                </div>
              </details>
            </> : timingControls}
            {zoomRanges.findIndex((range) => range.id === selectedZoom.id) === 0
              ? <SliderField label="Start scale (%)" value={zoom.startScale} min={ZOOM_SCALE_MIN * 100} max={ZOOM_SCALE_MAX * 100}
                onValue={(value, kind) => changeZoom("startScale", value, kind)} onSettle={zoomStep.flush} />
              : <p className="muted">Start scale: {zoom.startScale}% (continues from the previous range)</p>}
            <SliderField label="End scale (%)" value={zoom.endScale} min={ZOOM_SCALE_MIN * 100} max={ZOOM_SCALE_MAX * 100}
              onValue={(value, kind) => changeZoom("endScale", value, kind)} onSettle={zoomStep.flush} />
            <details className="zoom-advanced">
              <summary>Advanced options</summary>
              <div className="zoom-advanced-content">
                <label>Zoom easing
                  <select aria-label="Zoom easing" value={zoom.easing} onChange={(event) => changeZoom("easing", event.target.value, "settle")}>
                    {ZoomEasingSchema.options.map((easing) => <option key={easing} value={easing}>
                      {easing === "ease-in" ? "Ease In" : easing === "ease-out" ? "Ease Out" : easing === "smoothstep" ? "Smoothstep" : "Linear"}
                    </option>)}
                  </select>
                </label>
                <p className="muted">Set a focus point to pan toward during this zoom. Pick it in Preview or adjust its source coordinates.</p>
                <SliderField label="Focus X (%)" value={zoom.focusX} min={0} max={100}
                  onValue={(value, kind) => changeZoom("focusX", value, kind)} onSettle={zoomStep.flush} />
                <SliderField label="Focus Y (%)" value={zoom.focusY} min={0} max={100}
                  onValue={(value, kind) => changeZoom("focusY", value, kind)} onSettle={zoomStep.flush} />
                <p className="muted">Focus uses the original source frame, even when crop hides it. Pan follows the same easing and stays anchored to the clip's Appearance position.</p>
                <div className="row">
                  <button type="button" aria-pressed={focusEditRangeId === selectedZoom.id}
                    onClick={() => onFocusEdit?.(clip.id, focusEditRangeId === selectedZoom.id ? null : selectedZoom.id)}>
                    {focusEditRangeId === selectedZoom.id ? "Stop picking focus" : "Pick focus in Preview"}
                  </button>
                </div>
                {focusEditRangeId === selectedZoom.id && <p className="muted">Click the clip in Preview to set this range's source focus point.</p>}
              </div>
            </details>
            <div className="row">
              <button type="button" onClick={removeSelectedZoom}>Remove zoom range</button>
            </div>
            <p className="muted">Preview updates while you edit; releasing a control or pressing Enter saves one Undo step. Splitting a clip preserves scale and focus motion frame by frame.</p>
          </>}
        </fieldset>
      </Section>
    </form>}
    {noticeArea && warnings.length > 0 && createPortal(<div className="property-warning" role="alert">
      <strong>Change not applied</strong>
      {warnings.map(([group, message]) => <p key={group}>{group}: {message}</p>)}
    </div>, noticeArea)}
    {error && <p role="alert" className="error">{error}</p>}
    <p className="muted">Between-clip transitions are not available yet.</p>
  </>;
}

export function ClipProperties(props: Props) {
  const [noticeArea, setNoticeArea] = useState<HTMLDivElement | null>(null);
  const found = props.selectedClipId ? findClip(props.project, props.selectedClipId) : undefined;
  const asset = found && props.project.assets.find((item) => item.id === found.clip.assetId);
  const [openSections, setOpenSections] = useState<{ clipId: string | null; open: ReadonlySet<string> }>(
    () => ({ clipId: props.selectedClipId, open: new Set() }));
  const open = openSections.clipId === props.selectedClipId ? openSections.open : new Set<string>();
  const sections: SectionState = {
    open,
    onToggle: (name, isOpen) => setOpenSections((previous) => {
      const next = new Set(previous.clipId === props.selectedClipId ? previous.open : []);
      if (isOpen) next.add(name); else next.delete(name);
      return { clipId: props.selectedClipId, open: next };
    }),
  };
  return <section className="pane clip-properties media-properties" aria-label="Clip properties">
    <div className="property-fields">
    <h2>Properties</h2>
    {found && asset ? <PropertiesForm {...props} {...found} asset={asset} sections={sections} noticeArea={noticeArea}
      key={JSON.stringify([found.clip, found.track.id, props.selectedZoomRangeId])} /> : <p className="placeholder">Select a timeline clip to edit its properties.</p>}
    {props.cropControls && found && asset && found.track.kind !== "audio" && <Section name="Crop" sections={sections}>
      <CropProperties key={found.clip.id} ref={props.cropEditor} onStatus={props.onCropStatus} project={props.project} selectedClipId={props.selectedClipId}
        controls={props.cropControls} disabledReason={props.disabledReason} />
    </Section>}
    </div>
    <div className="property-notices" ref={setNoticeArea} />
  </section>;
}
