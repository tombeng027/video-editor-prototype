import { TimedTextTrackLabel } from "./TimedTextTrackLabel.js";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Command, Project, TextClip } from "@ve/schema";
import type { PlayheadClock } from "../clock.js";
import { framesToPx } from "../timelineMath.js";
import { newTextClip } from "../textOps.js";
import { retimeText, timedTextSlots } from "@ve/timeline-core";

type Props = {
  project: Project; clock: PlayheadClock; zoom: number; labelWidth: number;
  selectedClipId: string | null; selectedTrackId: string | null;
  disabled: boolean; onSelect: (id: string) => void; onSelectTrack: (id: string) => void;
  onCommands?: (commands: Command[]) => Promise<boolean>;
};
export function TextTimelineRows({ project, clock, zoom, labelWidth, selectedClipId, selectedTrackId, disabled, onSelect, onSelectTrack, onCommands }: Props) {
  const tracks = useMemo(() => [...project.textTracks].sort((a, b) => b.order - a.order), [project.textTracks]);
  const gesture = useRef<{ clip: TextClip; trackId: string; x: number; edge?: string } | null>(null);
  const [draft, setDraft] = useState<TextClip | null>(null);
  const layout = useMemo(() => tracks.map(track => {
    const clips = track.clips.map(saved => draft?.id === saved.id ? draft : saved);
    const slots = timedTextSlots(clips.map(clip => ({
      id: clip.id, start: clip.timelineStart, end: clip.timelineStart + clip.durationFrames,
    })));
    return { track, clips, ...slots };
  }), [tracks, draft]);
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
      const { start, end } = retimeText({ start: clip.timelineStart, end: clip.timelineStart + clip.durationFrames },
        edge === "left" ? "start" : edge === "right" ? "end" : "move", delta);
      setDraft({ ...clip, timelineStart: start, durationFrames: end - start });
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
    {layout.map(({ track, clips, positions, count }) => <div key={track.id} data-track-id={track.id} data-text-track={track.id}
      style={count > 1 ? { minHeight: count * 28 } : undefined}
      className={`tl-lane text-lane${track.locked ? " locked-track" : ""}${!track.visible ? " hidden-text-track" : ""}${selectedTrackId === track.id ? " selected-track" : ""}`}>
      {onCommands && <TimedTextTrackLabel key={`${track.id}:${track.name}`} kind="text" track={track} tracks={tracks}
        project={project} disabled={disabled} onCommand={command => void onCommands([command])} onSelectTrack={onSelectTrack}
        onAdd={() => { clock.pause(); void onCommands([{ type: "AddTextClip", trackId: track.id, clip: newTextClip(project, clock.frame) }]); }} />}
      {clips.map(clip => {
        return <div key={clip.id} role="button" tabIndex={0} data-clip-id={clip.id} data-track-locked={track.locked}
          aria-label={`Text clip: ${clip.text}`} title={track.locked ? `${clip.text}\nTrack locked` :
            `${clip.text}\nDrag to move; drag the edges to trim. Properties provides exact frame edits.`}
          className={`tl-clip text-clip${selectedClipId === clip.id ? " selected" : ""}`}
          style={{ left: labelWidth + framesToPx(clip.timelineStart, project.settings.fps, zoom),
            width: Math.max(2, framesToPx(clip.durationFrames, project.settings.fps, zoom)),
            ...(count > 1 && { top: 2 + positions.get(clip.id)! * 28, height: 24, bottom: "auto" }) }}
          onKeyDown={(event) => { if (event.key === "Enter") { onSelect(clip.id); onSelectTrack(track.id); } }}>
          {!track.locked && <span data-text-trim="left" title="" data-hint="Drag to trim the start of this clip." className="text-trim left" />}
          {clip.text}
          {!track.locked && <span data-text-trim="right" title="" data-hint="Drag to trim the end of this clip." className="text-trim right" />}
        </div>;
      })}
    </div>)}
  </div>;
}
