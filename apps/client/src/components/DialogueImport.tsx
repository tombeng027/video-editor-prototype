import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { SubtitleSource } from "@ve/schema";
import { dialogueRows, type Command, type DialogueReviewResponse, type Project } from "@ve/schema";
import { formatSrtTime, MAX_SRT_BYTES } from "@ve/timeline-core";
import type { EngineConfig } from "../engine.js";
import { cancelDialogue, reviewDialogue } from "../projectApi.js";
import { Modal } from "./Modal.js";

export type OpenSubtitle = (source: SubtitleSource, trackId?: string) => boolean;
type Props = {
  ref?: React.Ref<OpenSubtitle>;
  config: EngineConfig;
  project: Project;
  disabled: boolean;
  onCommands: (commands: Command[]) => Promise<boolean>;
};

export function DialogueImport({ config, project, disabled, onCommands, ref }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<{ file: File | SubtitleSource; owner: Project }>();
  const [preview, setPreview] = useState<DialogueReviewResponse>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState(true);
  const [target, setTarget] = useState("");
  const [group, setGroup] = useState(false);
  const [speakers, setSpeakers] = useState(false);
  const [revision, refresh] = useState(0);
  const stale = source && source.owner !== project;
  const change = () => { setPreview(undefined); setError(""); refresh(n => n + 1); };
  const open = (file: File | SubtitleSource, trackId = "") => {
    if (disabled || saving || source) return false;
    setTitle(true); setTarget(trackId); setGroup(false); setSpeakers(false);
    change(); setSource({ file, owner: project });
    return true;
  };
  useImperativeHandle(ref, () => open);
  useEffect(() => {
    if (!source || stale) return;
    let active = true;
    let token: string | undefined;
    async function read(file: File | SubtitleSource) {
      setBusy(true);
      try {
        if ("size" in file && file.size > MAX_SRT_BYTES) throw new Error("Choose a UTF-8 SRT file no larger than 2 MiB.");
        const text = "id" in file ? "" : new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
        if (!active) return;
        const response = await reviewDialogue(config, {
          projectId: project.id, updatedAt: project.updatedAt, fileName: file.name, text,
          sourceId: "id" in file ? file.id : undefined,
          title, bySpeaker: group, createSpeakers: speakers, target: target || undefined,
        });
        if (!response.ok) throw new Error(response.message);
        token = response.data.approval?.token;
        if (active) setPreview(response.data);
        else if (token) void cancelDialogue(config, token);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Could not review the SRT file.");
      } finally {
        if (active) setBusy(false);
      }
    }
    void read(source.file);
    return () => { active = false; if (token) void cancelDialogue(config, token); };
  }, [source, project, stale, revision, title, target, speakers, group, config]);

  const apply = async () => {
    if (!preview?.approval || stale || busy || saving || disabled) return;
    setSaving(true);
    try {
      if (await onCommands([preview.approval])) setSource(undefined);
      else { setPreview(undefined); setError("Import unconfirmed. Check project status before reviewing again."); }
    } finally { setSaving(false); }
  };
  return <>
    <button disabled={disabled} onClick={() => input.current?.click()}>Import SRT</button>
    <input hidden type="file" ref={input} accept=".srt,application/x-subrip" aria-label="Add SRT file"
      disabled={disabled} onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file || disabled) return;
        open(file);
      }} />
    {source && <Modal label="Review SRT import" dismissible={!saving} onClose={() => setSource(undefined)}>
      <h2>Review SRT import</h2>
      <p>{source.file.name}</p>
      <fieldset disabled={busy || saving || !!stale}>
        <legend>Destination</legend>
        <label>Import as<select value={title ? "title" : "dialogue"} onChange={event => {
          setTitle(event.target.value === "title"); setTarget(""); setGroup(false); setSpeakers(false); change();
        }}><option value="title">Text</option><option value="dialogue">Subtitles (optional burn-in)</option></select></label>
        <label>{title ? "Text" : "Subtitle"} track<select value={target} onChange={e => { setTarget(e.target.value); setGroup(false); change(); }}>
          <option value="">{title ? "New tracks as needed" : "New track"}</option>
          {(title ? project.textTracks : dialogueRows(project)).map(row => <option key={row.id} value={row.id} disabled={row.locked}>
            {row.name}{row.locked ? " (locked)" : ""}
          </option>)}
        </select></label>
        {!title && <><label className="check"><input type="checkbox" disabled={!!target} checked={group}
          onChange={e => { setGroup(e.target.checked); change(); }} />Group new tracks by speaker labels</label>
        <label className="check"><input type="checkbox" checked={speakers}
          onChange={e => { setSpeakers(e.target.checked); change(); }} />Create suggested speaker records</label>
        <p>Labels are suggestions. Words stay intact. Check timing below.</p></>}
        <p>{title
          ? "Use Text for styled titles and graphics. Visible text appears in the video. Choose Subtitles for optional burn-in or timing shorter than one frame."
          : "Use Subtitles for speech. Keep precise timing and choose at export whether to include the words in the video, save an SRT, or both."}</p>
      </fieldset>
      {stale ? <p role="alert">Project changed. Close and select the file again.</p>
        : busy ? <p role="status">Checking subtitles…</p>
        : error ? <p role="alert">{error} <button onClick={change}>Review again</button></p>
        : preview && <>
          <p>{preview.count} cues · {formatSrtTime(BigInt(preview.startMs))} – {formatSrtTime(BigInt(preview.endMs))}</p>
          {preview.titleSummary && <p>{preview.titleSummary}</p>}
          {title && !target && <p>
            {preview.rows.length} new Text {preview.rows.length === 1 ? "track" : "tracks"}.
            {preview.rows.length > 1 && " Overlapping cues use separate tracks. Check their positions in Preview."}
          </p>}
          {title && target && (preview.overlaps > 0 || preview.concurrentTitles > 0) &&
            <p>Simultaneous clips share the chosen track in separate timeline lanes. Check their positions in Preview.</p>}
          <p>Keeping {preview.preservedTitles} text clips and {preview.preservedDialogue} existing cues. Nothing will be replaced.</p>
          <ul>{preview.rows.map((row, i) => <li key={i}>{row.fresh ? "New" : "Existing"} · {row.name} · {row.count} {row.count === 1 ? "cue" : "cues"}
            {row.locked && " (locked)"}{row.conflicts > 0 && ` · ${row.conflicts} conflicts. Choose a new track.`}</li>)}</ul>
          {!!preview.speakers.length && <p>Suggested speakers · {preview.speakers.join(", ")}</p>}
          <p>Incoming cues overlapping other incoming cues · {preview.overlaps}. Concurrent with text · {preview.concurrentTitles}.
            Concurrent with existing subtitles · {preview.concurrentDialogue}.</p>
          {!!preview.srtOnly && <p>{preview.srtOnly} cues have no video frame and remain available in SRT.</p>}
          {!!preview.timingChanges && <p role="status">{preview.timingChanges} cues round to project frames.
            Largest change · {preview.maxShiftMs} ms. {preview.maxShiftMs > 100 && "Exceeds 100 ms. Import paused."}</p>}
        </>}
      <div className="modal-actions"><button disabled={saving} onClick={() => setSource(undefined)}>Cancel</button>
      <button disabled={disabled || !!stale || busy || saving || !preview?.approval || preview.maxShiftMs > 100}
        onClick={() => void apply()}>{title ? "Add text" : "Add subtitles"}</button></div>
    </Modal>}
  </>;
}
