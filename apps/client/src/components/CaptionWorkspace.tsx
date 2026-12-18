import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { CaptionCueSchema, captionCuesError, LEGACY_DIALOGUE_ID, type CaptionCue, type Command, type Project } from "@ve/schema";
import { analyzeDialogueOverlaps, buildTranscript, formatDialogueTimestamp, formatTimecode, MAX_SRT_BYTES, parseSrt, serializeSrt } from "@ve/timeline-core";
import type { PlayheadClock } from "../clock.js";
import { framesToPx } from "../timelineMath.js";
import { useClockTick } from "../useClock.js";
import { useDialogueOverlapPreference } from "../useDialogueOverlapPreference.js";
import { Modal } from "./Modal.js";

export type CaptionEdit = { dirty: () => boolean; finish: () => Promise<boolean> };
export type CaptionDraft = { cue: CaptionCue; problem: string | null; failed: boolean };
type Props = {
  ref?: React.Ref<CaptionEdit>;
  onDraft?: (draft: CaptionDraft | null) => void;
  project: Project;
  clock: PlayheadClock;
  zoom: number;
  width: number;
  labelWidth: number;
  scrollLeft: number;
  onScroll: (delta: number) => void;
  onCommands: (commands: Command[], direct?: boolean) => Promise<boolean>;
  disabled?: boolean;
  onExpand?: () => void;
};
const OVERLAP_BADGE_MS = 100;
const overlapDuration = (ms: number) => {
  if (ms < 1) return "<1";
  if (ms < OVERLAP_BADGE_MS && Math.round(ms) === OVERLAP_BADGE_MS) return "<" + OVERLAP_BADGE_MS;
  return String(Math.round(ms));
};
type Item = CaptionCue & { trackId?: string; locked?: boolean; speakerName?: string; interval?: string };
const keyFor = (cue: Item) => cue.trackId === undefined ? cue.id : JSON.stringify([cue.trackId, cue.id]);
type Fields = { start: string; end: string; text: string };
type Drag = { cue: CaptionCue; kind: "move" | "start" | "end"; x: number; pointerId: number; project: Project };
const fieldsFor = (cue: CaptionCue): Fields => ({ start: String(cue.start), end: String(cue.end), text: cue.text });

