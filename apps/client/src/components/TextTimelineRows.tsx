import { useEffect, useRef, useState } from "react";
import { TrackNameSchema, type Command, type Project, type TextClip, type TextTrack } from "@ve/schema";
import type { PlayheadClock } from "../clock.js";
import { framesToPx } from "../timelineMath.js";
import { newTextClip } from "../textOps.js";

type Props = {
  project: Project; clock: PlayheadClock; zoom: number; labelWidth: number;
  selectedClipId: string | null; selectedTrackId: string | null;
  disabled: boolean; onSelect: (id: string) => void; onSelectTrack: (id: string) => void;
  onCommands?: (commands: Command[]) => Promise<boolean>;
};
function TrackLabel({ track, tracks, project, clock, disabled, onCommands, onSelectTrack }: {
  track: TextTrack; tracks: TextTrack[]; project: Project; clock: PlayheadClock; disabled: boolean;
  onCommands: (commands: Command[]) => Promise<boolean>; onSelectTrack: (id: string) => void;
}) {
  const [name, setName] = useState(track.name), [error, setError] = useState<string | null>(null);
  const index = tracks.indexOf(track);
  return <div className="tl-track-label text-track-label" onPointerDown={(event) => { event.stopPropagation(); onSelectTrack(track.id); }}>
    <form onSubmit={(event) => {
      event.preventDefault();
      const parsed = TrackNameSchema.safeParse(name.trim());
      if (!parsed.success) { setError("Use a nonblank track name of up to 80 characters."); return; }
      setError(null);
      void onCommands([{ type: "UpdateTextTrack", trackId: track.id, name: parsed.data }]);
    }}>
      <input aria-label={`Name for ${track.name} text track`} value={name} onChange={(event) => setName(event.target.value)} disabled={disabled || track.locked} />
      <button disabled={disabled || track.locked} title="Rename text track">Rename</button>
    </form>
    <div className="row">
      <button disabled={disabled || track.locked} onClick={() => { clock.pause(); void onCommands([{ type: "AddTextClip", trackId: track.id, clip: newTextClip(project, clock.frame) }]); }}>+ Text</button>
      <button disabled={disabled} aria-pressed={track.visible} title="Show or hide this text track"
        onClick={() => void onCommands([{ type: "UpdateTextTrack", trackId: track.id, visible: !track.visible }])}>{track.visible ? "Hide" : "Show"}</button>
      <button disabled={disabled} aria-pressed={track.locked} title="Lock or unlock this text track"
        onClick={() => void onCommands([{ type: "UpdateTextTrack", trackId: track.id, locked: !track.locked }])}>{track.locked ? "Unlock" : "Lock"}</button>
      {([-1, 1] as const).map((direction) => <button key={direction} disabled={disabled || track.locked || !tracks[index + direction] || tracks[index + direction]?.locked}
        aria-label={`Move ${track.name} text track ${direction === -1 ? "up" : "down"}`}
        onClick={() => { const other = tracks[index + direction]; if (other) void onCommands([{ type: "SwapTextTrackOrder", firstTrackId: track.id, secondTrackId: other.id }]); }}>{direction === -1 ? "^" : "v"}</button>)}
      <button disabled={disabled || track.locked || track.clips.length > 0} title="Remove empty text track"
        onClick={() => void onCommands([{ type: "RemoveTextTrack", trackId: track.id }])}>X</button>
    </div>
    {error && <span role="alert">{error}</span>}
  </div>;
}
export function TextTimelineRows({ project, clock, zoom, labelWidth, selectedClipId, selectedTrackId, disabled, onSelect, onSelectTrack, onCommands }: Props) {
  const tracks = [...project.textTracks].sort((a, b) => b.order - a.order);
  const gesture = useRef<{ clip: TextClip; trackId: string; x: number; edge?: string } | null>(null);
  const [draft, setDraft] = useState<TextClip | null>(null);
  useEffect(() => { gesture.current = null; setDraft(null); }, [project, disabled]);
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape" && gesture.current) { event.preventDefault(); event.stopPropagation(); gesture.current = null; setDraft(null); }
    };
    window.addEventListener("keydown", cancel, true);
    return () => window.removeEventListener("keydown", cancel, true);
  }, []);
  return <div className="text-timeline-rows"
    onLostPointerCapture={() => { gesture.current = null; setDraft(null); }}
    onPointerDown={(event) => {
      const target = event.target as HTMLElement, block = target.closest<HTMLElement>("[data-clip-id]");
      if (event.button !== 0 || !block) return;
      event.stopPropagation(); event.preventDefault();
      const track = tracks.find((track) => track.clips.some((clip) => clip.id === block.dataset.clipId));
      const clip = track?.clips.find((clip) => clip.id === block.dataset.clipId);
      if (!track || !clip) return;
      clock.pause(); onSelect(clip.id); onSelectTrack(track.id);
      if (disabled || !onCommands || track.locked) return;
      gesture.current = { clip, trackId: track.id, x: event.clientX, edge: target.closest<HTMLElement>("[data-text-trim]")?.dataset.textTrim };
      setDraft(clip); event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={(event) => {
      const current = gesture.current;
      if (!current) return;
      const delta = Math.round((event.clientX - current.x) / framesToPx(1, project.settings.fps, zoom));
      const { clip, edge } = current;
      const start = edge === "right" ? clip.timelineStart : Math.max(0, edge === "left" ? Math.min(clip.timelineStart + clip.durationFrames - 1, clip.timelineStart + delta) : clip.timelineStart + delta);
      setDraft({ ...clip, timelineStart: start, durationFrames: edge === "left" ? clip.timelineStart + clip.durationFrames - start : edge === "right" ? Math.max(1, clip.durationFrames + delta) : clip.durationFrames });
    }}
    onPointerUp={(event) => {
      const current = gesture.current;
      gesture.current = null;
      if (current && draft && onCommands) {
        const target = document.elementFromPoint?.(event.clientX, event.clientY)?.closest<HTMLElement>("[data-text-track]");
        const trackId = current.edge ? current.trackId : target?.dataset.textTrack ?? current.trackId;
        if (trackId !== current.trackId || draft.timelineStart !== current.clip.timelineStart || draft.durationFrames !== current.clip.durationFrames) {
          void onCommands([{ type: "SetTextClip", trackId, clip: draft }]);
        }
      }
      setDraft(null);
    }}
    onPointerCancel={() => { gesture.current = null; setDraft(null); }}>
    {tracks.map((track) => <div key={track.id} data-track-id={track.id} data-text-track={track.id}
      className={`tl-lane text-lane${track.locked ? " locked-track" : ""}${!track.visible ? " hidden-text-track" : ""}${selectedTrackId === track.id ? " selected-track" : ""}`}>
      {onCommands && <TrackLabel key={`${track.id}:${track.name}`} track={track} tracks={tracks} project={project} clock={clock}
        disabled={disabled} onCommands={onCommands} onSelectTrack={onSelectTrack} />}
      {track.clips.map((saved) => {
        const clip = draft?.id === saved.id ? draft : saved;
        return <div key={clip.id} role="button" tabIndex={0} data-clip-id={clip.id} data-track-locked={track.locked}
          aria-label={`Text clip: ${clip.text}`} title={`${clip.text}\nDrag to move; drag the edges to trim. Properties provides exact frame edits.`}
          className={`tl-clip text-clip${selectedClipId === clip.id ? " selected" : ""}`}
          style={{ left: labelWidth + framesToPx(clip.timelineStart, project.settings.fps, zoom), width: Math.max(2, framesToPx(clip.durationFrames, project.settings.fps, zoom)) }}
          onKeyDown={(event) => { if (event.key === "Enter") { onSelect(clip.id); onSelectTrack(track.id); } }}>
          <span data-text-trim="left" className="text-trim left" />
          {clip.text}
          <span data-text-trim="right" className="text-trim right" />
        </div>;
      })}
    </div>)}
  </div>;
}
