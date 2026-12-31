import { configuredSettings, MotionControls, optionId, readMotion } from "./MotionControls.js";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ANIMATION_CATALOG, CLIP_ANIMATION_OPTIONS, ClipAnimationsSchema, phaseEffects, prepareRegionEffects,
  CREATOR_EFFECT_FRAMES, TOKEN_HEADER, type ClipAnimations, type RegionEffects,
  type CreatorDesign, type CreatorLayout } from "@ve/schema";
import { Undo2, Redo2, SkipBack, SkipForward, RotateCcw, Eye, X } from "lucide-react";
import { clipDuration, formatTimecode } from "@ve/timeline-core";
import type { EngineConfig } from "../engine.js";
import { CREATOR_LAYOUTS, type CreatorRegion } from "../creatorLayout.js";
import { Modal } from "./Modal.js";
import { CreatorClipSnapshot, type CreatorClipSelection } from "./CreatorClipSnapshot.js";
import { AnimatedPiece, SamplePicture } from "./AnimationSample.js";
import { AnimationLibraryPanel } from "./AnimationLibrary.js";
import { RangeBar } from "./RangeBar.js";

import { useMotionSample, SAMPLE_FPS as FPS, SAMPLE_FRAMES as FRAMES } from "./useMotionSample.js";

function ExperimentPicture({ region }: { region: CreatorRegion }) {
  return <svg viewBox={`${region.x * 400} ${region.y * 225} ${region.width * 400} ${region.height * 225}`}
    preserveAspectRatio="none" aria-hidden="true">
    <rect x="40" y="22.5" width="320" height="180" fill="#a5d7ed" />
    <rect x="200" y="67.5" width="120" height="90" fill="#547d89" />
  </svg>;
}

const emptyEffects = (): RegionEffects => ({ entrance: {}, exit: {} });

function ClipRegion({ snapshot, region, onError }: { snapshot: HTMLCanvasElement; region: CreatorRegion; onError: (message: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const left = Math.round(region.x * snapshot.width), top = Math.round(region.y * snapshot.height);
  const width = Math.round((region.x + region.width) * snapshot.width) - left;
  const height = Math.round((region.y + region.height) * snapshot.height) - top;
  useLayoutEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) {
      onError("This browser could not create the region preview. Choose the sample or check browser graphics support.");
      return;
    }
    try { context.drawImage(snapshot, left, top, width, height, 0, 0, width, height); }
    catch { onError("The clip regions could not be drawn. Retry or choose the sample."); }
  }, [snapshot, left, top, width, height, onError]);
  return <canvas ref={canvas} width={width} height={height} aria-hidden="true" />;
}

