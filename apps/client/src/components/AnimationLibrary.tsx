import { useEffect, useState } from "react";
import { ANIMATION_CATALOG, CreatorDesignSchema, type AnimationLibrary, type ClipAnimations, type CreatorDesign, type CreatorLayout } from "@ve/schema";
import type { EngineConfig } from "../engine.js";
import { getAnimationLibrary, writeAnimationLibrary } from "../projectApi.js";
import { Modal } from "./Modal.js";

type Props = {
  config: EngineConfig;
  layout: CreatorLayout;
  regions: ClipAnimations[];
  onLoad: (design: CreatorDesign) => void;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
};

const draftOf = (name: string, layout: CreatorLayout, regions: ClipAnimations[]) => ({ name, layout, regions });
const emptyDraft = draftOf("", "whole", [{}]);
const sameDesign = (a: CreatorDesign, b: CreatorDesign) => JSON.stringify(a) === JSON.stringify(b);
const effectName = (id: string | undefined) => ANIMATION_CATALOG.find((effect) => effect.id === id)?.name ?? "None";
const layoutNames: Record<CreatorLayout, string> = {
  whole: "Whole picture", vertical: "Two vertical halves", horizontal: "Two horizontal halves", quarters: "Four quarters",
};

export function AnimationLibraryPanel({ config, layout, regions, onLoad, onDirtyChange, onBusyChange }: Props) {
  const [library, setLibrary] = useState<AnimationLibrary | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string } | null>(null);
  const [name, setName] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [loaded, setLoaded] = useState<CreatorDesign | null>(null);
  const [pendingSave, setPendingSave] = useState<CreatorDesign | null>(null);
  const [conflict, setConflict] = useState<CreatorDesign | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [confirmLoad, setConfirmLoad] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const selected = library?.designs.find((design) => design.id === selectedId);
  const draft = draftOf(name, layout, regions);
  const dirty = JSON.stringify(draft) !== JSON.stringify(loaded ? draftOf(loaded.name, loaded.layout, loaded.regions) : emptyDraft);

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
    setConfirmLoad(false);
    setConfirmDelete(false);
    setConfirmOverwrite(false);
  };

  const persist = async (designs: CreatorDesign[], afterSave: () => void, intended?: CreatorDesign) => {
    if (!library || busy) return;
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
      setLibrary(null);
      setPendingSave(intended ?? null);
      setNotice({ error: true, message: `The library update was not confirmed. ${result.message} Reload the library before trying again; your draft was kept.` });
      return;
    }
    setLibrary(result.data);
    setPendingSave(null);
    afterSave();
  };

  const save = async (asNew: boolean, replaceConflict = false) => {
    if (!library || busy) return;
    if (!asNew && conflict && !replaceConflict) return;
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
    await persist(next, () => {
      setName(design.name);
      setLoaded(design);
      setSelectedId(design.id);
      setConflict(null);
      setNotice({ error: false, message: asNew ? "Design saved locally." : "Design changes saved locally." });
    }, design);
  };

  const load = (design: CreatorDesign) => {
    setName(design.name);
    setLoaded(design);
    setConflict(null);
    setConfirmLoad(false);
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
    <p>Save designs on this computer to reopen in the creator. They cannot be applied to clips yet.
      The library is separate from project files; clearing the app data removes it.</p>
    <p>{loaded ? `Editing saved design: ${loaded.name}` : "Editing a new, unsaved design."}</p>
    {notice && <p role={notice.error ? "alert" : "status"} className={notice.error ? "error" : undefined}>{notice.message}</p>}
    <div className="animation-library-controls">
      <label>Design name
        <input value={name} disabled={busy} maxLength={80} onChange={(event) => setName(event.target.value)} />
      </label>
      <button type="button" disabled={!library || busy || library.designs.length >= 200} onClick={() => void save(true)}>Save as new</button>
      <button type="button" disabled={!library || busy || !loaded || !!conflict} onClick={() => void save(false)}>Save changes</button>
      {conflict && <button type="button" disabled={!library || busy} onClick={() => setConfirmOverwrite(true)}>Review changed design</button>}
    </div>
    {library && library.designs.length >= 200 && <p>The library holds 200 designs. Delete one before saving another.</p>}
    <div className="animation-library-controls">
      <label>Saved designs
        <select value={selectedId} disabled={busy} onChange={(event) => { setSelectedId(event.target.value); setConfirmLoad(false); setConfirmDelete(false); }}>
          <option value="">Choose a saved design</option>
          {library?.designs.map((design) => <option key={design.id} value={design.id}>{design.name}</option>)}
        </select>
      </label>
      <button type="button" disabled={!selected || busy} onClick={() => {
        if (!selected) return;
        if (dirty) setConfirmLoad(true);
        else load(selected);
      }}>Load design</button>
      <button type="button" disabled={!selected || busy} onClick={() => setConfirmDelete(true)}>Delete design</button>
      <button type="button" disabled={busy} onClick={() => void reload()}>Reload library</button>
    </div>
    {confirmLoad && selected && <Modal label="Discard unsaved draft" dismissible onClose={() => setConfirmLoad(false)}>
      <div className="creator-discard-dialog">
        <h2>Discard unsaved changes?</h2>
        <p>Loading this design will replace your unsaved design choices.</p>
        <div className="actions">
          <button type="button" data-modal-initial-focus onClick={() => setConfirmLoad(false)}>Keep draft</button>
          <button type="button" className="discard-action" onClick={() => load(selected)}>Discard draft and load</button>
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
              Region {index + 1}: Entrance {effectName(region.entrance?.id)}; Exit {effectName(region.exit?.id)}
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
