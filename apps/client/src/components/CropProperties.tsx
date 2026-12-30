import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { findClip } from "@ve/timeline-core";
import type { ClipCrop, Project } from "@ve/schema";
import { canLockCrop, editCrop, NO_CROP, type CropControls, type CropSide } from "../cropEdit.js";
import type { PropertyDraftStatus, PropertyEditHandle } from "./ClipProperties.js";

const sides = ["left", "top", "right", "bottom"] as const;
const opposite = { left: "right", right: "left", top: "bottom", bottom: "top" } as const;
const equal = (a: ClipCrop, b: ClipCrop) => sides.every(side => Math.abs(a[side] - b[side]) < 1e-8);
type Draft = { values: ClipCrop; side: CropSide; base: ClipCrop; raw: string; error?: string };

export function CropProperties({ ref, onStatus, project, selectedClipId, controls, disabledReason }: {
  ref?: React.Ref<PropertyEditHandle>; onStatus?: (status: PropertyDraftStatus) => void;
  project: Project; selectedClipId: string | null; controls: CropControls; disabledReason?: string;
}) {
  const found = selectedClipId ? findClip(project, selectedClipId) : undefined;
  const asset = found && project.assets.find((item) => item.id === found.clip.assetId);
  const saved = found?.clip.crop ?? NO_CROP;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [failure, setFailure] = useState<"reset" | "edit" | null>(null);
  const pending = useRef<Promise<boolean> | null>(null);
  const values = draft?.values ?? (controls.draft?.clipId === selectedClipId ? controls.draft.crop : saved);
  const reason = disabledReason ?? (found?.track.locked ? "Unlock the track before cropping."
    : found && controls.offline?.has(found.clip.assetId) ? "Relink the offline source before cropping."
      : !asset?.width || !asset.height ? "Source dimensions are required for crop editing." : undefined);
  const disabled = Boolean(reason);
  const canLock = Boolean(asset?.width && asset.height && canLockCrop({ width: asset.width, height: asset.height }, project.settings));
  const dirty = () => Boolean(pending.current || failure || draft && (draft.error || !equal(saved, draft.values)));
  useEffect(() => () => onStatus?.(null), [onStatus]);

  const discard = () => {
    setDraft(null); setFailure(null); onStatus?.(null);
    if (selectedClipId) controls.onDraft(selectedClipId, null);
  };
  const finish = (reset = false, retry = false): Promise<boolean> => {
    if (pending.current) return pending.current;
    if (!reset && !draft && !failure) return Promise.resolve(true);
    if (!selectedClipId || disabled || (!reset && (draft?.error || failure && !retry))) return Promise.resolve(false);
    const next = reset ? NO_CROP : values;
    if (equal(next, saved) && !(reset && found?.clip.crop)) {
      discard();
      return Promise.resolve(true);
    }
    const result = equal(next, NO_CROP) ? controls.onCommit(selectedClipId) : controls.onCommit(selectedClipId, next);
    pending.current = Promise.resolve(result).then(ok => {
      pending.current = null;
      if (ok === false) {
        setFailure(reset ? "reset" : "edit"); onStatus?.("invalid");
        return false;
      }
      discard();
      return true;
    });
    return pending.current;
  };
  useImperativeHandle(ref, () => ({ dirty, finish }));
  if (!found || found.track.kind === "audio") return null;
  const change = (side: CropSide, raw: string, percent: number) => {
    if (disabled || pending.current || !asset?.width || !asset.height) return;
    // Recompute from the start of this field, never from an intermediate digit.
    const base = draft?.side === side ? draft.base : values;
    const error = !Number.isFinite(percent) || percent < 0 || percent > 90
      ? "Enter a crop percentage from 0 to 90."
      : percent / 100 + base[opposite[side]] >= 0.95 ? "Opposing crop edges must retain more than 5% of the source."
      : controls.mode === "locked" && !canLock ? "Choose Free-form for this source." : undefined;
    setFailure(null);
    if (error) {
      setDraft({ values: base, base, side, raw, error });
      controls.onDraft(found.clip.id, equal(base, saved) ? null : base);
      onStatus?.("invalid");
      return;
    }
    const next = editCrop(base, side, percent / 100, controls.mode, { width: asset.width, height: asset.height }, project.settings);
    setDraft({ values: next, base, side, raw });
    controls.onDraft(found.clip.id, equal(next, saved) ? null : next);
    onStatus?.(equal(next, saved) ? null : "editing");
  };
  return <form aria-label="Clip crop" noValidate onSubmit={event => { event.preventDefault(); void finish(); }}
    onKeyDown={event => {
      if (event.key === "Escape" && (draft || failure) && !pending.current) {
        event.preventDefault(); event.stopPropagation(); discard();
      }
      if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
        event.preventDefault(); void finish();
      }
    }}
    onBlur={event => {
      if (event.target instanceof HTMLInputElement && draft && !draft.error && !pending.current) {
        setDraft({ ...draft, base: draft.values, raw: String(Number((draft.values[draft.side] * 100).toFixed(4))) });
      }
      if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
      if (draft || failure) void finish();
    }}><fieldset disabled={disabled} data-hint={reason}>
    <legend>Crop</legend>
    <button type="button" aria-pressed={controls.active} onClick={() => controls.onActive(!controls.active)}>Crop mode</button>
    <label>Crop constraint<select value={controls.mode} disabled={!controls.active}
      data-hint={!controls.active ? "Enter Crop mode to change the crop constraint." : undefined}
      onChange={(event) => { if (controls.active) controls.onMode(event.target.value === "locked" ? "locked" : "free"); }}>
      <option value="free">Free-form</option><option value="locked" disabled={!canLock}>Project aspect locked</option>
    </select></label>
    <p className="muted" aria-label="Crop mode status">{controls.active ? "Crop active" : "Crop off"}: {controls.mode === "free" ? "Free-form" : "Project aspect locked"}</p>
    {sides.map(side => <label key={side}>Crop {side} (%)
      <input type="number" min={0} max={90} step="any"
        readOnly={Boolean(draft?.error && draft.side !== side)}
        aria-invalid={draft?.side === side && Boolean(draft.error)}
        value={draft?.side === side ? draft.raw : Number((values[side] * 100).toFixed(4))}
        onChange={event => change(side, event.target.value, event.target.valueAsNumber)} />
    </label>)}
    <div className="row" onMouseDown={event => event.preventDefault()}>
      <button type="button" onClick={() => void finish(true)}>Reset crop</button>
      {(draft || failure) && <button type="button" onClick={discard}>Cancel crop draft</button>}
      {failure && <button type="button" onClick={() => void finish(failure === "reset", true)}>Retry crop</button>}
    </div>
    <p className="muted">Enter or leaving Crop saves all four edges together. Escape cancels. Aspect lock may adjust the entered value and linked edges.</p>
    {!canLock && <p className="muted">Project aspect lock is unavailable: this source would exceed the crop limits.</p>}
    {reason && <p className="muted">{reason}</p>}
    {draft?.error && <p role="alert">Crop {draft.side}: {draft.error}</p>}
    {failure && <p role="alert">Crop change not confirmed. Check the save message before retrying.</p>}
  </fieldset></form>;
}
