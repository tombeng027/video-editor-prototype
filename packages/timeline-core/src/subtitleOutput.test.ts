import { describe, expect, it } from "vitest";
import { toStoredProject } from "@ve/schema";
import { createEmptyProject } from "./project.js";
import { buildRenderPlan } from "./renderPlan.js";
import { serializeSrt } from "./srt.js";
import { planSubtitleOutput, type SubtitleOutputChoices } from "./subtitleOutput.js";

const video: SubtitleOutputChoices = { video: true, burnCaptions: false, srt: "off" };
const both: SubtitleOutputChoices = { ...video, burnCaptions: true, srt: "combined" };
function original() {
  const project = createEmptyProject({ id: "p", name: "Test", width: 640, height: 360, fps: { num: 30000, den: 1001 } });
  project.textTracks = [{ id: "titles", name: "Row", locked: true, order: 0, visible: true, clips: [{
    id: "title", timelineStart: 0, durationFrames: 30, text: "Title", width: 0.8,
    style: { fontFamily: "Arial", fontSize: 32, color: "#ffffff", bold: false, italic: false, align: "center" },
    transform: { x: 0.5, y: 0.5, scale: 1, opacity: 1 },
  }] }];
  project.captionCues = [{ id: "a", start: 0, end: 60, text: "Ready?" }];
  return project;
}

function multi() {
  const project = toStoredProject(original());
  project.speakers = [{ id: "jo", name: "Jo" }];
  const row = project.dialogueTracks[0]!;
  row.locked = true;
  row.cues[0]!.speakerId = "jo";
  row.cues.push({ id: "short", start: 90, end: 90, endOffset: 30000, text: "Brief" });
  project.dialogueTracks.push({ id: "titles", name: "Row", order: 1, locked: false, burn: false, srt: true,
    cues: [{ id: "b", start: 30, end: 120, text: "Reply" }] });
  return project;
}

describe("subtitle delivery planning", () => {
  it.each([false, true])("matches legacy rendering and separate SRT with burn-in %s", burnCaptions => {
    const project = original();
    const expected = buildRenderPlan(project, burnCaptions);
    for (const srt of ["off", "combined"] as const) {
      const plan = planSubtitleOutput(project, { ...video, burnCaptions, srt });
      expect(plan.issues).toEqual([]);
      expect(plan.video?.totalFrames).toBe(expected.totalFrames);
      expect(plan.video?.burned).toHaveLength(expected.captionCues?.length ?? 0);
      expect(plan.subtitles).toHaveLength(srt === "off" ? 0 : 1);
      if (srt === "combined") {
        const line = plan.subtitles[0]!.entries[0]!;
        expect(serializeSrt(project.captionCues, project.settings.fps)).toContain(
          line.startTime + " --> " + line.endTime + "\r\n" + line.text);
      }
    }
  });

  it("keeps locks, speaker metadata and SRT-only tails out of the picture", () => {
    const project = multi();
    const plan = planSubtitleOutput(project, both);
    expect(plan.video).toMatchObject({ totalFrames: 60, burned: [{ id: "a", text: "Ready?" }] });
    expect(plan.subtitles[0]?.entries.map(line => line.text)).toEqual(["Ready?", "Reply", "Brief"]);
    expect(plan.subtitles[0]?.entries[2]).toMatchObject({ startTime: "00:00:03,003", endTime: "00:00:03,004" });
    expect(plan.issues).toContainEqual(expect.objectContaining({ code: "SRT_OVERLAP", severity: "warning" }));
    expect(plan.issues).toContainEqual(expect.objectContaining({ code: "NO_VIDEO_FRAME", severity: "info" }));
    expect(planSubtitleOutput(project, { ...video, burnCaptions: true }).issues)
      .toMatchObject([{ code: "NO_VIDEO_FRAME", severity: "warning" }]);
    project.dialogueTracks[0]!.locked = false;
    expect(planSubtitleOutput(project, both)).toEqual(plan);
  });

  it("applies track overrides to one delivery, even with shared names and IDs across kinds", () => {
    const project = multi();
    const before = JSON.stringify(project);
    const choices: SubtitleOutputChoices = { ...both, srt: "per-track", overrides: [
      { kind: "title", trackId: "titles", srt: true },
      { kind: "dialogue", trackId: "titles", burn: true, srt: false },
    ] };
    const plan = planSubtitleOutput(project, choices);
    expect(plan.video?.totalFrames).toBe(120);
    expect(plan.subtitles.map(file => file.entries.map(line => line.text))).toEqual([["Title"], ["Ready?", "Brief"]]);
    expect(plan.issues.some(issue => issue.code === "SRT_OVERLAP")).toBe(false);
    expect(planSubtitleOutput(project, { ...choices, burnCaptions: false }).video?.totalFrames).toBe(30);
    expect(JSON.stringify(project)).toBe(before);
    expect(planSubtitleOutput(project, both).video?.totalFrames).toBe(60);
  });

  it("supports standalone files without a video bed and reports empty requests", () => {
    const project = multi();
    project.textTracks = [];
    const plan = planSubtitleOutput(project, { ...both, video: false, srt: "per-track" });
    expect(plan.video).toBeNull();
    expect(plan.subtitles).toHaveLength(2);
    expect(plan.issues).toEqual([]);
    expect(planSubtitleOutput(project, video).issues).toMatchObject([{ code: "EMPTY_VIDEO" }]);
    expect(planSubtitleOutput(project, { ...video, video: false }).issues).toMatchObject([{ code: "NO_OUTPUT" }]);
    project.dialogueTracks = [];
    expect(planSubtitleOutput(project, { ...both, video: false }).issues).toMatchObject([{ code: "EMPTY_SRT" }]);
  });

  it("keeps hidden title duration and isolates subtitle file errors from video", () => {
    const project = original();
    project.textTracks.push({ ...project.textTracks[0]!, id: "hidden", order: 1, visible: false,
      clips: [{ ...project.textTracks[0]!.clips[0]!, id: "tail", durationFrames: 130 }] });
    project.captionCues[0]!.text = "First\n\nSecond";
    const plan = planSubtitleOutput(project, both);
    expect(plan.video?.totalFrames).toBe(130);
    expect(plan.issues).toMatchObject([{ output: "srt", severity: "error", code: "INVALID_SRT_TEXT" }]);
    expect(planSubtitleOutput(project, video).issues).toEqual([]);
  });

  it("rejects stale or repeated track choices", () => {
    const item = { kind: "title", trackId: "titles", srt: true } as const;
    expect(() => planSubtitleOutput(original(), { ...both, overrides: [item, item] })).toThrow(/duplicated/);
    expect(() => planSubtitleOutput(original(), { ...both, overrides: [{ ...item, trackId: "old" }] })).toThrow(/stale/);
  });
});
