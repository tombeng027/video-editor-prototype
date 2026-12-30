import { Eye, EyeOff, Lock, LockOpen } from "lucide-react";
import { useState } from "react";
import { TrackNameSchema, type Command, type Project, type TextTrack } from "@ve/schema";
import type { TimedTextTrack } from "@ve/timeline-core";
import { TrackMenu } from "./AddTrackMenu.js";
import { useTrackDeletion } from "./TrackDeletion.js";

type Props = {
  project: Project;
  disabled: boolean;
  onAdd: () => void;
  onCommand: (command: Command) => void;
} & (
  | { kind: "text"; track: TextTrack; tracks: TextTrack[]; onSelectTrack: (id: string) => void }
  | { kind: "subtitle"; track: TimedTextTrack }
);

export function TimedTextTrackLabel(props: Props) {
  const { project, track, disabled, onCommand, kind } = props;
  const [name, setName] = useState(track.name);
  const [error, setError] = useState("");
  const deletion = useTrackDeletion(project, disabled || track.locked, onCommand);
  const trackId = track.id;
  const visibility = props.kind === "text" ? props.track.visible : undefined;
  const Visibility = visibility ? Eye : EyeOff;
  const TrackLock = track.locked ? Lock : LockOpen;
  const manage = kind === "text" ? `Manage ${track.name} text track` : `Manage subtitle track ${track.name}`;
  const index = props.kind === "text" ? props.tracks.indexOf(props.track) : -1;
  const moves = props.kind === "text" ? ([-1, 1] as const).map(direction => {
    const other = props.tracks[index + direction];
    return {
      label: `Move ${track.name} text track ${direction === -1 ? "up" : "down"}`,
      disabled: track.locked || !other || other.locked,
      run: () => { if (other) onCommand({ type: "SwapTextTrackOrder", firstTrackId: trackId, secondTrackId: other.id }); },
    };
  }) : [];
  return <div className="tl-track-label text-track-label" onPointerDown={event => {
    event.stopPropagation();
    if (props.kind === "text") props.onSelectTrack(trackId);
  }}>
    <form onSubmit={event => {
      event.preventDefault();
      if (disabled || track.locked) return;
      const parsed = TrackNameSchema.safeParse(name.trim());
      if (!parsed.success) { setError("Use a nonblank track name of up to 80 characters."); return; }
      setError("");
      setName(parsed.data);
      if (parsed.data === track.name) return;
      onCommand(kind === "text" ? { type: "UpdateTextTrack", trackId, name: parsed.data }
        : { type: "ChangeDialogueTrack", trackId, change: { action: "rename", name: parsed.data } });
    }}>
      <input aria-label={`Name for ${track.name} ${kind} track`} value={name} onChange={event => setName(event.target.value)}
        disabled={disabled || track.locked} />
      <button disabled={disabled || track.locked} data-hint={`Rename ${kind} track`}>Rename</button>
    </form>
    <div className="row">
      <button disabled={disabled || track.locked} onClick={props.onAdd}
        data-hint={`Add ${kind} to ${track.name} at the playhead`}>{kind === "text" ? "+ Text" : "+ Subtitle"}</button>
      {visibility !== undefined && <button className="track-icon track-visibility" disabled={disabled} aria-pressed={visibility}
        aria-label={visibility ? "Hide" : "Show"} data-hint="Show or hide this text track"
        onClick={() => onCommand({ type: "UpdateTextTrack", trackId, visible: !visibility })}><Visibility size={15} aria-hidden="true" /></button>}
      <button className="track-icon track-lock" disabled={disabled} aria-pressed={track.locked} aria-label={track.locked ? "Unlock" : "Lock"}
        data-hint={`Lock or unlock this ${kind} track`} onClick={() => onCommand(kind === "text"
          ? { type: "UpdateTextTrack", trackId, locked: !track.locked }
          : { type: "ChangeDialogueTrack", trackId, change: { action: "lock", locked: !track.locked } })}>
        <TrackLock size={15} aria-hidden="true" /></button>
      <TrackMenu manage={manage} disabled={disabled} actions={[...moves, {
        label: track.clips.length ? `Delete ${kind} track…` : `Remove empty ${kind} track`, disabled: track.locked,
        run: () => track.clips.length ? deletion.request(kind, trackId, track.name, track.clips.length)
          : onCommand(kind === "text" ? { type: "RemoveTextTrack", trackId }
            : { type: "ChangeDialogueTrack", trackId, change: { action: "remove" } }),
      }]} />
    </div>
    {deletion.dialog}
    {error && <span role="alert">{error}</span>}
  </div>;
}
