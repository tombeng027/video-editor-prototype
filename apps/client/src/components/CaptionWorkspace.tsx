import { createPortal } from "react-dom";
import { timedTextSlots, retimeText, timedTextTracks, transcriptFromTracks } from "@ve/timeline-core";
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { TimedTextTrackLabel } from "./TimedTextTrackLabel.js";

import { CaptionCueSchema, captionCuesError, LEGACY_DIALOGUE_ID, type CaptionCue, type Command, type Project } from "@ve/schema";
import { analyzeDialogueOverlaps, formatDialogueTimestamp, formatTimecode, MAX_SRT_BYTES, parseSrt, serializeSrt } from "@ve/timeline-core";
import type { PlayheadClock } from "../clock.js";
import { framesToPx } from "../timelineMath.js";
import { useClockTick } from "../useClock.js";
import { useDialogueOverlapPreference } from "../useDialogueOverlapPreference.js";
import { DialogueImport, type OpenSubtitle } from "./DialogueImport.js";
import { Modal } from "./Modal.js";
import { captionAppearance } from "../dialogueLayout.js";

export type CaptionEdit = { openSubtitle: OpenSubtitle; deleteSelection: () => boolean; dirty: () => boolean; finish: () => Promise<boolean>; clearSelection: () => void };
export type CaptionDraft = { cue: CaptionCue; problem: string | null; failed: boolean };
export type TextTools = {
  host: HTMLDivElement | null;
  open: boolean;
  setOpen: (open: boolean) => void;
  inspect: () => void;
};
type Props = {
  textTools?: TextTools | undefined;
  inspector?: HTMLDivElement | null;
  laneHost?: HTMLDivElement | null;
  onCueSelection?: (active: boolean, canDelete: boolean) => void;
  config?: import("../engine.js").EngineConfig;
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
  onExpand?: (expanded: boolean) => void;
  fromTitle?: (select: () => void) => void;
  selectedTitleId?: string;
  onTitle?: (trackId: string, id: string) => void;
};
const OVERLAP_BADGE_MS = 100;
const overlapDuration = (ms: number) => {
  if (ms < 1) return "<1";
  if (ms < OVERLAP_BADGE_MS && Math.round(ms) === OVERLAP_BADGE_MS) return "<" + OVERLAP_BADGE_MS;
  return String(Math.round(ms));
};
type Item = CaptionCue & { startOffset?: number; endOffset?: number; trackId?: string; locked?: boolean; speakerName?: string; interval?: string };
const keyFor = (cue: Item) => cue.trackId === undefined ? cue.id : JSON.stringify([cue.trackId, cue.id]);
type Fields = { start: string; end: string; text: string };
type Drag = { cue: Item; kind: "move" | "start" | "end"; x: number; pointerId: number; project: Project };
function SubtitleColor({ value, disabled, overridden, onCommit }: {
  value: string; disabled: boolean; overridden: boolean; onCommit: (color: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  // Chromium fires input throughout the picker gesture and change on acceptance.
  useEffect(() => {
    const node = input.current!;
    const commit = () => {
      const color = node.value;
      node.value = value;
      if (!disabled && color !== value.toLowerCase()) onCommit(color);
    };
    node.addEventListener("change", commit);
    return () => node.removeEventListener("change", commit);
  }, [value, disabled, onCommit]);
  return <details className="subtitle-timing">
    <summary>Typography</summary>
    <div className="caption-timing">
      <label>Text color<input ref={input} type="color" key={value} defaultValue={value} disabled={disabled} /></label>
      <button type="button" disabled={disabled || !overridden} onClick={() => onCommit(null)}>Reset color</button>
    </div>
  </details>;
}

const fieldsFor = (cue: CaptionCue): Fields => ({ start: String(cue.start), end: String(cue.end), text: cue.text });

export function CaptionWorkspace({ inspector, laneHost, onCueSelection, config, ref, onDraft, project, clock, zoom, width, labelWidth, scrollLeft, onScroll, onCommands,
  disabled = false, onExpand, fromTitle, selectedTitleId, onTitle, textTools }: Props) {
  const openSubtitle = useRef<OpenSubtitle>(null);
  const [localOpen, setOpen] = useState(false);
  const expanded = textTools?.open ?? localOpen;
  const setExpanded = (open: boolean) => {
    if (open === expanded) return;
    if (textTools) textTools.setOpen(open);
    else setOpen(open);
    onExpand?.(open);
  };
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [destination, setDestination] = useState("");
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
  const [dragCue, setDragCue] = useState<Item | null>(null);
  const head = useRef<HTMLDivElement>(null);
  const native = "dialogueTracks" in project;
  const { enabled: showOverlaps } = useDialogueOverlapPreference();
  const fps = project.settings.fps;
  const tracks = useMemo(() => native || expanded ? timedTextTracks(project) : [], [project, native, expanded]);
  const titles = useMemo(() => new Map(tracks.filter(row => row.kind === "title").map(row => [row.id, row])), [tracks]);
  const titleCount = [...titles.values()].reduce((total, track) => total + track.clips.length, 0);
  const transcript = useMemo(() => transcriptFromTracks(tracks), [tracks]);
  const activeTitle = transcript.find(entry => entry.kind === "title" && entry.id === selectedTitleId);
  const rows = useMemo(() => new Map(native ? tracks.filter(row => row.kind === "dialogue")
    .map(row => [row.id, row] as const) : []), [tracks, native]);
  const { cues, overlaps } = useMemo<{ cues: Item[]; overlaps: ReturnType<typeof analyzeDialogueOverlaps> | null }>(() => {
    if (!native) return { cues: [...project.captionCues].sort((a, b) => a.start - b.start), overlaps: null };
    const dialogue = transcript.filter(entry => entry.kind === "dialogue");
    const items: Item[] = dialogue.map(entry => ({
      ...entry,
      interval: formatDialogueTimestamp(entry.start, fps, entry.startOffset) + " → " +
        formatDialogueTimestamp(entry.end, fps, entry.endOffset),
    }));
    return { cues: items, overlaps: showOverlaps ? analyzeDialogueOverlaps(dialogue, fps, OVERLAP_BADGE_MS) : null };
  }, [project, native, fps, showOverlaps, transcript]);
  const byKey = useMemo(() => new Map(expanded ? cues.map(cue => [keyFor(cue), cue]) : []), [expanded, cues]);
  const target = rows.get(destination) ?? (newId ? undefined : [...rows.values()].find(row => !row.locked));
  const selected = cues.find(cue => keyFor(cue) === selectedId);
  const activeRow = selected?.trackId ? rows.get(selected.trackId) : undefined;
  const activeClip = activeRow?.clips.find(clip => clip.id === selected?.id);
  const editingCue = Boolean(selected || newId);
  useEffect(() => {
    if (inspector?.parentElement && (selectedId || newId)) inspector.parentElement.scrollTop = 0;
  }, [selectedId, newId, inspector]);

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
      const changed = cue.start !== selected.start || cue.end !== selected.end;
      const problem = changed && !CaptionCueSchema.safeParse(cue).success
        ? "Enter nonblank text and whole frames with start before end."
        : selected.locked ? "This row is locked." : CaptionCueSchema.shape.text.safeParse(fields.text).success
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
  const canDelete = Boolean(selected && !selected.locked && !locked && !dirty);
  useEffect(() => { onCueSelection?.(editingCue, canDelete); }, [editingCue, canDelete, onCueSelection]);
  // During a Title draft allow a selection request, never a drag or mutation.
  const selectionLocked = busy || reading || (disabled && !fromTitle);
  const selectionDisabled = (cue: CaptionCue) => selectionLocked || (blocked && keyFor(cue) !== selectedId);
  const preserveTitleFocus = (event: React.MouseEvent) => { if (fromTitle) event.preventDefault(); };
  const edit = (next: Fields) => { setError(null); setFailed(false); setFields(next); };
  const savedStart = selected?.start;
  const savedEnd = selected?.end;
  const savedText = selected?.text;
  const newSaved = newId && cues.find(cue => cue.id === newId);

  useEffect(() => {
    if (newId) {
      if (newSaved) {
        setSelectedId(keyFor(newSaved));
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
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && drag.current) { event.preventDefault(); cancelDrag(); }
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [cancelDrag]);
  const placeHead = useCallback(() => {
    if (head.current) head.current.style.left = `${labelWidth + framesToPx(clock.position, fps, zoom)}px`;
  }, [clock, labelWidth, fps, zoom]);
  useClockTick(clock, placeHead);

  const select = (cue: Item) => {
    clock.pause();
    clock.seek(cue.start);
    if (cue.trackId) setDestination(cue.trackId);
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
      : native && selected?.trackId ? { type: "EditDialogueCue", trackId: selected.trackId, cue: {
        ...draft.cue, startOffset: draft.cue.start === selected.start ? selected.startOffset : undefined,
        endOffset: draft.cue.end === selected.end ? selected.endOffset : undefined,
      } } : { type: "SetCaptionCue", cue: draft.cue };
    pending.current = submit([command], undefined, true)
      .finally(() => { pending.current = null; });
    return pending.current;
  };
  useImperativeHandle(ref, () => ({
    openSubtitle: (source, trackId) => openSubtitle.current?.(source, trackId) ?? false,
    deleteSelection: () => {
      if (!selected && !newId) return false;
      if (selected && canDelete) {
        if (selected.trackId) void submit([{ type: "RemoveDialogueCue", trackId: selected.trackId, cueId: selected.id }]);
        else mutateSelected("delete");
      }
      return true;
    },
    dirty: () => Boolean(newId || draft || pending.current),
    finish: () => {
      if (!newId) return finish();
      setError("Add the new caption or cancel its draft before switching.");
      if (textTools) textTools.inspect();
      else setExpanded(true);
      return Promise.resolve(false);
    },
    clearSelection: () => { cancelDrag(); setSelectedId(null); },
  }));
  const afterEdit = (action: () => void) => {
    if (!draft) { action(); return; }
    void finish().then(ok => { if (ok) action(); });
  };
  // Called only after confirmation. React may still be displaying the previous project.
  const confirmedCues = () => draft
    ? cues.map(cue => cue.id === draft.cue.id ? draft.cue : cue).sort((a, b) => a.start - b.start)
    : cues;
  const choose = (cue: CaptionCue, inspect = false) => {
    const activate = () => { select(cue); if (inspect) textTools?.inspect(); };
    if (fromTitle) fromTitle(activate);
    else if (keyFor(cue) === selectedId) activate();
    else afterEdit(activate);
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
    if (fromTitle) { fromTitle(() => beginNew(start, next)); return; }
    beginNew(start, next);
  };
  const beginNew = (start: number, next?: CaptionCue) => {
    textTools?.inspect();
    const end = Math.min(start + Math.max(1, Math.round(2 * fps.num / fps.den)), next?.start ?? Number.MAX_SAFE_INTEGER);
    setSelectedId(null);
    setNewId(crypto.randomUUID());
    setFields({ start: String(start), end: String(end), text: "" });
    setError(null);
  };
  const addOnRow = (trackId: string) => {
    if (locked || blocked || rows.get(trackId)?.locked !== false) return;
    clock.pause();
    const start = clock.frame;
    const begin = () => { setDestination(trackId); beginNew(start); };
    afterEdit(() => { if (fromTitle) fromTitle(begin); else begin(); });
  };
  const apply = () => {
    if (!newId) { void finish(); return; }
    const cue = { id: newId, start: fields.start.trim() ? Number(fields.start) : NaN,
      end: fields.end.trim() ? Number(fields.end) : NaN, text: fields.text };
    const problem = native ? captionCuesError([cue]) : validate(cue);
    if (problem) { setError(problem); return; }
    // Explicit Add owns this draft, just as finish owns an existing cue.
    if (native && (!target || target.locked)) { setError("Choose an unlocked subtitle track."); return; }
    void submit([native ? { type: "AddDialogueCue", trackId: target!.id, cue } : { type: "AddCaptionCue", cue }], () => {
      setSelectedId(native ? keyFor({ ...cue, trackId: target!.id }) : cue.id);
      setNewId(null);
    }, true);
  };
  const updateDrag = (x: number): Item | null => {
    const current = drag.current;
    if (!current || current.project !== project || locked) return null;
    const { cue, kind } = current;
    const delta = Math.round((x - current.x) * fps.num / (fps.den * zoom));
    if (cue.trackId) {
      if (cue.locked || dirty || !native) return null;
      const next = { ...cue, ...retimeText(cue, kind, delta) };
      setDragCue(next);
      return next;
    }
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

  const integrated = inspector !== undefined;
  const legacyRow = !native && (!integrated || cues.length > 0) && <div className={`caption-axis${integrated || expanded ? "" : " density"}`} aria-label="Caption timeline"
      onKeyDown={event => { if (event.key === "Escape") { cancelDrag(); event.stopPropagation(); } }}
      onWheel={(event) => {
        if (integrated) return;
        const delta = event.deltaX || (event.shiftKey ? event.deltaY : 0);
        if (delta) { event.preventDefault(); onScroll(delta); }
      }}>
      <div className="caption-axis-content" style={{ width, transform: integrated ? undefined : `translateX(${-scrollLeft}px)` }}>
        {cues.map((saved) => {
          const cue = dragCue?.id === saved.id ? dragCue : saved;
          return <div key={cue.id} className={`caption-block${selectedId === cue.id ? " selected" : ""}`}
            style={{ left: labelWidth + framesToPx(cue.start, fps, zoom), width: framesToPx(cue.end - cue.start, fps, zoom) }}
            data-caption-id={cue.id} title={`${formatTimecode(cue.start, fps)} - ${formatTimecode(cue.end, fps)}: ${cue.text}`}
            onPointerDown={(event) => {
              if ((!integrated && !expanded) || locked || dirty || event.button !== 0) return;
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
            {(integrated || expanded) && <>
              <button className="caption-select" disabled={selectionDisabled(saved)} onMouseDown={preserveTitleFocus} onClick={() => choose(saved)} aria-label={`Select caption: ${saved.text}`}
                data-hint="Select caption. Finish editing text and timing before dragging.">{cue.text}</button>
              <button className="tl-trim-handle left" data-caption-edge="start" disabled={locked || dirty}
                aria-label={`Retime caption start: ${saved.text}`} />
              <button className="tl-trim-handle right" data-caption-edge="end" disabled={locked || dirty}
                aria-label={`Retime caption end: ${saved.text}`} />
            </>}
          </div>;
        })}
        {!integrated && <div className="tl-playhead" ref={head} aria-hidden="true" />}
      </div>
      <span className="caption-axis-label" style={{ width: labelWidth }}>Subtitles</span>
    </div>;
  // Display simultaneous lines without rewriting their saved times.
  const subtitleRows = useMemo(() => {
    const groups = new Map<string, Item[]>();
    for (const cue of cues) {
      if (!cue.trackId) continue;
      const list = groups.get(cue.trackId) ?? [];
      list.push(cue);
      groups.set(cue.trackId, list);
    }
    return [...rows.values()].sort((a, b) => b.order - a.order).map(row => {
      const spans = (groups.get(row.id) ?? []).map(saved => {
        const cue = dragCue && keyFor(dragCue) === keyFor(saved) ? dragCue : saved;
        return { id: saved.id, cue, saved, start: cue.start, end: Math.max(cue.start + 1, cue.end) };
      });
      const { positions, count } = timedTextSlots(spans);
      return { row, spans, positions, height: Math.max(52, count * 28) };
    });
  }, [rows, cues, dragCue]);
  const timelineRows = native ? subtitleRows.map(({ row, spans, positions, height }) =>
    <div key={row.id} className={`tl-lane subtitle-row${row.locked ? " locked-track" : ""}${(newId ? destination : selected?.trackId) === row.id ? " selected-track" : ""}`}
      style={{ minHeight: Math.max(56, height) }}>
      <TimedTextTrackLabel key={row.name} kind="subtitle" track={row} project={project}
        disabled={locked || dirty} onCommand={command => void submit([command])} onAdd={() => addOnRow(row.id)} />
      {spans.map(({ cue, saved }) => {
        const i = positions.get(saved.id)!;
        const pixels = Math.max(3, framesToPx(cue.end - cue.start, fps, zoom));
        const editable = !locked && !dirty && !row.locked && !selectionDisabled(saved);
        return <div key={keyFor(cue)} className={"caption-block subtitle-clip" + (selectedId === keyFor(cue) ? " selected" : "")}
          style={{ top: 2 + i * 28, left: labelWidth + framesToPx(cue.start, fps, zoom), width: pixels }}
          onPointerDown={event => {
            if (!editable || event.button !== 0 || drag.current) return;
            event.preventDefault();
            event.stopPropagation();
            choose(saved);
            const edge = (event.target as HTMLElement).closest<HTMLElement>("[data-caption-edge]")?.dataset.captionEdge;
            drag.current = { cue: saved, kind: edge === "start" || edge === "end" ? edge : "move",
              x: event.clientX, pointerId: event.pointerId, project };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={event => { if (drag.current?.pointerId === event.pointerId) updateDrag(event.clientX); }}
          onPointerUp={event => {
            if (drag.current?.pointerId !== event.pointerId) return;
            const next = updateDrag(event.clientX);
            cancelDrag();
            if (!editable || !next || (next.start === saved.start && next.end === saved.end)) return;
            const { id, text, start, end, startOffset, endOffset } = next;
            void submit([{ type: "EditDialogueCue", trackId: row.id, cue: { id, text, start, end, startOffset, endOffset } }]);
          }}
          onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag}>
          <button type="button" className="caption-select" aria-pressed={selectedId === keyFor(cue)}
            disabled={selectionDisabled(saved)} title={saved.interval + " · " + saved.text}
            onMouseDown={preserveTitleFocus} onClick={() => choose(saved)}>{saved.text}</button>
          {editable && pixels >= 24 && <>
            <button type="button" className="tl-trim-handle left" data-caption-edge="start" aria-label={"Trim subtitle start: " + saved.text} />
            <button type="button" className="tl-trim-handle right" data-caption-edge="end" aria-label={"Trim subtitle end: " + saved.text} />
          </>}
        </div>;
      })}
    </div>) : legacyRow;
  // Keep selection and draft handling in one place even when the browser
  // and inspector are mounted in different workspace panels.
  const browse = (content: React.ReactNode) => !textTools ? content :
    expanded && textTools.host ? createPortal(content, textTools.host) : null;
  const panel = <section className={`caption-workspace${expanded && !textTools ? " expanded" : ""}`} aria-label="Text tools"
    onBlur={event => {
      if (!draft || locked || (event.relatedTarget instanceof Node && (event.currentTarget.contains(event.relatedTarget) || laneHost?.contains(event.relatedTarget) || textTools?.host?.contains(event.relatedTarget)))) return;
      void finish();
    }}
    onKeyDown={(event) => {
      // Caption focus must never delete/split a media clip. Global Undo/Redo still works outside text fields.
      if (!event.ctrlKey && !event.metaKey && ["s", "S", "Delete", "Backspace", "Escape"].includes(event.key)) event.stopPropagation();
      if (event.key === "Escape") { cancelDrag(); if (!failed) setError(null); }
    }}>
    {browse(<div className="caption-heading">
      {textTools && <h2>Text &amp; Subtitles</h2>}
      <button disabled={Boolean(expanded && draft && (locked || blocked))} aria-expanded={expanded} aria-controls={expanded && !textTools ? "caption-workspace-body" : undefined} onClick={() => {
        if (!expanded) setExpanded(true);
        else afterEdit(() => setExpanded(false));
      }}>{expanded ? "Close list" : "Text list"}</button>
      {expanded && <span>{titleCount} {titleCount === 1 ? "text clip" : "text clips"}</span>}
      {expanded && <span>{cues.length} {cues.length === 1 ? "cue" : "cues"}</span>}
      {native && expanded && <span role="status">Preview stacks subtitles automatically. Choose outputs in Export.</span>}

      {native && expanded && rows.size > 0 && <>
        <label>Destination<select aria-label="Subtitle destination" disabled={locked || dirty} value={target?.id ?? ""}
          onChange={event => setDestination(event.target.value)}>
          {!target && <option value="">No unlocked track</option>}
          {[...rows.values()].map(row => <option key={row.id} value={row.id} disabled={row.locked}>{row.order + 1} · {row.name}</option>)}
        </select></label>
        <button disabled={selectionLocked || blocked || !target || target.locked} onMouseDown={preserveTitleFocus}
          onClick={() => target && addOnRow(target.id)}>New subtitle at playhead</button>
      </>}
      {!native && expanded && <button disabled={selectionLocked || blocked}
        onMouseDown={preserveTitleFocus} onClick={() => afterEdit(newCue)}>New caption at playhead</button>}
      {!native && expanded && <>
        <button disabled={locked || dirty} onClick={() => fileInput.current?.click()}>{config ? "Replace from SRT" : "Import SRT"}</button>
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
            : "Leaving Text or switching entries saves caption text and timing together."}</span>
          : <span className="muted">Video export: enable Burn in captions to include saved cues.</span>}
      </>}
    </div>)}
    {expanded && browse(<div className="caption-list" role="group" aria-label="Text entries">
        {!transcript.length && <p className="muted">{native ? "No text or subtitles." : "Add text or a caption at the playhead."}</p>}
        {transcript.map(entry => {
          const key = JSON.stringify([entry.kind, entry.trackId, entry.id]);
          if (entry.kind === "title") {
            const track = titles.get(entry.trackId)!;
            return <button key={key} disabled={!onTitle || selectionLocked || blocked}
              aria-pressed={entry === activeTitle} onMouseDown={preserveTitleFocus} onClick={() => onTitle?.(entry.trackId, entry.id)}>
              <span className="text-entry-meta">
                <span className="text-entry-kind title-kind">Text</span>
                <span className="muted">{track.name}{track.video === "hidden" && " · Hidden"}{entry.locked && " · Locked"}</span>
                <span className="muted">{formatTimecode(entry.start, fps)} - {formatTimecode(entry.end, fps)}</span>
              </span>
              <span>{entry.text}</span>
            </button>;
          }
          const cue = byKey.get(native ? keyFor(entry) : entry.id)!;
          return <button key={key} disabled={selectionDisabled(cue)} aria-pressed={selectedId === keyFor(cue)}
            onMouseDown={preserveTitleFocus} onClick={() => choose(cue, true)}>
            <span className="text-entry-meta">
              <span className="text-entry-kind">Subtitle</span>
              {native ? dialogueLabel(cue, true) : <span className="muted">{formatTimecode(cue.start, fps)} - {formatTimecode(cue.end, fps)}</span>}
            </span>
            <span>{cue.text}</span>
          </button>;
        })}
      </div>)}
    {((expanded && !textTools) || selected || newId || error || reading || notice) && <div id="caption-workspace-body" className="caption-body">
      <form className="caption-editor" aria-label={native ? "Subtitle editor" : "Caption editor"} noValidate onSubmit={(event) => { event.preventDefault(); if (!locked) apply(); }}>
        {selected || newId ? <>
          {native && selected ? <>
            {dialogueLabel(selected)}
            {matches.length > 0 && <div className="dialogue-overlaps">
              {matches.map(({ entry, milliseconds }) => <div key={entry.id}>
                Overlaps {entry.speakerName && speaker(entry.speakerName)} Row {(rows.get(entry.trackId)?.order ?? 0) + 1}
                {" for "}{overlapDuration(milliseconds)} ms · {entry.text}
              </div>)}
            </div>}
            <div className="muted">{selected.locked ? "Read only." : "Switch cues or leave Properties to save."}</div>
          </> : null}
          <label>{native ? "Subtitle text" : "Caption text"}<textarea readOnly={selected?.locked} disabled={locked} maxLength={2000}
            value={fields.text} onChange={(event) => edit({ ...fields, text: event.target.value })} /></label>
          {activeRow && activeClip && <SubtitleColor key={selectedId} disabled={locked || dirty || activeRow.locked}
            value={activeClip.style?.color ?? activeRow.style?.color ?? captionAppearance.color!}
            overridden={activeClip.style?.color !== undefined}
            onCommit={color => void submit([{ type: "SetDialogueColor", trackId: activeRow.id, cueId: activeClip.id, color }])} />}
          <details className="subtitle-timing" open={!native || !!newId}>
            <summary>Timing</summary>
            <div className="caption-timing">
              <label>Start frame<input type="number" step="1" min="0" aria-label={native ? "Subtitle start frame" : "Caption start frame"} disabled={locked || selected?.locked}
                value={fields.start} onChange={(event) => edit({ ...fields, start: event.target.value })} /></label>
              <label>End frame (exclusive)<input type="number" step="1" min="1" aria-label={native ? "Subtitle end frame" : "Caption end frame"} disabled={locked || selected?.locked}
                value={fields.end} onChange={(event) => edit({ ...fields, end: event.target.value })} /></label>
              <span className="muted">{fps.num}/{fps.den} fps</span>
            </div>
          </details>
          <div className="caption-actions">
            {newId && <button type="submit" disabled={locked}>{native ? "Add subtitle" : "Add caption"}</button>}
            {native && selected?.trackId && <button type="button" disabled={locked || dirty || selected.locked}
              onClick={() => void submit([{ type: "RemoveDialogueCue", trackId: selected.trackId!, cueId: selected.id }])}>Delete subtitle</button>}
            {draft?.failed && <button type="button" disabled={locked} onClick={() => void finish(true)}>{native ? "Retry edit" : "Retry caption"}</button>}
            {(!native || dirty || newId) && <button type="button" disabled={locked} onClick={() => {
              setNewId(null); setError(null); setFailed(false);
              if (selected) setFields(fieldsFor(selected));
            }}>Cancel draft</button>}
            {!native && selected && <>
              <button type="button" disabled={locked || dirty} onClick={() => mutateSelected("delete")}>Delete caption</button>
              <button type="button" disabled={locked || dirty} onClick={() => mutateSelected("split")}
                data-hint="Split at the playhead; both halves keep the text for you to edit.">Split caption</button>
              <button type="button" disabled={locked || dirty || !nextCue} onClick={() => mutateSelected("merge")}
                data-hint="Join with the next chronological cue, including any gap; text is joined with a newline.">Merge with next</button>
            </>}
          </div>
        </> : activeTitle ? <>
          <strong>{titles.get(activeTitle.trackId)?.name} · Text</strong>
          <p className="muted">{activeTitle.locked ? "This track is locked. Review the title in Properties." : "Edit text, timing and style in Properties."}</p>
          <p className="muted">Text visibility follows its track. Include text in SRT through Export.</p>
        </> : <p className="muted">Select an entry to edit its properties.</p>}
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
    {!integrated && legacyRow}
  </section>;
  const review = config && <DialogueImport ref={openSubtitle} config={config} project={project} disabled={locked || dirty} onCommands={onCommands} />;
  if (!integrated) return <>{review}{panel}</>;
  return <>
    {review && createPortal(review, document.body)}
    {inspector && createPortal(panel, inspector)}
    {laneHost && createPortal(timelineRows, laneHost)}
  </>;
}