export function CaptionWorkspace({ ref, onDraft, project, clock, zoom, width, labelWidth, scrollLeft, onScroll, onCommands,
  disabled = false, onExpand }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newId, setNewId] = useState<string | null>(null);
  const [fields, setFields] = useState<Fields>({ start: "0", end: "1", text: "" });
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const pending = useRef<Promise<boolean> | null>(null);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [importCandidate, setImportCandidate] = useState<{ project: Project; cues: CaptionCue[] } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const currentProject = useRef(project);
  currentProject.current = project;
  const readGeneration = useRef(0);
  useEffect(() => () => { readGeneration.current++; }, [project, disabled]);
  useEffect(() => {
    if (reading || importCandidate) setError("SRT import was cancelled because the project or editing availability changed. Import the file again.");
    setReading(false); setImportCandidate(null);
  }, [project, disabled]);
  const submitting = useRef(false);
  const drag = useRef<Drag | null>(null);
  const [dragCue, setDragCue] = useState<CaptionCue | null>(null);
  const head = useRef<HTMLDivElement>(null);
  const native = "dialogueTracks" in project;
  const { enabled: showOverlaps } = useDialogueOverlapPreference();
  const fps = project.settings.fps;
  const rows = useMemo(() => new Map(native ? project.dialogueTracks.map(row => [row.id, row] as const) : []), [project, native]);
  const { cues, overlaps } = useMemo<{ cues: Item[]; overlaps: ReturnType<typeof analyzeDialogueOverlaps> | null }>(() => {
    if (!native) return { cues: [...project.captionCues].sort((a, b) => a.start - b.start), overlaps: null };
    const dialogue = buildTranscript(project).filter(entry => entry.kind === "dialogue");
    const items: Item[] = dialogue.map(entry => ({
      ...entry,
      interval: formatDialogueTimestamp(entry.start, fps, entry.startOffset) + " → " +
        formatDialogueTimestamp(entry.end, fps, entry.endOffset),
    }));
    return { cues: items, overlaps: showOverlaps ? analyzeDialogueOverlaps(dialogue, fps, OVERLAP_BADGE_MS) : null };
  }, [project, native, fps, showOverlaps]);
  const selected = cues.find(cue => keyFor(cue) === selectedId);
  const matches = useMemo(() => selected && overlaps ? overlaps.details(selected.id) : [], [selected, overlaps]);
  const speaker = (name: string) => <strong>{name} <span role="img" aria-label="Speaker unconfirmed" title="Speaker unconfirmed">?</span></strong>;
  const dialogueLabel = (cue: Item, inList = false) => {
    const row = cue.trackId && rows.get(cue.trackId);
    return <span className="dialogue-label">
      {cue.speakerName && speaker(cue.speakerName)}
      {row && <span className="muted">Row {row.order + 1} · {row.name}{row.locked ? " (locked)" : ""}</span>}
      <span className="muted">{cue.interval}</span>
      {inList && overlaps?.marked.has(cue.id) &&
        <span role="img" aria-label="Overlapping dialogue" title="Overlapping dialogue. Select for details.">⇄</span>}
    </span>;
  };
  const locked = disabled || busy || reading;
  const dirty = Boolean(newId || selected && (fields.start !== String(selected.start) ||
    fields.end !== String(selected.end) || fields.text !== selected.text));
  const draft = useMemo<CaptionDraft | null>(() => {
    if (!selected || !dirty || newId) return null;
    const cue = { id: selected.id, text: fields.text, start: fields.start ? Number(fields.start) : NaN,
      end: fields.end ? Number(fields.end) : NaN };
    if (native) {
      const problem = selected.locked ? "This row is locked." : CaptionCueSchema.shape.text.safeParse(fields.text).success
        ? null : "Enter nonblank text up to 2,000 characters.";
      return { cue, problem, failed };
    }
    const problem = !CaptionCueSchema.safeParse(cue).success
      ? "Enter nonblank text and whole frames with start before end."
      : cues.some(other => other.id !== cue.id && other.start < cue.end && other.end > cue.start)
        ? "Caption cues cannot overlap on the caption lane." : null;
    return { cue, problem, failed };
  }, [selected, dirty, newId, fields, cues, failed, native]);
  useEffect(() => { onDraft?.(draft); }, [draft, onDraft]);
  useEffect(() => () => onDraft?.(null), [onDraft]);
  const blocked = Boolean(newId || draft?.problem || draft?.failed);
  const selectionDisabled = (cue: CaptionCue) => locked || (blocked && keyFor(cue) !== selectedId);
  const edit = (next: Fields) => { setError(null); setFailed(false); setFields(next); };
  const savedStart = selected?.start;
  const savedEnd = selected?.end;
  const savedText = selected?.text;
  const newSaved = newId !== null && !native && project.captionCues.some((cue) => cue.id === newId);

  useEffect(() => {
    if (newId) {
      if (newSaved) {
        setSelectedId(newId);
        setNewId(null);
      }
      return;
    }
    if (savedStart !== undefined && savedEnd !== undefined && savedText !== undefined) {
      setFields({ start: String(savedStart), end: String(savedEnd), text: savedText });
    }
    else setSelectedId(null);
    setFailed(false); setError(null);
  }, [selectedId, savedStart, savedEnd, savedText, newId, newSaved]);

  const cancelDrag = useCallback(() => { drag.current = null; setDragCue(null); }, []);
  useEffect(() => { cancelDrag(); }, [project, disabled, expanded, cancelDrag]);
  const placeHead = useCallback(() => {
    if (head.current) head.current.style.left = `${labelWidth + framesToPx(clock.position, fps, zoom)}px`;
  }, [clock, labelWidth, fps, zoom]);
  useClockTick(clock, placeHead);

  const select = (cue: CaptionCue) => {
    clock.pause();
    clock.seek(cue.start);
    if (keyFor(cue) === selectedId) return;
    setSelectedId(keyFor(cue));
    setNewId(null);
    setFields(fieldsFor(cue));
    setError(null);
  };
  const submit = async (commands: Command[], after?: () => void, direct = false) => {
    if (disabled || submitting.current) return false;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const ok = direct ? await onCommands(commands, true) : await onCommands(commands);
      if (ok) after?.();
      else {
        if (direct) setFailed(true);
        setError("Caption edit was not confirmed. Check the edit/save guidance above before retrying.");
      }
      return ok;
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const validate = (cue: CaptionCue) => captionCuesError([
    ...cues.filter((item) => item.id !== cue.id), cue,
  ]);
  const finish = (retry = false): Promise<boolean> => {
    if (pending.current) return pending.current;
    if (!draft) return Promise.resolve(true);
    if (locked || (failed && !retry)) return Promise.resolve(false);
    const problem = draft.problem ?? (native ? null : validate(draft.cue));
    if (problem) { setError(problem); return Promise.resolve(false); }
    if (selected && draft.cue.start === selected.start && draft.cue.end === selected.end && draft.cue.text === selected.text) {
      edit(fieldsFor(selected));
      return Promise.resolve(true);
    }
    const command: Command = selected && draft.cue.start === selected.start && draft.cue.end === selected.end
      ? { type: "SetDialogueText", trackId: selected.trackId ?? LEGACY_DIALOGUE_ID, cueId: selected.id, text: draft.cue.text }
      : { type: "SetCaptionCue", cue: draft.cue };
    pending.current = submit([command], undefined, true)
      .finally(() => { pending.current = null; });
    return pending.current;
  };
  useImperativeHandle(ref, () => ({ dirty: () => Boolean(draft || pending.current), finish }));
  const afterEdit = (action: () => void) => {
    if (!draft) { action(); return; }
    void finish().then(ok => { if (ok) action(); });
  };
  // Called only after confirmation. React may still be displaying the previous project.
  const confirmedCues = () => draft
    ? cues.map(cue => cue.id === draft.cue.id ? draft.cue : cue).sort((a, b) => a.start - b.start)
    : cues;
  const choose = (cue: CaptionCue) => {
    if (keyFor(cue) === selectedId) select(cue);
    else afterEdit(() => select(cue));
  };
  const newCue = () => {
    const confirmed = confirmedCues();
    const start = clock.frame;
    if (confirmed.some((cue) => start >= cue.start && start < cue.end)) {
      setError("A caption already covers the playhead. Select it to edit, or move to an empty gap.");
      return;
    }
    clock.pause();
    const next = confirmed.find((cue) => cue.start > start);
    const end = Math.min(start + Math.max(1, Math.round(2 * fps.num / fps.den)), next?.start ?? Number.MAX_SAFE_INTEGER);
    setSelectedId(null);
    setNewId(crypto.randomUUID());
    setFields({ start: String(start), end: String(end), text: "" });
    setError(null);
  };
  const apply = () => {
    if (!newId) { void finish(); return; }
    const cue = { id: newId, start: fields.start.trim() ? Number(fields.start) : NaN,
      end: fields.end.trim() ? Number(fields.end) : NaN, text: fields.text };
    const problem = validate(cue);
    if (problem) { setError(problem); return; }
    void submit([{ type: "AddCaptionCue", cue }], () => {
      setSelectedId(cue.id);
      setNewId(null);
    });
  };
  const updateDrag = (x: number): CaptionCue | null => {
    const current = drag.current;
    if (!current || current.project !== project || locked) return null;
    const { cue, kind } = current;
    const delta = Math.round((x - current.x) * fps.num / (fps.den * zoom));
    const before = cues.filter((item) => item.id !== cue.id && item.end <= cue.start).at(-1)?.end ?? 0;
    const after = cues.find((item) => item.id !== cue.id && item.start >= cue.end)?.start ?? Number.MAX_SAFE_INTEGER;
    let next: CaptionCue;
    if (kind === "move") {
      const start = Math.max(before, Math.min(cue.start + delta, after - (cue.end - cue.start)));
      next = { ...cue, start, end: start + (cue.end - cue.start) };
    } else if (kind === "start") next = { ...cue, start: Math.max(before, Math.min(cue.start + delta, cue.end - 1)) };
    else next = { ...cue, end: Math.max(cue.start + 1, Math.min(cue.end + delta, after)) };
    setDragCue(next);
    return next;
  };
  const nextCue = selected && cues[cues.findIndex((cue) => cue.id === selected.id) + 1];
  const replaceCaptions = (candidate: { project: Project; cues: CaptionCue[] }) => {
    setImportCandidate(null);
    if (native || candidate.project !== currentProject.current || disabled || dirty) {
      setError("The project or caption draft changed. Import the SRT file again after finishing or cancelling edits.");
      return;
    }
    void submit([
      ...project.captionCues.map((cue): Command => ({ type: "RemoveCaptionCue", cueId: cue.id })),
      ...candidate.cues.map((cue): Command => ({ type: "AddCaptionCue", cue })),
    ], () => { setSelectedId(null); setNewId(null); setNotice(`Imported ${candidate.cues.length} captions. Undo restores the previous lane.`); });
  };
  const importSrt = async (file: File) => {
    if (native) return;
    const owner = project;
    const generation = ++readGeneration.current;
    setReading(true); setError(null); setNotice(null);
    try {
      if (file.size > MAX_SRT_BYTES) throw new Error("Choose a UTF-8 SRT file no larger than 2 MiB.");
      const buffer = await file.arrayBuffer();
      const result = parseSrt(new TextDecoder("utf-8", { fatal: true }).decode(buffer), fps, () => `caption_${crypto.randomUUID()}`);
      if (generation !== readGeneration.current) return;
      if (!result.ok) { setError(result.message); return; }
      const candidate = { project: owner, cues: result.cues };
      if (owner.captionCues.length) setImportCandidate(candidate);
      else replaceCaptions(candidate);
    } catch (failure) {
      if (generation === readGeneration.current) setError(`SRT import failed: ${failure instanceof Error ? failure.message : "The file could not be read."} Existing captions were not changed.`);
    } finally {
      if (generation === readGeneration.current) setReading(false);
    }
  };
  const exportSrt = () => {
    setError(null); setNotice(null);
    try {
      const content = serializeSrt(confirmedCues(), fps);
      const url = URL.createObjectURL(new Blob([content], { type: "application/x-subrip;charset=utf-8" }));
      try {
        const link = document.createElement("a");
        link.href = url;
        link.download = `${project.name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 60) || "captions"}.srt`;
        document.body.append(link);
        try { link.click(); } finally { link.remove(); }
        setNotice("SRT download requested. Check your downloads.");
      } finally { window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
    } catch (failure) {
      setError(`SRT export failed: ${failure instanceof Error ? failure.message : "The download could not be prepared."}`);
    }
  };
  const mutateSelected = (action: "delete" | "split" | "merge") => {
    if (!selected) return;
    if (action === "delete") {
      void submit([{ type: "RemoveCaptionCue", cueId: selected.id }], () => setSelectedId(null));
    } else if (action === "split") {
      const frame = clock.frame;
      if (frame <= selected.start || frame >= selected.end) {
        setError("Move the playhead inside the selected caption to split it.");
        return;
      }
      void submit([{ type: "SetCaptionCue", cue: { ...selected, end: frame } },
        { type: "AddCaptionCue", cue: { ...selected, id: crypto.randomUUID(), start: frame } }]);
    } else if (nextCue) {
      const text = `${selected.text}\n${nextCue.text}`;
      if (text.length > 2000) { setError("Merged caption text would exceed 2000 characters."); return; }
      void submit([{ type: "RemoveCaptionCue", cueId: nextCue.id },
        { type: "SetCaptionCue", cue: { ...selected, end: nextCue.end, text } }]);
    }
  };

  return <section className={`caption-workspace${expanded ? " expanded" : ""}`} aria-label={native ? "Dialogue" : "Captions"}
    onBlur={event => {
      if (!draft || locked || (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) return;
      void finish();
    }}
    onKeyDown={(event) => {
      // Caption focus must never delete/split a media clip. Global Undo/Redo still works outside text fields.
      if (!event.ctrlKey && !event.metaKey && ["s", "S", "Delete", "Backspace", "Escape"].includes(event.key)) event.stopPropagation();
      if (event.key === "Escape") { cancelDrag(); if (!failed) setError(null); }
    }}>
    <div className="caption-heading">
      <button disabled={Boolean(expanded && draft && (locked || blocked))} aria-expanded={expanded} aria-controls={expanded ? "caption-workspace-body" : undefined} onClick={() => {
        if (!expanded) { onExpand?.(); setExpanded(true); }
        else afterEdit(() => setExpanded(false));
      }}>{expanded ? "Collapse" : "Expand"} {native ? "Dialogue" : "captions"}</button>
      <span>{cues.length} {cues.length === 1 ? "cue" : "cues"}</span>
      {native && <span role="status">Preview stacks Dialogue using the default style. Timing edits and export are unavailable.</span>}
      {!native && expanded && <button disabled={locked || blocked} onClick={() => afterEdit(newCue)}>New caption at playhead</button>}
      {!native && expanded && <>
        <button disabled={locked || dirty} onClick={() => fileInput.current?.click()}>Import SRT</button>
        <input ref={fileInput} type="file" accept=".srt,application/x-subrip" hidden aria-label="Import SRT file"
          disabled={locked || dirty} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file && !locked && !dirty) void importSrt(file);
          }} />
        <button disabled={locked || blocked || !cues.length} onClick={() => afterEdit(exportSrt)}>Export SRT</button>
        {dirty
          ? <span role="status">{newId ? "Add caption or Cancel draft before switching or starting another caption."
            : failed ? "Retry or cancel the draft before switching captions."
            : blocked ? "Correct or cancel the draft before switching captions."
            : "Leaving Captions or switching cues saves text and timing together."}</span>
          : <span className="muted">Video export: enable Burn in captions to include saved cues.</span>}
      </>}
    </div>
    {!native && <div className={`caption-axis${expanded ? "" : " density"}`} aria-label="Caption timeline"
      onWheel={(event) => {
        const delta = event.deltaX || (event.shiftKey ? event.deltaY : 0);
        if (delta) { event.preventDefault(); onScroll(delta); }
      }}>
      <div className="caption-axis-content" style={{ width, transform: `translateX(${-scrollLeft}px)` }}>
        {cues.map((saved) => {
          const cue = dragCue?.id === saved.id ? dragCue : saved;
          return <div key={cue.id} className={`caption-block${selectedId === cue.id ? " selected" : ""}`}
            style={{ left: labelWidth + framesToPx(cue.start, fps, zoom), width: framesToPx(cue.end - cue.start, fps, zoom) }}
            data-caption-id={cue.id} title={`${formatTimecode(cue.start, fps)} - ${formatTimecode(cue.end, fps)}: ${cue.text}`}
            onPointerDown={(event) => {
              if (!expanded || locked || dirty || event.button !== 0) return;
              event.preventDefault();
              choose(saved);
              const edge = (event.target as HTMLElement).closest<HTMLElement>("[data-caption-edge]")?.dataset.captionEdge;
              drag.current = { cue: saved, kind: edge === "start" || edge === "end" ? edge : "move",
                x: event.clientX, pointerId: event.pointerId, project };
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => { if (drag.current?.pointerId === event.pointerId) updateDrag(event.clientX); }}
            onPointerUp={(event) => {
              const current = drag.current;
              if (current?.pointerId !== event.pointerId) return;
              const next = updateDrag(event.clientX);
              cancelDrag();
              if (next && (next.start !== current.cue.start || next.end !== current.cue.end)) {
                const problem = validate(next);
                if (problem) setError(problem);
                else void submit([{ type: "SetCaptionCue", cue: next }]);
              }
            }}
            onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag}>
            {expanded && <>
              <button className="caption-select" disabled={selectionDisabled(saved)} onClick={() => choose(saved)} aria-label={`Select caption: ${saved.text}`}
                title="Select caption. Finish editing text and timing before dragging.">{cue.text}</button>
              <button className="tl-trim-handle left" data-caption-edge="start" disabled={locked || dirty}
                aria-label={`Retime caption start: ${saved.text}`} />
              <button className="tl-trim-handle right" data-caption-edge="end" disabled={locked || dirty}
                aria-label={`Retime caption end: ${saved.text}`} />
            </>}
          </div>;
        })}
        <div className="tl-playhead" ref={head} aria-hidden="true" />
      </div>
      <span className="caption-axis-label" style={{ width: labelWidth }}>Captions</span>
    </div>}
    {expanded && <div id="caption-workspace-body" className="caption-body">
      <div className="caption-list" aria-label={native ? "Dialogue cues" : "Caption text list"}>
        {cues.length === 0 && <p className="muted">{native ? "No Dialogue cues." : "Move the playhead, then add a caption."}</p>}
        {cues.map((cue) => <button key={keyFor(cue)} disabled={selectionDisabled(cue)} aria-pressed={selectedId === keyFor(cue)} onClick={() => choose(cue)}>
          {native ? dialogueLabel(cue, true) : <span className="muted">{formatTimecode(cue.start, fps)} - {formatTimecode(cue.end, fps)}</span>}
          <span>{cue.text}</span>
        </button>)}
      </div>
      <form className="caption-editor" aria-label={native ? "Dialogue editor" : "Caption editor"} noValidate onSubmit={(event) => { event.preventDefault(); if (!locked) apply(); }}>
        {selected || newId ? <>
          {native && selected ? <>
            {dialogueLabel(selected)}
            {matches.length > 0 && <div className="dialogue-overlaps">
              {matches.map(({ entry, milliseconds }) => <div key={entry.id}>
                Overlaps {entry.speakerName && speaker(entry.speakerName)} Row {(rows.get(entry.trackId)?.order ?? 0) + 1}
                {" for "}{overlapDuration(milliseconds)} ms · {entry.text}
              </div>)}
            </div>}
            <div className="muted">{selected.locked ? "Read only." : "Switch cues or leave Dialogue to save."}</div>
          </> : <div className="caption-timing">
            <label>Start frame<input type="number" step="1" min="0" aria-label="Caption start frame" disabled={locked}
              value={fields.start} onChange={(event) => edit({ ...fields, start: event.target.value })} /></label>
            <label>End frame (exclusive)<input type="number" step="1" min="1" aria-label="Caption end frame" disabled={locked}
              value={fields.end} onChange={(event) => edit({ ...fields, end: event.target.value })} /></label>
            <span className="muted">{fps.num}/{fps.den} fps</span>
          </div>}
          <label>{native ? "Dialogue text" : "Caption text"}<textarea readOnly={selected?.locked} disabled={locked} maxLength={2000}
            value={fields.text} onChange={(event) => edit({ ...fields, text: event.target.value })} /></label>
          <div className="caption-actions">
            {newId && <button type="submit" disabled={locked}>Add caption</button>}
            {draft?.failed && <button type="button" disabled={locked} onClick={() => void finish(true)}>{native ? "Retry edit" : "Retry caption"}</button>}
            {(!native || dirty) && <button type="button" disabled={locked} onClick={() => {
              setNewId(null); setError(null); setFailed(false);
              if (selected) setFields(fieldsFor(selected));
            }}>Cancel draft</button>}
            {!native && selected && <>
              <button type="button" disabled={locked || dirty} onClick={() => mutateSelected("delete")}>Delete caption</button>
              <button type="button" disabled={locked || dirty} onClick={() => mutateSelected("split")}
                title="Split at the playhead; both halves keep the text for you to edit.">Split caption</button>
              <button type="button" disabled={locked || dirty || !nextCue} onClick={() => mutateSelected("merge")}
                title="Join with the next chronological cue, including any gap; text is joined with a newline.">Merge with next</button>
            </>}
          </div>
        </> : <p className="muted">{native ? "Select a Dialogue cue to review its text." : "Select a cue to edit its text and timing."}</p>}
        {(error || draft?.problem) && <p role="alert" className="error">{error ?? draft?.problem}</p>}
        {reading && <p role="status">Reading SRT...</p>}
        {notice && <p role="status">{notice}</p>}
      </form>
    </div>}
    {!native && importCandidate && <Modal label="Replace captions" dismissible={!busy} onClose={() => setImportCandidate(null)}>
      <h2>Replace existing captions?</h2>
      <p>Replace {project.captionCues.length} saved captions with {importCandidate.cues.length} imported cues?
        Media clips will not change. Times are rounded to the nearest project frame; markup stays literal text.
        This is one Undo step.</p>
      <button data-modal-initial-focus onClick={() => setImportCandidate(null)}>Cancel</button>
      <button disabled={locked || dirty} onClick={() => replaceCaptions(importCandidate)}>Replace captions</button>
    </Modal>}
  </section>;
}
