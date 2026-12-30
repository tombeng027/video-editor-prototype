import { describeMotion } from "./MotionControls.js";
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CREATOR_EFFECT_FRAMES, CREATOR_LAYOUTS, PRESET_READ_ERRORS, prepareRegionEffects,
  type AnimationLibrary, type CreatorDesign, type PresetCandidate, type PresetReadResult } from "@ve/schema";
import { useMotionSample, SAMPLE_FRAMES as frames } from "./useMotionSample.js";
import { AnimatedPiece, SamplePicture } from "./AnimationSample.js";
import { Modal } from "./Modal.js";

import type { EngineConfig } from "../engine.js";
import { confirmedImport, prepareImport, unchangedImportBase, type PendingImport } from "../presetImport.js";
import { getAnimationLibrary, writeAnimationLibrary } from "../projectApi.js";

type ReviewProps = {
  result: Promise<PresetReadResult>;
  library: AnimationLibrary;
  config: EngineConfig;
  pending: PendingImport | null;
  onPending: (pending: PendingImport | null) => void;
  onRefresh: (library: AnimationLibrary) => void;
  onClose: () => void;
  onOpen: (design: CreatorDesign) => void;
};
const layouts = { whole: "Whole picture", vertical: "Vertical halves", horizontal: "Horizontal halves", quarters: "Four quarters" };


function suggestedName(name: string, used: Set<string>) {
  if (!used.has(name.toLowerCase())) return name;
  for (let index = 2; ; index++) {
    const suffix = " (" + index + ")";
    const stem = name.slice(0, 80 - suffix.length).replace(/[\uD800-\uDBFF]$/, "").trimEnd();
    if (!used.has((stem + suffix).toLowerCase())) return stem + suffix;
  }
}

class PreviewBoundary extends Component<{ children: ReactNode; failed: () => void }> {
  state = { failed: false };
  componentDidCatch() { this.props.failed(); }
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <div role="alert">Could not render the sample. Your draft is unchanged.
      <button onClick={() => this.setState({ failed: false })}>Retry preview</button></div> : this.props.children;
  }
}

function Preview({ candidate, ready }: { candidate: PresetCandidate; ready: () => void }) {
  useEffect(ready, [ready]);
  const regions = CREATOR_LAYOUTS[candidate.layout];
  const parts = useMemo(() => candidate.regions.map(({ effects, ...animations }, i) =>
    prepareRegionEffects({ animations, effects }, frames, regions[i]!, 16 / 9)), [candidate, regions]);
  const { frame, playing, toggle, seek, loop, setLoop, rate, setRate } = useMotionSample(CREATOR_EFFECT_FRAMES);
  return <>
    <div className="animation-sample" role="img" aria-label="Preset sample">
      {regions.map((region, i) => <AnimatedPiece key={i} region={region} sample={parts[i]!.sample} frame={frame}>
        <SamplePicture region={region} />
      </AnimatedPiece>)}
    </div>
    <div className="row" style={{ flexWrap: "wrap" }}>
      <button aria-label="Previous sample frame" disabled={!frame} onClick={() => seek(frame - 1)}>‹</button>
      <button onClick={toggle}>{playing ? "Pause sample" : "Play sample"}</button>
      <button aria-label="Next sample frame" disabled={frame === frames - 1} onClick={() => seek(frame + 1)}>›</button>
      <button aria-label="Loop sample" aria-pressed={loop} onClick={() => setLoop(!loop)}>Loop</button>
      <select aria-label="Sample speed" value={rate} onChange={e => setRate(Number(e.target.value))}>
        {[0.5, 1, 2].map(speed => <option key={speed} value={speed}>{speed}×</option>)}
      </select>
      <input type="range" data-hint="Drag to pause and inspect a sample frame." aria-label="Sample frame" min={0} max={frames - 1} value={frame}
        onChange={e => seek(Number(e.target.value))} />
    </div>
  </>;
}