export function AnimationCreator({ config, onClose, clipPreview, experiment = false, showTransparencyPrototype = false }: {
  config: EngineConfig; onClose: () => void; clipPreview?: CreatorClipSelection; experiment?: boolean; showTransparencyPrototype?: boolean;
}) {
  const [selection] = useState(() => {
    if (experiment || !clipPreview) return undefined;
    const { clip, frame } = clipPreview;
    return { ...clipPreview, frame: frame >= clip.timelineStart && frame < clip.timelineStart + clipDuration(clip) ? frame : clip.timelineStart };
  });
  const [picture, setPicture] = useState<"sample" | "clip">(() => selection ? "clip" : "sample");
  const [snapshot, setSnapshot] = useState<HTMLCanvasElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(() =>
    selection?.offline ? "The selected clip is offline. Restore its media or choose the sample." : null);
  const [attempt, setAttempt] = useState(0);
  const [original, setOriginal] = useState(false);
  const [transparent, setTransparent] = useState(false);
  const [layout, setLayout] = useState<CreatorLayout>("whole");
  const [selected, setSelected] = useState(0);
  const [animations, setAnimations] = useState<ClipAnimations[]>([{}]);
  const [error, setError] = useState<string | null>(null);
  const { frame, playing, setPlaying, loop, setLoop, rate, setRate, updateFrame, replayEntrance, seek, toggle } = useMotionSample();
  const [guides, setGuides] = useState(true);
  const [drawer, setDrawer] = useState<"library" | "properties" | null>(null);
  const [peek, setPeek] = useState(false);
  const [draftName, setDraftName] = useState("");
  const opener = useRef<HTMLButtonElement | null>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const closeDrawer = () => {
    setPeek(false);
    setDrawer(null);
    opener.current?.focus();
  };
  const toggleDrawer = (side: "library" | "properties", trigger: HTMLButtonElement) => {
    if (drawer === side) { closeDrawer(); return; }
    opener.current = trigger;
    setPeek(false);
    setDrawer(side);
  };
  useLayoutEffect(() => {
    if (drawer) workspace.current?.querySelector<HTMLButtonElement>(`.motion-${drawer} .motion-dismiss`)?.focus();
  }, [drawer]);
  const [draftDirty, setDraftDirty] = useState(false);
  const [libraryBusy, setLibraryBusy] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [pendingLayout, setPendingLayout] = useState<CreatorLayout | null>(null);
  const [complements, setComplements] = useState<RegionEffects[]>([emptyEffects()]);
  const [exportingSample, setExportingSample] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const sampleAbort = useRef<AbortController | null>(null);
  useEffect(() => () => sampleAbort.current?.abort(), []);
  const regions = CREATOR_LAYOUTS[layout];
  const showLoadError = useCallback((message: string) => { setPlaying(false); setSnapshot(null); setLoadError(message); }, []);
  const showSnapshot = useCallback((canvas: HTMLCanvasElement) => { setLoadError(null); setSnapshot(canvas); }, []);
  const retryClip = (useOriginal: boolean) => {
    setSnapshot(null);
    setLoadError(selection?.offline ? "The selected clip is offline. Restore its media or choose the sample." : null);
    setOriginal(useOriginal);
    setAttempt((value) => value + 1);
  };

  // Only design edits enter this history. Library loads start a new draft.
  const current = { layout, animations, selected, complements };
  const [past, setPast] = useState<typeof current[]>([]);
  const [future, setFuture] = useState<typeof current[]>([]);
  const remember = () => {
    setPast(previous => [...previous.slice(-99), current]);
    setFuture([]);
  };
  const sliderHistory = useRef<boolean | null>(null);
  const changeRegions = (next: ClipAnimations[], effects = complements) => {
    if (JSON.stringify(next) === JSON.stringify(animations) && JSON.stringify(effects) === JSON.stringify(complements)) return;
    setComplements(effects);
    if (!sliderHistory.current) remember();
    if (sliderHistory.current !== null) sliderHistory.current = true;
    setAnimations(next);
    setError(null);
  };
  const restore = (undo: boolean) => {
    const source = undo ? past : future;
    const entry = source.at(-1);
    if (!entry) return;
    (undo ? setPast : setFuture)(source.slice(0, -1));
    (undo ? setFuture : setPast)(previous => [...previous, current]);
    setComplements(entry.complements);
    setLayout(entry.layout);
    setAnimations(entry.animations);
    setSelected(entry.selected);
    setPlaying(false);
    setError(null);
  };

  const applyLayout = (value: CreatorLayout) => {
    remember();
    setLayout(value);
    setSelected(0);
    setAnimations(CREATOR_LAYOUTS[value].map(() => ({})));
    setComplements(CREATOR_LAYOUTS[value].map(emptyEffects));
    setError(null);
    setPendingLayout(null);
    setPlaying(false);
    updateFrame(0);
  };

  const selectLayout = (value: string) => {
    if (value !== "whole" && value !== "vertical" && value !== "horizontal" && value !== "quarters") {
      setError("Choose a listed layout.");
      return;
    }
    if (value === layout) return;
    if (animations.some((animation) => animation.entrance || animation.exit)) setPendingLayout(value);
    else applyLayout(value);
  };

  const selectAnimation = (phase: "entrance" | "exit", value: string, settings?: object) => {
    const current = animations[selected] ?? {};
    const defaults = experiment ? { id: value, version: 1 } : value === "entrance.bounce"
      ? { id: value, version: 1, heightPercent: 20, bounciness: 50 } : configuredSettings(value, readMotion(undefined));
    const candidate = { ...current, [phase]: value === "none" ? undefined : { ...(settings ?? defaults), durationFrames: CREATOR_EFFECT_FRAMES } };
    const parsed = ClipAnimationsSchema.safeParse(candidate);
    if (!parsed.success) {
      setError("Choose an animation from the listed options.");
      return;
    }
    changeRegions(animations.map((item, index) => index === selected ? parsed.data : item),
      value === "none" ? complements.map((item, index) => index === selected ? { ...item, [phase]: {} } : item) : complements);
    setError(null);
  };

  const loadDesign = (design: CreatorDesign) => {
    setPast([]);
    setFuture([]);
    setLayout(design.layout);
    setAnimations(design.regions.map(({ entrance, exit }) => ({ entrance, exit })));
    setComplements(design.regions.map(region => experiment ? emptyEffects() : region.effects ?? emptyEffects()));
    setSelected(0);
    setError(null);
    setPlaying(false);
    // A saved fade or slide can hide the entire source at frame zero.
    // Show the hold pose until Play, but honor any explicit seek first.
    const hasEntrance = design.regions.some(region => region.entrance);
    updateFrame(hasEntrance ? CREATOR_EFFECT_FRAMES : 0);
    replayEntrance.current = hasEntrance;
  };
  const requestClose = () => {
    if (drawer && opener.current?.offsetWidth) { closeDrawer(); return; }
    onCloseRequest();
  };
  const onCloseRequest = () => {
    if (libraryBusy) return;
    if (draftDirty) setConfirmClose(true);
    else onClose();
  };

  const updateComplement = (phase: "entrance" | "exit", kind: "shake" | "tint", value: number) => {
    if (!experiment) remember();
    setComplements((previous) => previous.map((item, index) => index === selected
      ? { ...item, [phase]: { ...item[phase], [kind]: value || undefined } } : item));
    setSampleError(null);
  };

  const exportSample = async () => {
    if (sampleAbort.current) return;
    const controller = new AbortController();
    sampleAbort.current = controller;
    setExportingSample(true);
    setSampleError(null);
    try {
      const response = await fetch(`${config.url}/experiments/complementary-sample`, {
        method: "POST",
        headers: { "content-type": "application/json", [TOKEN_HEADER]: config.token },
        body: JSON.stringify({ layout, animations, effects: complements }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Synthetic export failed (HTTP ${response.status}). Check the engine and retry.`);
      const blob = await response.blob();
      if (!blob.size || !blob.type.startsWith("video/mp4")) throw new Error("The engine returned an invalid synthetic export.");
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement("a");
        link.href = url;
        link.download = "complementary-animation-sample.mp4";
        link.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (cause) {
      if (!controller.signal.aborted) setSampleError(cause instanceof Error ? cause.message : "Synthetic export failed. Check the engine and retry.");
    } finally {
      if (sampleAbort.current === controller) sampleAbort.current = null;
      if (!controller.signal.aborted) setExportingSample(false);
    }
  };

  const ratio = picture === "clip" && selection ? selection.project.settings.width / selection.project.settings.height : 16 / 9;
  const samples = useMemo(() => regions.map((region, index) =>
    prepareRegionEffects({ animations: animations[index] ?? {}, effects: complements[index] }, FRAMES, region, ratio)
  ), [regions, animations, complements, ratio]);
  const designRegions = useMemo(() => animations.map((animation, index) => {
    const effects = complements[index];
    if (experiment || (!phaseEffects(effects, "entrance") && !phaseEffects(effects, "exit"))) return animation;
    // Match schema key order even if Tint was added before Shake.
    const ordered = (phase: RegionEffects["entrance"]) => ({ shake: phase.shake, tint: phase.tint });
    return { ...animation, effects: { entrance: ordered(effects!.entrance), exit: ordered(effects!.exit) } };
  }), [animations, complements, experiment]);

  return <Modal label="Motion Lab" dismissible onClose={requestClose}>
    <div className="animation-creator" ref={workspace} data-drawer={drawer}>
      <header className="animation-creator-header">
        <h1>Motion Lab</h1>
        <div className="motion-title"><strong>{draftName || "Untitled design"}</strong>
          <small>{libraryBusy ? "Library busy" : draftDirty ? "Unsaved changes" : "No unsaved changes"}</small></div>
        <button disabled={!past.length || libraryBusy} aria-label="Undo design edit" data-hint="Undo design edit" onClick={() => restore(true)}><Undo2 size={16} /></button>
        <button disabled={!future.length || libraryBusy} aria-label="Redo design edit" data-hint="Redo design edit" onClick={() => restore(false)}><Redo2 size={16} /></button>
        <button className="motion-library-toggle" aria-expanded={drawer === "library"} onClick={e => toggleDrawer("library", e.currentTarget)}>Library</button>
        <button className="motion-properties-toggle" aria-expanded={drawer === "properties"} onClick={e => toggleDrawer("properties", e.currentTarget)}>Properties</button>
        <button data-modal-initial-focus aria-label="Close Motion Lab" data-hint="Close Motion Lab" onClick={onCloseRequest} disabled={libraryBusy}><X size={17} /></button>
      </header>
      {confirmClose && <Modal label="Discard unsaved changes" dismissible onClose={() => setConfirmClose(false)}>
        <div className="creator-discard-dialog">
          <h2>Discard unsaved changes?</h2>
          <p>Your unsaved design changes will be lost if you close the creator.</p>
          <div className="actions">
            <button type="button" data-modal-initial-focus onClick={() => setConfirmClose(false)}>Keep editing</button>
            <button type="button" className="discard-action" onClick={onClose}>Discard changes and close</button>
          </div>
        </div>
      </Modal>}
      {pendingLayout && <Modal label="Change picture layout" dismissible onClose={() => setPendingLayout(null)}>
        <div className="creator-discard-dialog">
          <h2>Change picture layout?</h2>
          <p>Changing the layout clears the current region animations. Saved designs will not be changed.</p>
          <div className="actions">
            <button type="button" data-modal-initial-focus onClick={() => setPendingLayout(null)}>Keep current layout</button>
            <button type="button" className="discard-action" onClick={() => applyLayout(pendingLayout)}>Clear choices and change layout</button>
          </div>
        </div>
      </Modal>}
      <div className="animation-creator-layout">
        <div className="motion-library">
          <button className="motion-dismiss" onClick={closeDrawer}>Close library</button>
          <AnimationLibraryPanel onReview={() => setPlaying(false)} synthetic={experiment} config={config} layout={layout} regions={designRegions} onLoad={loadDesign}
            onNameChange={setDraftName} onDirtyChange={setDraftDirty} onBusyChange={setLibraryBusy} />
        </div>
        <div className="motion-center">
          <div className="motion-source">
          {(selection || experiment) && <><label htmlFor="animation-picture">Preview picture</label>
          <select id="animation-picture" value={picture} onChange={(event) => {
            if (event.target.value !== "sample" && event.target.value !== "clip") return;
            setPlaying(false);
            updateFrame(0);
            setPicture(event.target.value);
            if (event.target.value === "clip") retryClip(false);
          }} disabled={experiment}>
            <option value="sample">Built-in sample</option>
            <option value="clip" disabled={!selection}>Selected clip (still frame)</option>
          </select></>}
          {experiment && <p className="muted">Synthetic sample only. Shake and tint are temporary and are not saved or applied to projects or designs.</p>}
          {!experiment && !selection && <p className="muted">Built-in sample · 3 seconds. Preview saved designs on a clip in Properties → Animations.</p>}
          {picture === "clip" && selection && <p className="muted">
            {selection.asset.name}: still at {formatTimecode(selection.frame, selection.project.settings.fps)}
            {clipPreview && selection.frame !== clipPreview.frame ? " (clip start; playhead was outside the clip)" : ""}.
            Saved clip edits are shown {transparent ? "over a transparency checkerboard" : "over black"}; other layers and audio are not included.
          </p>}
          {picture === "clip" && selection && showTransparencyPrototype && <label className="creator-transparency-toggle">
            <input type="checkbox" checked={transparent} onChange={(event) => {
              setTransparent(event.target.checked);
              setPlaying(false);
              updateFrame(0);
              retryClip(original);
            }} />
            Preview transparent regions (experiment)
          </label>}
          {picture === "clip" && transparent && <p className="muted">
            The checkerboard shows transparency in this still frame. It stays out of saved designs and exports.
          </p>}
          {picture === "clip" && selection && !snapshot && !loadError && <>
            <p role="status">Loading the selected clip frame...</p>
            <CreatorClipSnapshot key={`${attempt}:${original}:${transparent}`} selection={selection} original={original} transparent={transparent}
              onReady={showSnapshot} onError={showLoadError} />
          </>}
          {picture === "clip" && loadError && <div role="alert" className="error">
            <p>{loadError}</p>
            {!selection?.offline && <button type="button" onClick={() => retryClip(original)}>Retry clip frame</button>}
            {!selection?.offline && selection?.asset.kind === "video" && selection.asset.proxyPath && !original &&
              <button type="button" onClick={() => retryClip(true)}>Try original source</button>}
          </div>}
          </div>
          <div className="motion-stage">
          <div className={`animation-sample${picture === "clip" && transparent ? " animation-sample-transparent" : ""}`}
            role="group" aria-label={picture === "clip" ? "Selected clip animation preview" : "Sample animation preview"}
            style={{ aspectRatio: ratio, width: `min(100cqw, ${ratio * 100}cqh)` }}>
            {regions.map((region, index) => {
              return <AnimatedPiece key={index} region={region} frame={frame} sample={samples[index]!.sample} experiment={experiment}>
                {experiment ? <ExperimentPicture region={region} /> : picture === "sample" ? <SamplePicture region={region} /> : snapshot &&
                  <ClipRegion snapshot={snapshot} region={region} onError={showLoadError} />}
              </AnimatedPiece>;
            })}
            {guides && regions.map((region, index) => <button key={index} type="button" className="animation-region"
              aria-label={`Select region ${index + 1}`} aria-pressed={selected === index}
              onClick={() => setSelected(index)} style={{
                left: `${region.x * 100}%`, top: `${region.y * 100}%`, width: `${region.width * 100}%`, height: `${region.height * 100}%`,
              }}><span>{index + 1}</span></button>)}
          </div>
          </div>
        </div>
        <section className="animation-region-settings motion-properties" data-peek={peek} aria-label={`Region ${selected + 1} animations`}>
          <div className="motion-drawer-tools">
            <button className="motion-dismiss" onClick={closeDrawer}>Close properties</button>
            <button onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setPeek(true); }}
              onLostPointerCapture={() => setPeek(false)} onBlur={() => setPeek(false)}
              onKeyDown={e => { if (e.key === " " || e.key === "Enter") setPeek(true); }}
              onKeyUp={() => setPeek(false)}>Hold to peek</button>
          </div>
          <label htmlFor="animation-layout">Picture layout</label>
          <select id="animation-layout" value={layout} onChange={(event) => selectLayout(event.target.value)}>
            <option value="whole">Whole picture</option>
            <option value="vertical">Two vertical halves</option>
            <option value="horizontal">Two horizontal halves</option>
            <option value="quarters">Four quarters</option>
          </select>
          <p className="muted">Changing the layout resets your choices.</p>
          <h2>Region {selected + 1}</h2>
          <div className="motion-regions">{regions.map((_, i) =>
            <button key={i} aria-pressed={selected === i} onClick={() => setSelected(i)}>{i + 1}</button>)}</div>
          {(["entrance", "exit"] as const).map((phase) => <div key={phase}
            onPointerDownCapture={({ target, pointerId }) => {
              if (!experiment && target instanceof HTMLInputElement && target.type === "range") {
                target.setPointerCapture?.(pointerId);
                sliderHistory.current = false;
              }
            }}
            onPointerUp={() => { sliderHistory.current = null; }}
            onLostPointerCapture={() => { sliderHistory.current = null; }}
            onPointerCancel={() => { sliderHistory.current = null; }}>
            <label htmlFor={`creator-${phase}`}>{phase === "entrance" ? "Entrance" : "Exit"}</label>
            <select id={`creator-${phase}`} value={experiment ? animations[selected]?.[phase]?.id ?? "none" : optionId(animations[selected]?.[phase])}
              onChange={(event) => selectAnimation(phase, event.target.value)}>
              <option value="none">None</option>
              {(experiment ? ANIMATION_CATALOG : CLIP_ANIMATION_OPTIONS).filter((item) => item.phase === phase).map((item) =>
                <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            {!experiment && (() => {
              const item = animations[selected]?.[phase];
              if (!item) return null;
              if (item.id === "entrance.bounce") return (["heightPercent", "bounciness"] as const).map(key => {
                const label = key === "heightPercent" ? "Drop height" : "Bounciness";
                return <label key={key}>{label} {item[key]}%
                  <input type="range" aria-label={label} min={0} max={key === "heightPercent" ? 40 : 100}
                    value={item[key]} onChange={e => selectAnimation(phase, item.id, { ...item, [key]: Number(e.target.value) })} />
                </label>;
              });
              const id = optionId(item);
              return <MotionControls id={id} phase={phase} values={readMotion(item)}
                onChange={next => selectAnimation(phase, id, configuredSettings(id, next, item))} />;
            })()}
          </div>)}
          {!experiment && (animations[selected]?.entrance || animations[selected]?.exit) &&
            <section className="motion-effects" aria-label="Preview effects">
              <strong>Effects</strong>
              <small>Duration is a percentage of the entrance or exit.</small>
              <select aria-label="Add effect" value="" onChange={event => {
                const [phase, kind] = event.target.value.split(".");
                if ((phase === "entrance" || phase === "exit") && (kind === "shake" || kind === "tint")) {
                  updateComplement(phase, kind, 100);
                }
              }}>
                <option disabled value="">+ Add effect</option>
                {(["entrance", "exit"] as const).map(phase => animations[selected]?.[phase] &&
                  <optgroup key={phase} label={phase === "entrance" ? "Entrance" : "Exit"}>
                    {(["shake", "tint"] as const).map(kind =>
                      <option key={kind} value={phase + "." + kind} disabled={!!complements[selected]?.[phase][kind]}>
                        {kind === "shake" ? "Shake" : "Tint"}
                      </option>)}
                  </optgroup>)}
              </select>
              {(["entrance", "exit"] as const).flatMap(phase => (["shake", "tint"] as const).map(kind => {
                const value = complements[selected]?.[phase][kind];
                if (!value) return null;
                const label = (kind === "shake" ? "Shake" : "Tint") + " · " + phase;
                return <div key={phase + kind}>
                  <span>{label}</span>
                  <select aria-label={label + " duration"} value={value} onChange={e => updateComplement(phase, kind, Number(e.target.value))}>
                    {[...new Set([25, 50, 75, 100, value])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n}%</option>)}
                  </select>
                  <button aria-label={"Remove " + label} data-hint={"Remove " + label} onClick={() => updateComplement(phase, kind, 0)}><X size={14} /></button>
                </div>;
              }))}
            </section>}
          <div className="motion-regions">
            <button disabled={regions.length === 1} onClick={() => changeRegions(animations.map(() => animations[selected]!), complements.map(() => complements[selected]!))}>Copy to all</button>
            <button onClick={() => changeRegions(animations.map((v, i) => i === selected ? {} : v), complements.map((v, i) => i === selected ? emptyEffects() : v))}>Reset region</button>
          </div>
          <p className="muted">Each entrance and exit lasts 0.5 seconds in this three-second preview. Set clip timing in Properties.</p>
          {experiment && showTransparencyPrototype && <fieldset>
            <legend>Complementary effects (experiment)</legend>
            <p>Each half represents its phase. Drag handles or use arrow keys; 0% turns an effect off.</p>
            {(["shake", "tint"] as const).map((kind) => {
              const entrance = complements[selected]?.entrance[kind] ?? 0;
              const exit = complements[selected]?.exit[kind] ?? 0;
              const hasEntrance = Boolean(animations[selected]?.entrance);
              const hasExit = Boolean(animations[selected]?.exit);
              const label = kind === "shake" ? "Shake" : "Tint";
              return <div key={kind} className="complementary-timing" role="group" aria-label={`${label} timing`}>
                <strong>{label}</strong>
                <RangeBar min={0} max={200} reverseEnd
                  disabled={!hasEntrance && !hasExit}
                  start={hasEntrance ? { label: `Entrance ${kind} (% of phase)`, value: entrance, max: 100,
                    valueText: `${entrance}% of entrance phase`,
                    onChange: (value) => updateComplement("entrance", kind, value) } : undefined}
                  end={hasExit ? { label: `Exit ${kind} (% of phase)`, value: exit, max: 100,
                    valueText: `${exit}% of exit phase`,
                    onChange: (value) => updateComplement("exit", kind, value) } : undefined}
                  fills={[[0, hasEntrance ? entrance : 0], [200 - (hasExit ? exit : 0), 200]]} />
                <p className="muted range-bar-caption">
                  <span>Entrance: {hasEntrance ? `${entrance}%` : "unavailable"}</span>
                  <span>Exit: {hasExit ? `${exit}%` : "unavailable"}</span>
                </p>
              </div>;
            })}
            <button type="button" disabled={exportingSample} onClick={() => void exportSample()}>
              {exportingSample ? "Exporting synthetic sample…" : "Export synthetic sample"}
            </button>
            {sampleError && <p role="alert" className="error">{sampleError}</p>}
          </fieldset>}
          {error && <p role="alert" className="error">{error}</p>}
        </section>
        <div className="animation-preview-controls">
          <button aria-label="Previous preview frame" data-hint="Previous frame" disabled={frame === 0} onClick={() => seek(frame - 1)}><SkipBack size={16} /></button>
          <button type="button" className="primary" disabled={picture === "clip" && !snapshot} onClick={toggle}>{playing ? "Pause preview" : "Play preview"}</button>
          <button aria-label="Next preview frame" data-hint="Next frame" disabled={frame === FRAMES - 1} onClick={() => seek(frame + 1)}><SkipForward size={16} /></button>
          <button aria-label="Restart preview" data-hint="Restart preview" onClick={() => seek(0)}><RotateCcw size={16} /></button>
          <span aria-live="off">{(frame / FPS).toFixed(2)} / 3.00 s</span>
          <button aria-pressed={loop} onClick={() => setLoop(!loop)}>Loop</button>
          <select aria-label="Preview speed" value={rate} onChange={e => setRate(Number(e.target.value))}>
            {[0.5, 1, 2].map(speed => <option key={speed} value={speed}>{speed}×</option>)}
          </select>
          <button aria-pressed={guides} aria-label="Show region guides" data-hint="Show region guides" onClick={() => setGuides(!guides)}><Eye size={16} /></button>
          <div className="motion-rail"><span>In</span><span>Hold</span><span>Out</span>
            <input type="range" data-hint="Drag to pause and inspect a sample frame." aria-label="Preview frame" min={0} max={FRAMES - 1} value={frame} onChange={e => seek(Number(e.target.value))} />
          </div>
        </div>
      </div>
    </div>
  </Modal>;
}
