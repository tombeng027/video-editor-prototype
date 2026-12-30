import { describeMotion } from "./MotionControls.js";
import { useEffect, useState } from "react";
import { CreatorDesignSchema, PRESET_EXPORT_ERRORS, type PresetReadResult, type AnimationLibrary, type CreatorDesign, type CreatorLayout } from "@ve/schema";
import { getBridge } from "../desktop.js";
import type { EngineConfig } from "../engine.js";
import { getAnimationLibrary, writeAnimationLibrary } from "../projectApi.js";
import { createPortal } from "react-dom";
import { pendingFor, rememberImport } from "../presetImport.js";
import { PresetReview } from "./PresetReview.js";
import { Modal } from "./Modal.js";

type Props = {
  synthetic?: boolean;
  onReview: () => void;
  config: EngineConfig;
  layout: CreatorLayout;
  regions: CreatorDesign["regions"];
  onLoad: (design: CreatorDesign) => void;
  onNameChange: (name: string) => void;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
};

const draftOf = (name: string, layout: CreatorLayout, regions: CreatorDesign["regions"]) => ({ name, layout, regions });
const emptyDraft = draftOf("", "whole", [{}]);
const sameDesign = (a: CreatorDesign, b: CreatorDesign) => JSON.stringify(a) === JSON.stringify(b);
const layoutNames: Record<CreatorLayout, string> = {
  whole: "Whole picture", vertical: "Two vertical halves", horizontal: "Two horizontal halves", quarters: "Four quarters",
};

