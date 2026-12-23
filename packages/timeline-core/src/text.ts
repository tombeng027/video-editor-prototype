import { TextTrackSchema, type Command, type CommandError, type Project, type TextCommand, type TextTrack } from "@ve/schema";
import type { CommandResult } from "./reducer.js";

export const defaultTitle = (project: Project, frame: number, id: string): import("@ve/schema").TextClip => ({
  id, timelineStart: frame, durationFrames: Math.max(1, Math.round(project.settings.fps.num / project.settings.fps.den * 3)),
  text: "Your text", width: 0.8, transform: { x: 0.5, y: 0.5, scale: 1, opacity: 1 },
  style: { fontFamily: "Arial", fontSize: Math.min(400, Math.max(8, Math.round(project.settings.height * 0.08))), color: "#ffffff", bold: false, italic: false, align: "center" },
});

export function textTracksError(tracks: TextTrack[]): CommandError | null {
  const ids = new Set<string>(), orders = new Set<number>();
  for (const track of tracks) {
    if (!TextTrackSchema.safeParse(track).success) return { code: "INVALID_TEXT", message: "Text tracks need valid names, typography, transforms and whole-frame timing." };
    if (orders.has(track.order)) return { code: "DUPLICATE_ORDER", message: "Text track orders must be unique." };
    orders.add(track.order);
    for (const item of [track, ...track.clips]) {
      if (ids.has(item.id)) return { code: "DUPLICATE_ID", message: "Text item IDs must be unique." };
      ids.add(item.id);
    }
    for (const clip of track.clips) {
      if (!Number.isSafeInteger(clip.timelineStart + clip.durationFrames)) return { code: "INVALID_RANGE", message: "Text extends beyond the supported timeline." };
    }
  }
  return null;
}

export function applyTextCommand(project: Project, command: TextCommand, usedIds: ReadonlySet<string>): CommandResult {
  const fail = (code: CommandError["code"], message: string): CommandResult => ({ ok: false, error: { code, message } });
  const finish = (textTracks: TextTrack[], inverse: Command[]): CommandResult => {
    const error = textTracksError(textTracks);
    return error ? { ok: false, error } : { ok: true, project: { ...project, textTracks }, inverse };
  };
  const tracks = project.textTracks;
  if (command.type === "AddTextTrack") {
    if (command.track.clips.length) return fail("INVALID_TEXT", "Add an empty text track, then add its clips in the same command batch.");
    if ([command.track.id, ...command.track.clips.map((clip) => clip.id)].some((id) => usedIds.has(id))) return fail("DUPLICATE_ID", "That text item ID is already in use.");
    const next = [...tracks], index = command.index ?? next.length;
    if (!Number.isSafeInteger(index) || index < 0 || index > next.length) return fail("INVALID_TEXT", "Invalid text track insertion index.");
    next.splice(index, 0, command.track);
    return finish(next, [{ type: "RemoveTextTrack", trackId: command.track.id }]);
  }
  if (command.type === "SwapTextTrackOrder") {
    const first = tracks.find((track) => track.id === command.firstTrackId), second = tracks.find((track) => track.id === command.secondTrackId);
    if (!first || !second) return fail("NOT_FOUND", "Text track not found.");
    if (first.locked || second.locked) return fail("TRACK_LOCKED", "Unlock both text tracks before reordering.");
    return finish(tracks.map((track) => track.id === first.id ? { ...track, order: second.order }
      : track.id === second.id ? { ...track, order: first.order } : track), [command]);
  }
  if (command.type === "RemoveTextClip") {
    const track = tracks.find((track) => track.clips.some((clip) => clip.id === command.clipId));
    if (!track) return fail("NOT_FOUND", "Text clip not found.");
    if (track.locked) return fail("TRACK_LOCKED", "Unlock the text track first.");
    const index = track.clips.findIndex((clip) => clip.id === command.clipId), clip = track.clips[index]!;
    return finish(tracks.map((item) => item.id === track.id ? { ...item, clips: item.clips.filter((item) => item.id !== clip.id) } : item),
      [{ type: "AddTextClip", trackId: track.id, clip, index }]);
  }
  const track = tracks.find((track) => track.id === command.trackId);
  if (!track) return fail("NOT_FOUND", "Text track not found.");
  if (command.type === "UpdateTextTrack") {
    if (command.name !== undefined && command.name !== track.name && track.locked) return fail("TRACK_LOCKED", "Unlock the text track before renaming it.");
    const next = { ...track, ...(command.name !== undefined ? { name: command.name } : {}),
      ...(command.visible !== undefined ? { visible: command.visible } : {}), ...(command.locked !== undefined ? { locked: command.locked } : {}) };
    return finish(tracks.map((item) => item.id === track.id ? next : item),
      [{ type: "UpdateTextTrack", trackId: track.id, name: track.name, visible: track.visible, locked: track.locked }]);
  }
  if (track.locked) return fail("TRACK_LOCKED", "Unlock the text track first.");
  if (command.type === "RemoveTextTrack") {
    if (track.clips.length) return fail("TRACK_NOT_EMPTY", "Remove the text clips before removing this track.");
    return finish(tracks.filter((item) => item.id !== track.id), [{ type: "AddTextTrack", track, index: tracks.indexOf(track) }]);
  }
  const previous = tracks.find((item) => item.clips.some((clip) => clip.id === command.clip.id));
  if (command.type === "AddTextClip" && usedIds.has(command.clip.id)) return fail("DUPLICATE_ID", "That text clip ID is already in use.");
  if (command.type === "SetTextClip" && !previous) return fail("NOT_FOUND", "Text clip not found.");
  if (previous?.locked) return fail("TRACK_LOCKED", "Unlock the original text track first.");
  const oldIndex = previous?.clips.findIndex((clip) => clip.id === command.clip.id) ?? -1;
  const oldClip = previous?.clips[oldIndex];
  const destinationLength = track.clips.length - (previous?.id === track.id ? 1 : 0);
  if (command.index !== undefined && (!Number.isSafeInteger(command.index) || command.index < 0 || command.index > destinationLength)) return fail("INVALID_TEXT", "Invalid text clip insertion index.");
  const next = tracks.map((item) => {
    const clips = item.clips.filter((clip) => clip.id !== command.clip.id);
    if (item.id === track.id) clips.splice(command.index ?? (previous?.id === track.id ? oldIndex : clips.length), 0, command.clip);
    return { ...item, clips };
  });
  return finish(next, oldClip && previous ? [{ type: "SetTextClip", trackId: previous.id, clip: oldClip, index: oldIndex }]
    : [{ type: "RemoveTextClip", clipId: command.clip.id }]);
}
