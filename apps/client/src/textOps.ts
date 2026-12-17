import type { Command, Project, TextClip, TextTrack } from "@ve/schema";
import { resolvePasteDestination } from "./pasteDestination.js";
import { randomId, type IdFactory, type Plan } from "./timelineOps.js";

export const findTextClip = (project: Project, id: string | null) => {
  const track = project.textTracks.find((track) => track.clips.some((clip) => clip.id === id));
  const clip = track?.clips.find((clip) => clip.id === id);
  return track && clip ? { track, clip } : undefined;
};
export const newTextTrack = (project: Project, newId: IdFactory = randomId): TextTrack => ({
  id: newId("textTrack"), name: "Text", order: Math.max(-1, ...project.textTracks.map((track) => track.order)) + 1,
  visible: true, locked: false, clips: [],
});
export const newTextClip = (project: Project, frame: number, newId: IdFactory = randomId): TextClip => ({
  id: newId("text"), timelineStart: frame, durationFrames: Math.max(1, Math.round(project.settings.fps.num / project.settings.fps.den * 3)),
  text: "Your text", width: 0.8, transform: { x: 0.5, y: 0.5, scale: 1, opacity: 1 },
  style: { fontFamily: "Arial", fontSize: Math.min(400, Math.max(8, Math.round(project.settings.height * 0.08))), color: "#ffffff", bold: false, italic: false, align: "center" },
});
export type CopiedTextClip = { kind: "text"; projectId: string; trackId: string; fps: Project["settings"]["fps"]; clip: TextClip };
export function copyTextClip(project: Project, clipId: string | null): CopiedTextClip | null {
  const item = findTextClip(project, clipId);
  return item ? { kind: "text", projectId: project.id, trackId: item.track.id, fps: { ...project.settings.fps }, clip: structuredClone(item.clip) } : null;
}
export function planPasteText(project: Project, copied: CopiedTextClip, frame: number, newTrack = false, newId: IdFactory = randomId,
  selectedTrackId: string | null = null):
  Plan | { ok: false; message: string; conflict: true } {
  if (project.id !== copied.projectId || project.settings.fps.num !== copied.fps.num || project.settings.fps.den !== copied.fps.den) {
    return { ok: false, message: "Copy text from this project and frame rate before pasting." };
  }
  const source = project.textTracks.find((track) => track.id === copied.trackId);
  if (!source) return { ok: false, message: "The original text track was removed. Copy an existing text clip." };
  const destination = resolvePasteDestination(project.textTracks, selectedTrackId, source.id);
  if (destination.status === "incompatible") return { ok: false, message: "Select a Text track to paste this text." };
  if (destination.status === "locked") return { ok: false, message: "Unlock the destination Text track or select another Text track." };
  const track = destination.track;
  if (!Number.isSafeInteger(frame) || frame < 0 || !Number.isSafeInteger(frame + copied.clip.durationFrames)) return { ok: false, message: "The text extends beyond the supported timeline." };
  if (!newTrack && track.clips.some((clip) => clip.timelineStart < frame + copied.clip.durationFrames && clip.timelineStart + clip.durationFrames > frame)) {
    return { ok: false, conflict: true, message: "The pasted text would overlap another text clip." };
  }
  const target = newTrack ? { ...newTextTrack(project, newId), visible: track.visible } : track;
  const clip = { ...structuredClone(copied.clip), id: newId("text"), timelineStart: frame };
  const commands: Command[] = newTrack ? [{ type: "AddTextTrack", track: target }] : [];
  commands.push({ type: "AddTextClip", trackId: target.id, clip });
  return { ok: true, commands, selectClipId: clip.id };
}
export function planSplitText(project: Project, clipId: string, frame: number, newId: IdFactory = randomId): Plan {
  const item = findTextClip(project, clipId);
  if (!item) return { ok: false, message: "Select a text clip first." };
  const { clip, track } = item, end = clip.timelineStart + clip.durationFrames;
  if (!Number.isSafeInteger(frame) || frame <= clip.timelineStart || frame >= end) return { ok: false, message: "Move the playhead inside the selected text clip, away from its edges." };
  return { ok: true, commands: [
    { type: "SetTextClip", trackId: track.id, clip: { ...clip, durationFrames: frame - clip.timelineStart } },
    { type: "AddTextClip", trackId: track.id, clip: { ...structuredClone(clip), id: newId("text"), timelineStart: frame, durationFrames: end - frame } },
  ] };
}