export function AnimationLibraryPanel({ onReview, synthetic, config, layout, regions, onLoad, onNameChange, onDirtyChange, onBusyChange }: Props) {
  const [library, setLibrary] = useState<AnimationLibrary | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string } | null>(null);
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [loaded, setLoaded] = useState<CreatorDesign | null>(null);
  const [pendingSave, setPendingSave] = useState<CreatorDesign | null>(null);
  const [conflict, setConflict] = useState<CreatorDesign | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [confirmLoad, setConfirmLoad] = useState<CreatorDesign | null>(null);
  const [review, setReview] = useState<Promise<PresetReadResult> | null>(null);
  const [pendingImport, setPendingImport] = useState(() => pendingFor(config.url));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [exportChoice, setExportChoice] = useState<CreatorDesign | null>(null);
  const readPreset = !synthetic && getBridge()?.readPreset;
  const exportPreset = !synthetic && getBridge()?.exportPreset;
  const selected = library?.designs.find((design) => design.id === selectedId);
  const protectedDesign = synthetic && (loaded?.regions.some(region => region.effects) || conflict?.regions.some(region => region.effects));
  const draft = draftOf(name, layout, regions);
  const dirty = JSON.stringify(draft) !== JSON.stringify(loaded ? draftOf(loaded.name, loaded.layout, loaded.regions) : emptyDraft);

  useEffect(() => onNameChange(name), [name, onNameChange]);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(() => onBusyChange(busy), [busy, onBusyChange]);
  useEffect(() => {
    let active = true;
    void getAnimationLibrary(config).then((result) => {
      if (!active) return;
      if (result.ok) setLibrary(result.data);
      else setNotice({ error: true, message: `Could not load the local library. ${result.message}` });
    });
    return () => { active = false; };
  }, [config]);

  const reload = async () => {
    setBusy(true);
    const result = await getAnimationLibrary(config);
    setBusy(false);
    if (!result.ok) {
      setLibrary(null);
      setNotice({ error: true, message: `Could not load the local library. ${result.message}` });
      return;
    }
    setLibrary(result.data);
    const confirmed = pendingSave && result.data.designs.find((design) => design.id === pendingSave.id && sameDesign(design, pendingSave));
    const latest = loaded && result.data.designs.find((design) => design.id === loaded.id);
    if (confirmed) {
      setLoaded(confirmed);
      setSelectedId(confirmed.id);
      setConflict(null);
      setNotice({ error: false, message: "The library contains your saved design. Your current draft was kept." });
    } else if (loaded && latest) {
      setSelectedId(latest.id);
      setConflict(sameDesign(latest, loaded) ? null : latest);
      setNotice(sameDesign(latest, loaded)
        ? { error: false, message: "Library reloaded. You can retry saving your draft." }
        : { error: true, message: "The saved design changed. Review it before replacing it, or save your draft as a new design." });
    } else {
      setLoaded(null);
      setConflict(null);
      setSelectedId("");
      setNotice({ error: false, message: loaded
        ? "The saved design no longer exists. Your draft was kept; save it as a new design."
        : "Library reloaded. Your current draft was kept." });
    }
    setPendingSave(null);
    setConfirmLoad(null);
    setConfirmDelete(false);
    setConfirmOverwrite(false);
  };

  const exportSaved = async (design: CreatorDesign, justSaved = false) => {
    if (!exportPreset || busy) return;
    setExportChoice(null);
    setBusy(true);
    const prefix = justSaved ? "Design saved locally. " : "";
    try {
      const result = await exportPreset(design);
      if (result.status === "cancelled") {
        setNotice({ error: false, message: prefix + "Export canceled." });
      } else if (result.status === "saved") {
        setNotice({ error: false, message: prefix + `Exported “${design.name}” to ${result.filename}.` });
      } else {
        setNotice({ error: true, message: prefix + PRESET_EXPORT_ERRORS[result.code] });
      }
    } catch {
      setNotice({ error: true, message: prefix + PRESET_EXPORT_ERRORS.unknown });
    } finally {
      setBusy(false);
    }
  };

  const persist = async (designs: CreatorDesign[], afterSave: () => void, intended?: CreatorDesign) => {
    if (!library || busy || pendingImport || review) return;
    let operationId: string;
    try { operationId = crypto.randomUUID(); }
    catch {
      setNotice({ error: true, message: "Could not create an operation ID. Your draft was kept." });
      return;
    }
    setBusy(true);
    const result = await writeAnimationLibrary(config, { expectedRevision: library.revision, operationId, designs });
    setBusy(false);
    if (!result.ok) {
      // The engine rejects this request before touching storage. Only an
      // uncertain write needs reconciliation before another save.
      if (result.code === "INVALID_ANIMATION_LIBRARY") {
        const usesEffects = designs.some(design => design.regions.some(region => region.effects));
        const advice = usesEffects
          ? "The running engine may predate Shake and Tint support. Note your settings before a full app restart, which closes the draft."
          : "Check the design name, layout and animation settings before trying again.";
        setNotice({ error: true, message: `The engine rejected the update. Nothing changed in the library. Your draft is still open. ${advice}` });
        return;
      }
      setLibrary(null);
      setPendingSave(intended ?? null);
      setNotice({ error: true, message: `The library update was not confirmed. ${result.message} Reload the library before trying again; your draft was kept.` });
      return;
    }
    setLibrary(result.data);
    setPendingSave(null);
    if (intended && !result.data.designs.some(item => sameDesign(item, intended))) {
      setLibrary(null);
      setPendingSave(intended);
      setNotice({ error: true, message: "The saved design could not be verified. Reload the library to check before trying again." });
      return;
    }
    afterSave();
    return true;
  };

  const save = async (asNew: boolean, replaceConflict = false, thenExport = false) => {
    if (!library || busy || pendingImport || review) return;
    if (!asNew && (protectedDesign || (conflict && !replaceConflict))) return;
    let id = loaded?.id;
    if (asNew) {
      try { id = crypto.randomUUID(); }
      catch {
        setNotice({ error: true, message: "Could not create a design ID. Your draft was kept." });
        return;
      }
    }
    const parsed = CreatorDesignSchema.safeParse({ id, name, layout, regions });
    if (!parsed.success) {
      setNotice({ error: true, message: "Enter a design name of 1 to 80 characters and use the listed effects." });
      return;
    }
    if (!asNew && !library.designs.some((design) => design.id === parsed.data.id)) {
      setNotice({ error: true, message: "This design is no longer in the library. Reload it or save your draft as a new design." });
      return;
    }
    if (library.designs.some((design) => design.id !== parsed.data.id && design.name.toLowerCase() === parsed.data.name.toLowerCase())) {
      setNotice({ error: true, message: "A design already has that name. Choose a different name." });
      return;
    }
    const design = parsed.data;
    const next = asNew ? [...library.designs, design] : library.designs.map((item) => item.id === design.id ? design : item);
    const confirmed = await persist(next, () => {
      setName(design.name);
      setLoaded(design);
      setSelectedId(design.id);
      setConflict(null);
      setNotice({ error: false, message: asNew ? "Design saved locally." : "Design changes saved locally." });
    }, design);
    if (confirmed && thenExport) await exportSaved(design, true);
  };

  const refreshAfterImport = (next: AnimationLibrary) => {
    setLibrary(next);
    setNotice(null);
    if (!loaded) return;
    const latest = next.designs.find(item => item.id === loaded.id);
    if (!latest) {
      setLoaded(null);
      setConflict(null);
      setNotice({ error: false, message: "The original design was removed elsewhere. Your draft was kept." });
    } else {
      setConflict(sameDesign(latest, loaded) ? null : latest);
    }
  };

  const load = (design: CreatorDesign) => {
    setSelectedId(design.id);
    setName(design.name);
    setLoaded(design);
    setConflict(null);
    setConfirmLoad(null);
    setConfirmDelete(false);
    setNotice(null);
    onLoad(design);
  };

  const remove = async (design: CreatorDesign) => {
    if (!library) return;
    await persist(library.designs.filter((item) => item.id !== design.id), () => {
      if (loaded?.id === design.id) { setLoaded(null); setConflict(null); }
      setSelectedId("");
      setConfirmDelete(false);
      setNotice({ error: false, message: "Design deleted locally. The current draft was kept." });
    });
  };

  return <section className="animation-library" aria-label="Custom animation library">
    <h2>Custom animation library</h2>
    <p>{loaded ? `Editing saved design: ${loaded.name}` : "Editing a new, unsaved design."}</p>
    {notice && <p role={notice.error ? "alert" : "status"} className={notice.error ? "error" : undefined}>{notice.message}</p>}
    <div className="animation-library-controls">
      <label>Design name
        <input value={name} disabled={busy} maxLength={80} onChange={(event) => setName(event.target.value)} />
      </label>
      {protectedDesign && <p>This sample cannot overwrite a design with saved effects. Save the base animations as a new design.</p>}
      <button type="button" disabled={!library || busy || !!pendingImport || library.designs.length >= 200} onClick={() => void save(true)}>Save as new</button>
      <button type="button" disabled={!library || busy || !!pendingImport || !loaded || protectedDesign || !!conflict} onClick={() => void save(false)}>Save changes</button>
      {conflict && !protectedDesign && <button type="button" disabled={!library || busy} onClick={() => setConfirmOverwrite(true)}>Review changed design</button>}
    </div>
    {library && library.designs.length >= 200 && <p>The library holds 200 designs. Delete one before saving another.</p>}
    {readPreset && <button type="button" disabled={!library || busy || !!review} onClick={() => {
      onReview();
      setReview(pendingImport ? Promise.resolve({ status: "ready", candidate: pendingImport.candidate }) : readPreset());
    }}>{pendingImport ? "Check pending import" : "Import preset"}</button>}
    {pendingImport && !review && <p role="alert">Save unconfirmed. Check the pending import before changing the library.</p>}
    {review && library && createPortal(<PresetReview result={review} library={library} config={config}
      pending={pendingImport} onPending={attempt => { rememberImport(config.url, attempt); setPendingImport(attempt); }} onRefresh={refreshAfterImport}
      onClose={() => setReview(null)} onOpen={design => {
        setReview(null);
        if (dirty) setConfirmLoad(design);
        else load(design);
      }} />, document.body)}
    <label>Search designs<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
    <div className="motion-designs">
      {library?.designs.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase())).map(item =>
        <button key={item.id} aria-pressed={selectedId === item.id} disabled={busy} onClick={() => {
          setSelectedId(item.id); setConfirmLoad(null); setConfirmDelete(false);
        }}>
          <span aria-hidden="true" className={`motion-icon ${item.layout}`}>{item.regions.map((_, i) => <i key={i} />)}</span>
          <span>{item.name}</span>
        </button>)}
    </div>
    <div className="animation-library-controls">
      <label>Saved designs
        <select value={selectedId} disabled={busy} onChange={(event) => { setSelectedId(event.target.value); setConfirmLoad(null); setConfirmDelete(false); }}>
          <option value="">Choose a saved design</option>
          {library?.designs.map((design) => <option key={design.id} value={design.id}>{design.name}</option>)}
        </select>
      </label>
      <button type="button" disabled={!selected || busy} onClick={() => {
        if (!selected) return;
        if (dirty) setConfirmLoad(selected);
        else load(selected);
      }}>Load design</button>
      {exportPreset && <button type="button" disabled={!selected || busy}
        data-hint={selected ? `Export saved design: ${selected.name}` : "Select a saved design to export"}
        onClick={() => {
          if (!selected) return;
          if (selected.id === loaded?.id && (dirty || conflict)) setExportChoice(selected);
          else void exportSaved(selected);
        }}>Export preset</button>}
      <button type="button" disabled={!selected || busy || !!pendingImport} onClick={() => setConfirmDelete(true)}>Delete design</button>
      <button type="button" disabled={busy || (!!pendingImport && !!library)} onClick={() => void reload()}>Reload library</button>
    </div>
    <p className="muted">Saving a design leaves your timeline unchanged. Select a visual clip and open Properties → Animations → Custom animations, pick a design and choose Apply animations.</p>
    <p className="muted">Clearing app data removes this local library. Clips keep their own copies of applied designs.</p>
    {exportChoice && <Modal label="Export preset" dismissible onClose={() => setExportChoice(null)}>
      <div className="creator-discard-dialog">
        <h2>Export “{exportChoice.name}”</h2>
        <p>{conflict ? "The library version changed. Resolve the conflict before saving your edits."
          : "Your draft has unsaved changes. Save first to include them, or export the last saved version and keep editing."}</p>
        <div className="actions">
          <button type="button" data-modal-initial-focus onClick={() => setExportChoice(null)}>Cancel</button>
          <button type="button" onClick={() => void exportSaved(exportChoice)}>Export saved version</button>
          <button type="button" disabled={!!conflict || !!pendingImport} onClick={() => {
            setExportChoice(null);
            void save(false, false, true);
          }}>Save first</button>
        </div>
      </div>
    </Modal>}
    {confirmLoad && <Modal label="Discard unsaved draft" dismissible onClose={() => setConfirmLoad(null)}>
      <div className="creator-discard-dialog">
        <h2>Discard unsaved changes?</h2>
        <p>Loading this design will replace your unsaved design choices.</p>
        <div className="actions">
          <button type="button" data-modal-initial-focus onClick={() => setConfirmLoad(null)}>Keep draft</button>
          <button type="button" className="discard-action" onClick={() => load(confirmLoad)}>Discard draft and load</button>
        </div>
      </div>
    </Modal>}
    {confirmOverwrite && conflict && <Modal label="Review saved design changes" dismissible onClose={() => setConfirmOverwrite(false)}>
      <div className="creator-discard-dialog">
        <h2>Replace the changed design?</h2>
        <p>Another update changed this saved design. Replacing it cannot be undone.</p>
        {[{ label: "Saved version", value: conflict }, { label: "Your draft", value: draft }].map(({ label, value }) =>
          <div key={label}>
            <strong>{label}: {value.name} ({layoutNames[value.layout]})</strong>
            <ul>{value.regions.map((region, index) => <li key={index}>
              Region {index + 1}: Entrance {describeMotion(region.entrance)}; Exit {describeMotion(region.exit)}
              {(["entrance", "exit"] as const).map(phase => {
                const effects = region.effects?.[phase];
                return effects && <span key={phase}>
                  {effects.shake && ` · ${phase} Shake ${effects.shake}%`}
                  {effects.tint && ` · ${phase} Tint ${effects.tint}%`}
                </span>;
              })}
            </li>)}</ul>
          </div>)}
        <div className="actions">
          <button type="button" data-modal-initial-focus onClick={() => setConfirmOverwrite(false)}>Keep both unchanged</button>
          <button type="button" className="discard-action" onClick={() => {
            setConfirmOverwrite(false);
            void save(false, true);
          }}>Replace saved design</button>
        </div>
      </div>
    </Modal>}
    {confirmDelete && selected && <div>
      <p>Delete {selected.name} from this library? This cannot be undone. Your current draft will remain open.</p>
      <button type="button" className="discard-action" disabled={busy} onClick={() => void remove(selected)}>Confirm design deletion</button>
      <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)}>Keep design</button>
    </div>}
    {busy && <p role="status">Updating the local library...</p>}
  </section>;
}
