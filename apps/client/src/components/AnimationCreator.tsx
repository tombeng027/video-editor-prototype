import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ANIMATION_CATALOG, animatedTransform, ClipAnimationsSchema, complementaryAt, COMPLEMENTARY_SHAKE_FRACTION,
  COMPLEMENTARY_TINT_AMOUNT, CREATOR_EFFECT_FRAMES, TOKEN_HEADER, type ClipAnimations, type ComplementaryExperiment,
  type CreatorDesign, type CreatorLayout } from "@ve/schema";
import { clipDuration, formatTimecode } from "@ve/timeline-core";
import type { EngineConfig } from "../engine.js";
import { CREATOR_LAYOUTS, type CreatorRegion } from "../creatorLayout.js";
import { Modal } from "./Modal.js";
import { CreatorClipSnapshot, type CreatorClipSelection } from "./CreatorClipSnapshot.js";
import { AnimationLibraryPanel } from "./AnimationLibrary.js";
import { RangeBar } from "./RangeBar.js";

const FPS = 30;
const FRAMES = 90;

function SamplePicture({ region }: { region: CreatorRegion }) {
  return <svg viewBox={`${region.x * 400} ${region.y * 225} ${region.width * 400} ${region.height * 225}`}
    preserveAspectRatio="none" aria-hidden="true">
    <rect width="400" height="225" fill="#a5d7ed" />
    <circle cx="298" cy="54" r="29" fill="#f7cf71" />
    <path d="M0 166 L96 70 L191 166 L264 99 L400 190 V225 H0 Z" fill="#547d89" />
    <path d="M0 190 Q97 145 197 190 T400 181 V225 H0 Z" fill="#47795f" />
    <path d="M0 211 Q120 177 230 211 T400 201 V225 H0 Z" fill="#285943" />
    <text x="20" y="34" fill="#25364b" fontSize="19" fontWeight="bold">SAMPLE PREVIEW</text>
  </svg>;
}

function ExperimentPicture({ region }: { region: CreatorRegion }) {
  return <svg viewBox={`${region.x * 400} ${region.y * 225} ${region.width * 400} ${region.height * 225}`}
    preserveAspectRatio="none" aria-hidden="true">
    <rect x="40" y="22.5" width="320" height="180" fill="#a5d7ed" />
    <rect x="200" y="67.5" width="120" height="90" fill="#547d89" />
  </svg>;
}

const emptyExperiment = (): ComplementaryExperiment => ({ entrance: {}, exit: {} });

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

