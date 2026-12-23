import { describe, expect, it } from "vitest";
import type { TextClip } from "@ve/schema";
import { applyCommands, createEmptyProject } from "@ve/timeline-core";
import { copyTextClip, newTextClip, newTextTrack, planPasteText, planSplitText } from "./textOps.js";

function fixture() {
  const project = createEmptyProject({ id: "p", name: "Text", fps: { num: 30, den: 1 }, width: 640, height: 360 });
  const clip: TextClip = { ...newTextClip(project, 10), durationFrames: 20,
    runs: [{ text: "Your ", bold: true, italic: false }, { text: "text", bold: false, italic: true }] };
  clip.style.outline = { color: "#000000", width: 2 };
  clip.style.shadow = { color: "#123456", opacity: 0.5, blur: 6, offsetX: -3, offsetY: 3 };
  clip.style.background = { color: "#102030", opacity: 0.65, padding: 8 };
  const track = { ...newTextTrack(project), clips: [clip] };
  project.textTracks = [track];
  return { project, clip, track };
}
describe("text clipboard and splitting", () => {
  it("pastes from locked Text into the selected row and inherits its visibility on conflict", () => {
    const { project, clip, track } = fixture();
    track.locked = true;
    const copied = copyTextClip(project, clip.id)!;
    const target = { ...newTextTrack(project), visible: false };
    project.textTracks.push(target);
    const paste = (newTrack = false) => planPasteText(project, copied, 10, newTrack, undefined, target.id);
    expect(paste()).toMatchObject({ commands: [{ type: "AddTextClip", trackId: target.id }] });
    target.clips.push({ ...clip, id: "other" });
    expect(paste()).toMatchObject({ conflict: true });
    expect(paste(true)).toMatchObject({ commands: [
      { type: "AddTextTrack", track: { visible: false } }, { type: "AddTextClip" },
    ] });
    target.locked = true;
    expect(paste()).toMatchObject({ ok: false, message: expect.stringContaining("Unlock") });
    expect(paste(true)).toMatchObject({ ok: false, message: expect.stringContaining("Unlock") });
    expect(planPasteText(project, copied, 10, false, undefined, "media")).toMatchObject({ ok: false });
  });

  it("rechecks the explicit Text destination after a conflict even with an unlocked source", () => {
    const { project, clip } = fixture();
    const copied = copyTextClip(project, clip.id)!;
    const target = { ...newTextTrack(project), clips: [{ ...clip, id: "other" }] };
    const occupied = { ...project, textTracks: [...project.textTracks, target] };
    expect(planPasteText(occupied, copied, 10, false, undefined, target.id)).toMatchObject({ conflict: true });
    expect(planPasteText(occupied, copied, 10, false, undefined, target.id, true)).toMatchObject({
      ok: true, commands: [{ type: "AddTextClip", trackId: target.id, clip: { timelineStart: 10 } }],
    });
    const locked = { ...project, textTracks: [...project.textTracks, { ...target, locked: true }] };
    expect(planPasteText(locked, copied, 10, false, undefined, target.id, true).ok).toBe(false);
    expect(planPasteText(project, copied, 10, false, undefined, target.id, true).ok).toBe(false);
    const result = planPasteText(project, copied, 10, true, undefined, target.id);
    expect(result.ok).toBe(false);
    expect(result).not.toHaveProperty("commands");
    expect(result).not.toHaveProperty("conflict");
  });

  it("rejects stale Text snapshots and invalid ranges before offering a new row", () => {
    const { project, clip } = fixture();
    const copied = copyTextClip(project, clip.id)!;
    const changedRate = { ...project.settings, fps: { num: 60, den: 1 } };
    for (const updated of [{ ...project, id: "other" }, { ...project, settings: changedRate }, { ...project, textTracks: [] }]) {
      expect(planPasteText(updated, copied, 30, true)).toMatchObject({ ok: false });
    }
    for (const frame of [-1, 0.5, Number.MAX_SAFE_INTEGER]) {
      expect(planPasteText(project, copied, frame, true)).toMatchObject({ ok: false });
    }
  });

  it("snapshots saved text/style and pastes at an adjacent frame without modifying the original", () => {
    const { project, clip, track } = fixture(), copied = copyTextClip(project, clip.id)!;
    clip.text = "Changed"; clip.style.fontSize = 100;
    clip.runs![0]!.text = "Changed"; clip.runs!.splice(1);
    clip.style.outline!.width = 7; clip.style.shadow!.blur = 20;
    clip.style.background!.padding = 24;
    const plan = planPasteText(project, copied, 30);
    if (!plan.ok) throw new Error(plan.message);
    const result = applyCommands(project, plan.commands);
    if (!result.ok) throw new Error(result.error.message);
    const copy = result.project.textTracks[0]!.clips[1]!;
    expect(copy).toEqual({ ...copied.clip, id: plan.selectClipId, timelineStart: 30 });
    expect(copy.style.fontSize).not.toBe(100);
    expect(copy.runs).toEqual([{ text: "Your ", bold: true, italic: false }, { text: "text", bold: false, italic: true }]);
    expect(copy.style.outline?.width).toBe(2);
    expect(copy.style.shadow?.blur).toBe(6);
    expect(copy.style.background?.padding).toBe(8);
    expect(result.project.textTracks[0]!.clips[0]).toEqual(clip);
    expect(result.project.textTracks[0]!.id).toBe(track.id);
    expect(applyCommands(result.project, result.inverse)).toMatchObject({ ok: true, project });
    expect(planPasteText(project, copied, 20)).toMatchObject({ ok: false, conflict: true });
    track.locked = true;
    expect(planPasteText(project, copied, 30)).toMatchObject({ ok: false, message: expect.stringContaining("Unlock") });
  });
  it("splits text into adjacent independent copies and restores the original exactly with one inverse batch", () => {
    const { project, clip } = fixture(), before = structuredClone(project);
    const plan = planSplitText(project, clip.id, 20);
    if (!plan.ok) throw new Error(plan.message);
    const result = applyCommands(project, plan.commands);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.project.textTracks[0]!.clips.map((item) => [item.timelineStart, item.durationFrames, item.text]))
      .toEqual([[10, 10, clip.text], [20, 10, clip.text]]);
    expect(applyCommands(result.project, result.inverse)).toMatchObject({ ok: true, project: before });
    result.project.textTracks[0]!.clips[1]!.runs![0]!.text = "Independent";
    result.project.textTracks[0]!.clips[1]!.style.outline!.width = 9;
    result.project.textTracks[0]!.clips[1]!.style.shadow!.blur = 30;
    result.project.textTracks[0]!.clips[1]!.style.background!.padding = 30;
    expect(result.project.textTracks[0]!.clips[0]!.runs).toEqual(before.textTracks[0]!.clips[0]!.runs);
    expect(result.project.textTracks[0]!.clips[0]!.style).toEqual(before.textTracks[0]!.clips[0]!.style);
    expect(planSplitText(project, clip.id, 10)).toMatchObject({ ok: false });
    expect(planSplitText(project, clip.id, 30)).toMatchObject({ ok: false });
  });
});
