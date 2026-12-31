import { useRef, useState } from "react";
import type { Project, Command } from "@ve/schema";
import { MAX_SRT_BYTES } from "@ve/timeline-core";
import type { EngineConfig } from "../engine.js";
import { prepareSubtitleSource } from "../projectApi.js";
import { TrackMenu } from "./AddTrackMenu.js";

export const SUBTITLE_DRAG_TYPE = "application/x-ve-subtitle";

type Props = {
  project: Project;
  config: EngineConfig;
  disabled: boolean;
  review: (source: string | File) => void;
  apply: (commands: Command[]) => Promise<boolean>;
};

export function SubtitleAssets({ project, config, disabled, review, apply }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const once = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const blocked = disabled || busy;
  async function update(input: File | string) {
    if (blocked) return;
    setBusy(true);
    setError("");
    try {
      if (typeof input !== "string" && input.size > MAX_SRT_BYTES) throw new Error("Choose an SRT up to 2 MiB.");
      const action = typeof input === "string" ? { remove: input } : {
        name: input.name,
        text: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await input.arrayBuffer()),
      };
      const result = await prepareSubtitleSource(config, project, action);
      if (!result.ok) setError(result.message);
      else if (!await apply([result.data])) setError("Could not save the subtitle change. Check project status.");
    } catch {
      setError("Could not read the subtitle file. Choose a UTF-8 SRT up to 2 MiB.");
    } finally {
      setBusy(false);
    }
  }
  return <>
    <input ref={picker} hidden type="file" accept=".srt" onChange={event => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (file) void update(file);
    }} />
    <div className="row">
    <button type="button" disabled={blocked} onClick={() => picker.current?.click()}
      data-hint="Save a copy in the project’s subtitles folder. Requires this version or newer.">Add SRT</button>
    <TrackMenu disabled={blocked} manage="SRT options" actions={[
      { label: "Import once without saving a copy…", run: () => once.current?.click() },
    ]} />
    <input hidden type="file" ref={once} accept=".srt,application/x-subrip" aria-label="Import SRT once"
      disabled={blocked} onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file && !blocked) review(file);
      }} />
    </div>
    {!project.subtitleSources?.length && <p className="muted">SRTs are copied. Older builds can’t open projects with SRT assets.</p>}
    {error && <p role="alert">{error}</p>}
    {project.subtitleSources?.map(source => <div key={source.id} className="subtitle-asset"
      draggable={!blocked} onDragStart={event => {
        event.dataTransfer.setData(SUBTITLE_DRAG_TYPE, source.id);
        event.dataTransfer.effectAllowed = "copy";
      }} onContextMenu={event => {
        event.preventDefault();
        event.stopPropagation();
        event.currentTarget.querySelector<HTMLButtonElement>("button[aria-haspopup]")?.click();
      }}>
      <button type="button" disabled={blocked} title={source.name + " • Review placement at original times"}
        onClick={() => review(source.id)}>{source.name}</button>
      <TrackMenu disabled={blocked} manage={"Actions for " + source.name} actions={[
        { label: "Add to timeline…", run: () => review(source.id) },
        { label: "Remove from Assets", title: "Keep placed text and the backup copy", run: () => void update(source.id) },
      ]} />
    </div>)}
  </>;
}