function Impact({ candidate, props, busy, setBusy }: {
  candidate: PresetCandidate; props: ReviewProps; busy: boolean; setBusy: (value: boolean) => void;
}) {
  const { config, library, pending, onRefresh, onPending, onOpen } = props;
  const used = new Set(library.designs.map(design => design.name.toLowerCase()));
  const [editedName, setEditedName] = useState(false);
  const [name, setName] = useState(() => pending?.design.name ?? suggestedName(candidate.name, used));
  const [ready, setReady] = useState(false);
  const readyPreview = useCallback(() => setReady(true), []);
  const [saved, setSaved] = useState<CreatorDesign | null>(null);
  const [error, setError] = useState("");
  const [reloadRequired, setReloadRequired] = useState(false);
  const [changed, setChanged] = useState<AnimationLibrary | null>(null);
  const [retry, setRetry] = useState(false);
  const lock = useRef(false);
  const count = library.designs.length;
  const valid = !!name.trim() && name.trim().length <= 80 && !used.has(name.trim().toLowerCase()) && count < 200;
  const finish = (next: AnimationLibrary, attempt: PendingImport) => {
    const match = confirmedImport(next, attempt);
    if (!match) return false;
    onRefresh(next);
    onPending(null);
    setSaved(match);
    return true;
  };

  const checkLibrary = async () => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setChanged(null);
    setRetry(false);
    try {
      const response = await getAnimationLibrary(config);
      if (!response.ok) {
        setError("Could not read the library. Check the connection and try again.");
        return;
      }
      const next = response.data;
      if (pending) {
        if (finish(next, pending)) return;
        const unchanged = unchangedImportBase(next, pending);
        setRetry(unchanged);
        if (next.revision > pending.operation.expectedRevision) setChanged(next);
        setError(unchanged ? "No change found. You can retry the same request without creating another entry."
          : "The library does not confirm this exact design. No new request was sent.");
        return;
      }
      onRefresh(next);
      setName(suggestedName((editedName && name.trim()) || candidate.name, new Set(next.designs.map(item => item.name.toLowerCase()))));
      setReloadRequired(false);
      setError("Library refreshed. Review the name and count before adding.");
    } catch {
      setError("Could not read the library. Check the connection and try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const submit = async () => {
    if (lock.current || !ready || saved || reloadRequired || (pending ? !retry : !valid)) return;
    let attempt: PendingImport | null;
    try { attempt = pending ?? prepareImport(library, candidate, name); }
    catch { setError("Cannot create import identifiers. No request was sent."); return; }
    if (!attempt) { setError("Check the design settings and name. No request was sent."); return; }
    lock.current = true;
    setBusy(true);
    setRetry(false);
    setError("");
    onPending(attempt);
    try {
      const response = await writeAnimationLibrary(config, attempt.operation);
      if (response.ok) {
        finish(response.data, attempt);
      } else if (!pending && ["ANIMATION_LIBRARY_CONFLICT", "ANIMATION_LIBRARY_BUSY",
        "ANIMATION_LIBRARY_LEGACY_LOCK", "ANIMATION_LIBRARY_RECOVERY_UNAVAILABLE", "INVALID_ANIMATION_LIBRARY"].includes(response.code)) {
        onPending(null);
        setReloadRequired(true);
        setError(response.message);
      }
    } catch {
      // A missing response cannot prove that the library was unchanged.
      // Keep the original operation for read-only reconciliation.
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  if (saved) return <>
    <p role="status">Added “{saved.name}” to the library. Your current draft is unchanged.</p>
    <button type="button" className="primary" onClick={() => onOpen(saved)}>Open design</button>
  </>;
  return <>
    <h3>{candidate.name} · {layouts[candidate.layout]}</h3>
    <PreviewBoundary failed={() => setReady(false)}><Preview candidate={candidate} ready={readyPreview} /></PreviewBoundary>
    <p className="muted">3-second sample with 0.5-second phases. Clip timing is set when applying a design.</p>
    <ol>{candidate.regions.map((region, index) => {
      const phases = (["entrance", "exit"] as const).flatMap(phase => {
        const motion = region[phase];
        if (!motion) return [];
        const effects = region.effects?.[phase];
        return [[phase === "entrance" ? "In" : "Out", describeMotion(motion),
          effects?.shake && "Shake " + effects.shake + "%", effects?.tint && "Tint " + effects.tint + "%"].filter(Boolean).join(" · ")];
      });
      return <li key={index}>{phases.join(" / ") || "No animation"}</li>;
    })}</ol>
    {pending ? <p role="status">{busy ? "Checking library update…" :
      "Save unconfirmed for “" + pending.design.name + "”. Check the library before trying again."}</p> :
      count >= 200 ? <p role="alert">Library full (200/200). Free a slot before importing.</p> : <>
        {used.has(candidate.name.toLowerCase()) && <p>That name is already in use. A new name is suggested.</p>}
        <label>Proposed library name<input maxLength={80} disabled={busy} value={name} onChange={e => { setEditedName(true); setName(e.target.value); }} /></label>
        <p role="status">{valid ? "Would add 1 design (" + count + " → " + (count + 1) + " of 200). No replacements or timeline edits."
          : "Choose a unique, non-empty name."}</p>
      </>}
    {error && <p role="alert">{error}</p>}
    {(pending || reloadRequired) && <button type="button" disabled={busy} onClick={() => void checkLibrary()}>
      {pending ? "Check library" : "Reload and review"}
    </button>}
    {changed && !busy && <>
      <p>The library changed. You can stop checking and return to the updated library. This won’t resend or undo the import.</p>
      <button type="button" onClick={() => {
        onRefresh(changed);
        onPending(null);
        props.onClose();
      }}>Return to updated library</button>
    </>}
    {(!pending || retry) && <button type="button" className="primary"
      disabled={busy || !ready || reloadRequired || !valid} onClick={() => void submit()}>
      {pending ? "Retry same import" : "Add to library"}
    </button>}
  </>;
}

export function PresetReview(props: ReviewProps) {
  const { result: request, onClose } = props;
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PresetReadResult | null>(null);
  useEffect(() => {
    let active = true;
    void request.then(value => {
      if (!active) return;
      if (value.status === "cancelled") onClose();
      else setResult(value);
    }, () => { if (active) setResult({ status: "failed", code: "unavailable" }); });
    return () => { active = false; };
  }, [request, onClose]);
  return <Modal label="Review preset" dismissible={!busy} onClose={onClose}>
    <section className="preset-review">
      <h2>Review preset</h2>
      {!result && <p role="status">Reading preset…</p>}
      {result?.status === "failed" && <p role="alert">{PRESET_READ_ERRORS[result.code]} Nothing was imported.</p>}
      {result?.status === "ready" && <Impact candidate={result.candidate} props={props} busy={busy} setBusy={setBusy} />}
      <div className="actions">
        <button disabled={busy} data-modal-initial-focus onClick={onClose}>Close review</button>
      </div>
    </section>
  </Modal>;
}
