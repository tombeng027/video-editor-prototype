import { describe, expect, it } from "vitest";
import type { Command, Project, TextClip, TextTrack } from "@ve/schema";
import { createEmptyProject } from "./project.js";
import { applyCommand, applyCommands, validateProject } from "./reducer.js";
import { buildRenderPlan } from "./renderPlan.js";

const clip: TextClip = { id: "text", text: "Hello\nworld", timelineStart: 10, durationFrames: 20, width: 0.8,
  style: { fontFamily: "Arial", fontSize: 32, color: "#ffffff", bold: true, italic: false, align: "center" },
  transform: { x: 0.5, y: 0.5, scale: 1, opacity: 1 } };
const track: TextTrack = { id: "track", name: "Titles", order: 4, visible: true, locked: false, clips: [] };
const fixture = () => createEmptyProject({ id: "p", name: "Text", fps: { num: 30, den: 1 }, width: 640, height: 360 });
function apply(project: Project, commands: Command[]) {
  const result = applyCommands(project, commands);
  if (!result.ok) throw new Error(result.error.message);
  return result;
}
describe("text tracks", () => {
  it("adds a track and clip atomically and restores exact data through edits, cross-track moves and Undo/Redo", () => {
    const project = fixture();
    const added = apply(project, [{ type: "AddTextTrack", track }, { type: "AddTextClip", trackId: track.id, clip }]);
    expect(apply(added.project, added.inverse).project).toEqual(project);
    const second = { ...track, id: "second", order: 9 };
    const withSecond = apply(added.project, [{ type: "AddTextTrack", track: second }]).project;
    const edited = apply(withSecond, [{ type: "SetTextClip", trackId: second.id, clip: { ...clip, text: "Edited", timelineStart: 90,
      runs: [{ text: "Ed", bold: false, italic: true }, { text: "ited", bold: true, italic: false }],
      style: { ...clip.style, color: "#ff0000", outline: { color: "#000000", width: 3 },
        shadow: { color: "#123456", opacity: 0.4, blur: 8, offsetX: -12, offsetY: 7 },
        background: { color: "#102030", opacity: 0.5, padding: 10 } } } }]);
    const undone = apply(edited.project, edited.inverse);
    expect(undone.project).toEqual(withSecond);
    expect(apply(undone.project, undone.inverse).project).toEqual(edited.project);
    const reordered = apply(withSecond, [{ type: "SwapTextTrackOrder", firstTrackId: track.id, secondTrackId: second.id }]);
    expect(apply(reordered.project, reordered.inverse).project).toEqual(withSecond);
  });
  it("allows simultaneous clips while rejecting locked edits, invalid text and global ID collisions", () => {
    const project = fixture(); project.textTracks = [{ ...track, clips: [{ ...clip }] }];
    const before = JSON.stringify(project);
    const added = apply(project, [{ type: "AddTextClip", trackId: track.id, clip: { ...clip, id: "overlap" } }]);
    expect(added.project.textTracks[0]!.clips.map(c => c.id)).toEqual(["text", "overlap"]);
    expect(apply(added.project, added.inverse).project).toEqual(project);
    expect(applyCommands(project, [{ type: "UpdateTextTrack", trackId: track.id, name: "Changed" },
      { type: "AddTextClip", trackId: track.id, clip: { ...clip, id: "overflow", timelineStart: Number.MAX_SAFE_INTEGER } }]))
      .toMatchObject({ ok: false, error: { code: "INVALID_RANGE" } });
    expect(JSON.stringify(project)).toBe(before);
    expect(applyCommand(project, { type: "AddCaptionCue", cue: { id: clip.id, start: 0, end: 1, text: "Collision" } })).toMatchObject({ ok: false, error: { code: "DUPLICATE_ID" } });
    expect(applyCommand(project, { type: "SetTextClip", trackId: track.id, clip: { ...clip, text: " " } })).toMatchObject({ ok: false, error: { code: "INVALID_TEXT" } });
    expect(applyCommand(project, { type: "SetProjectFps", fps: { num: 24, den: 1 } })).toMatchObject({ ok: false, error: { code: "PROJECT_NOT_EMPTY" } });
    project.textTracks[0]!.locked = true;
    expect(applyCommand(project, { type: "RemoveTextClip", clipId: clip.id })).toMatchObject({ ok: false, error: { code: "TRACK_LOCKED" } });
    const hidden = apply(project, [{ type: "UpdateTextTrack", trackId: track.id, visible: false }]);
    expect(apply(hidden.project, hidden.inverse).project).toEqual(project);
    project.textTracks[0]!.clips[0]!.durationFrames = Number.MAX_SAFE_INTEGER;
    expect(validateProject(project)).toMatchObject({ code: "INVALID_RANGE" });
  });
  it("exports text-only pictures by default and keeps SRT opt-in, visibility and layer ordering independent", () => {
    const project = fixture();
    project.textTracks = [{ ...track, clips: [clip] }, { ...track, id: "top", order: 8, clips: [{ ...clip, id: "top-text",
      style: { ...clip.style, outline: { color: "#000000", width: 3 }, shadow: { color: "#000000", opacity: 0.5, blur: 6, offsetX: 3, offsetY: 3 },
        background: { color: "#102030", opacity: 0.65, padding: 8 } },
      runs: [{ text: clip.text, bold: false, italic: true }] }] }];
    project.captionCues = [{ id: "srt", start: 0, end: 60, text: "Subtitle" }];
    const plan = buildRenderPlan(project);
    expect(plan).toMatchObject({ totalFrames: 30, segments: [{ kind: "gap", startFrame: 0, durationFrames: 30 }] });
    expect(plan.captionCues).toBeUndefined();
    expect(plan.textClips?.map((item) => item.clip.id)).toEqual(["text", "top-text"]);
    expect(buildRenderPlan(project, true).totalFrames).toBe(60);
    project.textTracks[0]!.visible = false;
    expect(buildRenderPlan(project).textClips?.map((item) => item.clip.id)).toEqual(["top-text"]);
    project.textTracks[1]!.clips[0]!.text = "Changed after snapshot";
    project.textTracks[1]!.clips[0]!.runs![0]!.text = "Changed after snapshot";
    project.textTracks[1]!.clips[0]!.style.outline!.width = 9;
    project.textTracks[1]!.clips[0]!.style.shadow!.blur = 20;
    project.textTracks[1]!.clips[0]!.style.background!.padding = 30;
    expect(plan.textClips?.[1]?.clip.text).toBe("Hello\nworld");
    expect(plan.textClips?.[1]?.clip.runs?.[0]?.text).toBe("Hello\nworld");
    expect(plan.textClips?.[1]?.clip.style.outline?.width).toBe(3);
    expect(plan.textClips?.[1]?.clip.style.shadow?.blur).toBe(6);
    expect(plan.textClips?.[1]?.clip.style.background?.padding).toBe(8);
  });
});