export function AnimationCreator({ config, onClose, clipPreview, showTransparencyPrototype = false }: {
  config: EngineConfig; onClose: () => void; clipPreview?: CreatorClipSelection; showTransparencyPrototype?: boolean;
}) {
  const [selection] = useState(() => {
    if (!clipPreview) return undefined;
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
  const [frame, setFrame] = useState(0);
  const frameRef = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [draftDirty, setDraftDirty] = useState(false);
  const [libraryBusy, setLibraryBusy] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [pendingLayout, setPendingLayout] = useState<CreatorLayout | null>(null);
  const [experiment, setExperiment] = useState(false);
  const [complements, setComplements] = useState<ComplementaryExperiment[]>([emptyExperiment()]);
  const [exportingSample, setExportingSample] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const sampleAbort = useRef<AbortController | null>(null);
  const pictureBeforeExperiment = useRef<"sample" | "clip">("sample");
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

  const updateFrame = (next: number) => {
    frameRef.current = next;
    setFrame(next);
  };

  useEffect(() => {
    if (!playing) return;
    let request = 0;
    let started: number | null = null;
    const startFrame = frameRef.current;
    const tick = (now: number) => {
      if (started === null) started = now;
      const next = Math.min(FRAMES - 1, startFrame + Math.floor((now - started) * FPS / 1000));
      updateFrame(next);
      if (next === FRAMES - 1) setPlaying(false);
      else request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [playing]);

  const applyLayout = (value: CreatorLayout) => {
    setLayout(value);
    setSelected(0);
    setAnimations(CREATOR_LAYOUTS[value].map(() => ({})));
    setComplements(CREATOR_LAYOUTS[value].map(emptyExperiment));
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

  const selectAnimation = (phase: "entrance" | "exit", value: string) => {
    const current = animations[selected] ?? {};
    const candidate = { ...current, [phase]: value === "none" ? undefined : { id: value, version: 1, durationFrames: CREATOR_EFFECT_FRAMES } };
    const parsed = ClipAnimationsSchema.safeParse(candidate);
    if (!parsed.success) {
      setError("Choose an animation from the listed options.");
      return;
    }
    setAnimations((previous) => previous.map((item, index) => index === selected ? parsed.data : item));
    setError(null);
  };

  const loadDesign = (design: CreatorDesign) => {
    setLayout(design.layout);
    setAnimations(design.regions);
    setComplements(CREATOR_LAYOUTS[design.layout].map(emptyExperiment));
    setSelected(0);
    setError(null);
    setPlaying(false);
    updateFrame(0);
  };
  const requestClose = () => {
    if (libraryBusy) return;
    if (draftDirty) setConfirmClose(true);
    else onClose();
  };

  const updateComplement = (phase: "entrance" | "exit", kind: "shake" | "tint", value: number) => {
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

  return <Modal label="Animation creator" dismissible onClose={requestClose}>
    <div className="animation-creator">
      <header className="animation-creator-header">
        <div><h1>Animation creator</h1><p>Design and preview prototype</p></div>
        <button onClick={requestClose} disabled={libraryBusy}>Close animation creator</button>
      </header>
      <p>Divide the picture, select a region, and choose its entrance and exit animations.
        Regions can move across the frame. Designs are never applied to your project.</p>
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
        <div>
          <label htmlFor="animation-picture">Preview picture</label>
          <select id="animation-picture" value={picture} onChange={(event) => {
            if (event.target.value !== "sample" && event.target.value !== "clip") return;
            setPlaying(false);
            updateFrame(0);
            setPicture(event.target.value);
            if (event.target.value === "clip") retryClip(false);
          }} disabled={experiment}>
            <option value="sample">Built-in sample</option>
            <option value="clip" disabled={!selection}>Selected clip (still frame)</option>
          </select>
          {showTransparencyPrototype && <label className="creator-transparency-toggle">
            <input type="checkbox" checked={experiment} onChange={(event) => {
              setExperiment(event.target.checked);
              if (event.target.checked) {
                pictureBeforeExperiment.current = picture;
                setPicture("sample");
              } else {
                setPicture(pictureBeforeExperiment.current);
                if (pictureBeforeExperiment.current === "clip" && !snapshot) retryClip(original);
              }
              setPlaying(false);
              updateFrame(0);
            }} />
            Complementary animation experiment
          </label>}
          {experiment && <p className="muted">Synthetic sample only. Shake and tint are temporary and are not saved or applied to projects or designs.</p>}
          {!selection && <p className="muted">Select a video or image clip and reopen the creator to preview it.</p>}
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
            Checkerboard represents transparency, not other project layers. This is a still-frame preview only;
            effects cannot be applied or exported.
          </p>}
          <label htmlFor="animation-layout">Picture layout</label>
          <select id="animation-layout" value={layout} onChange={(event) => selectLayout(event.target.value)}>
            <option value="whole">Whole picture</option>
            <option value="vertical">Two vertical halves</option>
            <option value="horizontal">Two horizontal halves</option>
            <option value="quarters">Four quarters</option>
          </select>
          <p className="muted">Changing the layout resets your choices.</p>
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
          <div className={`animation-sample${picture === "clip" && transparent ? " animation-sample-transparent" : ""}`}
            role="group" aria-label={picture === "clip" ? "Selected clip animation preview" : "Sample animation preview"}
            style={{ aspectRatio: picture === "clip" && selection ? `${selection.project.settings.width} / ${selection.project.settings.height}` : "16 / 9" }}>
            {regions.map((region, index) => {
              const base = { x: region.x + region.width / 2, y: region.y + region.height / 2, scale: 1, opacity: 1 };
              const transformed = animatedTransform(animations[index], FRAMES, frame, base);
              const complementary = experiment
                ? complementaryAt(animations[index] ?? {}, FRAMES, frame, complements[index] ?? emptyExperiment())
                : { shakeX: 0, shakeY: 0, tint: 0 };
              const tint = complementary.tint * COMPLEMENTARY_TINT_AMOUNT;
              return <div key={index} className="animation-sample-piece" style={{
                left: `${region.x * 100}%`, top: `${region.y * 100}%`, width: `${region.width * 100}%`, height: `${region.height * 100}%`,
                opacity: transformed.opacity,
                transform: `translate(${(transformed.x - base.x + complementary.shakeX * COMPLEMENTARY_SHAKE_FRACTION) / region.width * 100}%, ${(transformed.y - base.y + complementary.shakeY * COMPLEMENTARY_SHAKE_FRACTION * 16 / 9) / region.height * 100}%) scale(${transformed.scale})`,
                filter: tint ? `url(#creator-experiment-tint-${index})` : undefined,
              }}>{experiment && <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute", width: 0, height: 0 }}>
                  <filter id={`creator-experiment-tint-${index}`} colorInterpolationFilters="sRGB">
                    <feColorMatrix type="matrix" values={`${1 - tint} 0 0 0 ${tint} 0 ${1 - tint} 0 0 0 0 0 ${1 - tint} 0 0 0 0 0 1 0`} />
                  </filter>
                </svg>}{experiment ? <ExperimentPicture region={region} /> : picture === "sample" ? <SamplePicture region={region} /> : snapshot &&
                <ClipRegion snapshot={snapshot} region={region} onError={showLoadError} />}</div>;
            })}
            {regions.map((region, index) => <button key={index} type="button" className="animation-region"
              aria-label={`Select region ${index + 1}`} aria-pressed={selected === index}
              onClick={() => setSelected(index)} style={{
                left: `${region.x * 100}%`, top: `${region.y * 100}%`, width: `${region.width * 100}%`, height: `${region.height * 100}%`,
              }}><span>{index + 1}</span></button>)}
          </div>
          <div className="animation-preview-controls">
            <button type="button" className="primary" disabled={picture === "clip" && !snapshot} onClick={() => {
              if (!playing && frameRef.current === FRAMES - 1) updateFrame(0);
              setPlaying(!playing);
            }}>{playing ? "Pause preview" : "Play preview"}</button>
            <button type="button" onClick={() => { setPlaying(false); updateFrame(0); }}>Restart preview</button>
            <span aria-live="off">{(frame / FPS).toFixed(1)} / 3.0 s</span>
          </div>
        </div>
        <section className="animation-region-settings" aria-label={`Region ${selected + 1} animations`}>
          <h2>Region {selected + 1}</h2>
          {(["entrance", "exit"] as const).map((phase) => <div key={phase}>
            <label htmlFor={`creator-${phase}`}>{phase === "entrance" ? "Entrance" : "Exit"}</label>
            <select id={`creator-${phase}`} value={animations[selected]?.[phase]?.id ?? "none"}
              onChange={(event) => selectAnimation(phase, event.target.value)}>
              <option value="none">None</option>
              {ANIMATION_CATALOG.filter((item) => item.phase === phase).map((item) =>
                <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </div>)}
          <p>Each selected effect lasts 0.5 seconds in this three-second preview.</p>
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
      </div>
      <AnimationLibraryPanel config={config} layout={layout} regions={animations} onLoad={loadDesign}
        onDirtyChange={setDraftDirty} onBusyChange={setLibraryBusy} />
    </div>
  </Modal>;
}
