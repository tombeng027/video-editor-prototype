import { describe, expect, it } from "vitest";
import { toStoredProject } from "@ve/schema";
import { createEmptyProject } from "./project.js";
import { planSubtitleStack } from "./subtitleStack.js";
import { buildRenderPlan } from "./renderPlan.js";
import { timedTextTracks } from "./timedText.js";
import { textOutputPreference } from "./subtitleOutput.js";
import { parseDialogueSrt, serializeSrt } from "./srt.js";
import { planSubtitleOutput, prepareDialogueDelivery, serializePlannedSrt, type SubtitleOutputChoices } from "./subtitleOutput.js";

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

describe("burn-in frame rate review", () => {
  it("groups only missed cues and preserves SRT bytes and project timing", () => {
    const project = original();
    project.settings.fps = { num: 60000, den: 1001 };
    project.captionCues = [0, 1, 3].map(start => ({ id: String(start), start, end: start + 1, text: "Hi" }));
    const source = planSubtitleOutput(project, both);
    const choices = { ...both, frameRate: "29.97" as const };
    const plan = planSubtitleOutput(project, choices);
    expect(source.issues).toEqual([]);
    expect(plan.issues).toMatchObject([{ severity: "warning", code: "FRAME_RATE_LOSS",
      entries: [{ id: "1" }, { id: "3" }], message: expect.stringContaining("2 burned-in captions") }]);
    expect(plan.video?.burned).toEqual(source.video?.burned);
    expect(plan.video?.fps).toEqual(project.settings.fps);
    expect(plan.video?.outputFps).toEqual({ num: 30000, den: 1001 });
    expect(() => serializePlannedSrt(plan)).toThrow(/accept/);
    expect(serializePlannedSrt(plan, { acceptWarnings: true })).toEqual(serializePlannedSrt(source));
    expect(planSubtitleOutput(project, { ...choices, video: false }).issues).toEqual([]);
    expect(planSubtitleOutput(project, { ...choices, burnCaptions: false }).issues).toEqual([]);
    expect(planSubtitleOutput(project, { ...choices, frameRate: "60" }).issues).toEqual([]);
    expect(planSubtitleOutput(project, { ...choices, overrides: [
      { kind: "dialogue", trackId: plan.video!.burned[0]!.trackId, burn: false },
    ] }).issues).toEqual([]);
  });

  it("accounts for the padded last picture on a one-frame video", () => {
    const project = original();
    project.settings.fps = { num: 60, den: 1 };
    project.textTracks[0]!.clips[0]!.durationFrames = 1;
    project.captionCues = [{ id: "last", start: 0, end: 1, text: "Hi" }];
    const plan = planSubtitleOutput(project, { ...both, frameRate: "24" });
    expect(plan.video?.totalFrames).toBe(1);
    expect(plan.issues).toEqual([]);
  });
});

describe("subtitle stacking", () => {
  const area = { width: 100, height: 32, gap: 2 };
  const size = () => ({ width: 80, height: 10 });
  const cue = (id: string, start: number, end: number) => ({ id, trackId: "row", start, end, text: id });

  it("keeps simultaneous cues stable and reuses a vacated slot at the exclusive end", () => {
    const cues = [cue("a", 0, 5), cue("b", 0, 12), cue("c", 2, 3), cue("d", 5, 10)];
    const result = planSubtitleStack(cues, area, item => item.id === "b" ? { width: 100, height: 20 } : size());
    expect(result.placements.map(box => [box.cue.id, box.left, box.top])).toEqual([
      ["a", 10, 22], ["b", 0, 0], ["d", 10, 22],
    ]);
    expect(result.overflow).toEqual([{ cue: cues[2], reason: "stack" }]);
  });

  it("reports oversized boxes without reserving space or measuring zero-frame cues", () => {
    const result = planSubtitleStack([cue("instant", 0, 0), cue("wide", 1, 4), cue("tall", 1, 4),
      cue("fits", 2, 4)], area, item => {
      if (item.id === "instant") throw new Error("Unexpected measurement");
      return { width: item.id === "wide" ? 101 : 100, height: item.id === "tall" ? 33 : 32 };
    });
    expect(result.overflow.map(issue => issue.reason)).toEqual(["width", "height"]);
    expect(result.placements).toMatchObject([{ cue: { id: "fits" }, top: 0 }]);
  });

  it("uses selected burn rows across tracks without changing planned SRT bytes or timing", () => {
    const project = multi();
    const plan = planSubtitleOutput(project, { ...both, overrides: [{ kind: "dialogue", trackId: "titles", burn: true }] });
    const before = serializePlannedSrt(plan, { acceptWarnings: true });
    const cues = plan.video!.burned;
    expect(planSubtitleStack(cues, area, size).placements.map(box => box.top)).toEqual([22, 10]);
    expect(planSubtitleStack(cues, { ...area, height: 10 }, size).overflow).toMatchObject([
      { cue: { trackId: "titles", id: "b", start: 30, end: 120 }, reason: "stack" },
    ]);
    expect(serializePlannedSrt(plan, { acceptWarnings: true })).toEqual(before);
    expect(planSubtitleStack(planSubtitleOutput(project, both).video!.burned, area, size).placements).toHaveLength(1);
  });

  it("rejects invalid measurements and out-of-order intervals", () => {
    expect(() => planSubtitleStack([cue("a", 0, 1)], area, () => ({ width: NaN, height: 1 }))).toThrow(RangeError);
    expect(() => planSubtitleStack([cue("a", 2, 3), cue("b", 1, 4)], area, size)).toThrow(RangeError);
  });
});

describe("static Dialogue delivery preflight", () => {
  const selected: SubtitleOutputChoices = { ...both, overrides: [{ kind: "dialogue", trackId: "titles", burn: true }] };
  const measure = () => ({ width: 100, height: 20 });
  const options = { maxActiveBytes: 28672, acceptWarnings: true };

  it("plans the complete reviewed timeline independently of later edits and the playhead", () => {
    const project = multi();
    const plan = planSubtitleOutput(project, selected);
    project.settings.width = 1280;
    project.dialogueTracks.length = 0;
    const result = prepareDialogueDelivery(plan, measure, options);
    if (!result?.ok) throw new Error("Expected a complete plan");
    expect(result.area).toMatchObject({ width: 564, height: 316, x: 38, y: 22, gap: 4 });
    expect(result.totalFrames).toBe(120);
    expect(result.peakBytes).toBe(28672);
    expect(result.events.map(e => [e.frame, e.remove.map(b => b.cue.id), e.add.map(b => b.cue.id)])).toEqual([
      [0, [], ["a"]], [30, [], ["b"]], [60, ["a"], []], [120, ["b"], []],
    ]);
    plan.video!.burned[0]!.text = "Later";
    expect(result.events[0]!.add[0]!.cue.text).toBe("Ready?");
    expect(result.events[1]!.add[0]!.top).toBe(272);
  });

  it("releases adjacent cues before charging the next and scales with concurrency", () => {
    const project = original();
    project.captionCues = Array.from({ length: 1000 }, (_, i) => ({ id: String(i), start: i, end: i + 1, text: "Next" }));
    const result = prepareDialogueDelivery(planSubtitleOutput(project, both), measure, { maxActiveBytes: 14336 });
    expect(result).toMatchObject({ ok: true, peakBytes: 14336, totalFrames: 1000 });
  });

  it("rejects partial delivery for overflow or budget without changing standalone SRT", () => {
    const plan = planSubtitleOutput(multi(), selected);
    const before = serializePlannedSrt(plan, options);
    expect(prepareDialogueDelivery(plan, measure, { ...options, maxActiveBytes: 28671 }))
      .toEqual({ ok: false, reason: "budget", frame: 30 });
    const overflow = prepareDialogueDelivery(plan, () => ({ width: 100, height: 310 }), options);
    expect(overflow).toMatchObject({ ok: false, reason: "overflow", overflow: [{ cue: { id: "b" } }] });
    expect(overflow).not.toHaveProperty("events");
    expect(serializePlannedSrt(plan, options)).toEqual(before);
  });

  it("checks review and video eligibility before measuring anything", () => {
    const unexpected = (): never => { throw new Error("Unexpected measurement"); };
    expect(() => prepareDialogueDelivery(planSubtitleOutput(multi(), selected), unexpected, { maxActiveBytes: 1 }))
      .toThrow(/accept the export warnings/);
    expect(prepareDialogueDelivery(planSubtitleOutput(original(), video), unexpected, options)).toBeNull();
    expect(prepareDialogueDelivery(planSubtitleOutput(original(), { ...both, video: false }), unexpected, options)).toBeNull();
    const empty = original();
    empty.textTracks = [];
    expect(() => prepareDialogueDelivery(planSubtitleOutput(empty, both), unexpected, options)).toThrow(/EMPTY_VIDEO/);
  });
});

describe("planned SRT files", () => {
  it("matches legacy bytes and produces no sidecar when SRT is off", () => {
    const project = original();
    project.captionCues.push({ id: "second", start: 60, end: 90, text: "  你好\n<b>Literal?</b> " });
    expect(serializePlannedSrt(planSubtitleOutput(project, both))).toEqual([
      { track: null, content: serializeSrt(project.captionCues, project.settings.fps) },
    ]);
    expect(serializePlannedSrt(planSubtitleOutput(project, video))).toEqual([]);
  });

  it("requires overlap acknowledgement and round-trips every reviewed timestamp including a 1 ms cue", () => {
    const project = multi();
    const plan = planSubtitleOutput(project, both);
    const before = JSON.stringify(plan);
    expect(() => serializePlannedSrt(plan)).toThrow(/warnings/);
    const files = serializePlannedSrt(plan, { acceptWarnings: true });
    expect(files).toEqual([{ track: null, content:
      "1\r\n00:00:00,000 --> 00:00:02,002\r\nReady?\r\n\r\n" +
      "2\r\n00:00:01,001 --> 00:00:04,004\r\nReply\r\n\r\n" +
      "3\r\n00:00:03,003 --> 00:00:03,004\r\nBrief\r\n" }]);
    let id = 0;
    const parsed = parseDialogueSrt(files[0]!.content, project.settings.fps, () => String(++id));
    if (!parsed.ok) throw new Error(parsed.message);
    expect([...parsed.sourceTimes.values()]).toEqual([
      { startMs: 0, endMs: 2002 }, { startMs: 1001, endMs: 4004 }, { startMs: 3003, endMs: 3004 },
    ]);
    expect(JSON.stringify(plan)).toBe(before);
  });

  it("keeps tracks distinct across kinds, restarts numbering and honors exclusions", () => {
    const project = multi();
    const plan = planSubtitleOutput(project, { ...both, video: false, srt: "per-track", overrides: [
      { kind: "title", trackId: "titles", srt: true },
      { kind: "dialogue", trackId: "legacy-dialogue", srt: false },
    ] });
    expect(serializePlannedSrt(plan)).toEqual([
      { track: { kind: "title", trackId: "titles" }, content: "1\r\n00:00:00,000 --> 00:00:01,001\r\nTitle\r\n" },
      { track: { kind: "dialogue", trackId: "titles" }, content: "1\r\n00:00:01,001 --> 00:00:04,004\r\nReply\r\n" },
    ]);
  });

  it("preserves equal starts, nested ends and negative offsets in reviewed row order", () => {
    const project = multi();
    const first = project.dialogueTracks[0]!.cues[0]!;
    first.start = 30;
    first.startOffset = -30000;
    project.dialogueTracks[1]!.cues[0]!.startOffset = -30000;
    const plan = planSubtitleOutput(project, { ...both, video: false });
    const [file] = serializePlannedSrt(plan, { acceptWarnings: true });
    expect(file!.content).toContain("1\r\n00:00:01,000 --> 00:00:02,002\r\nReady?\r\n\r\n" +
      "2\r\n00:00:01,000 --> 00:00:04,004\r\nReply");
  });

  it.each([" \t\nLine", "Line\n \t"])("blocks ambiguous whitespace-only boundaries in %j", text => {
    const project = original();
    project.captionCues[0]!.text = text;
    expect(() => serializePlannedSrt(planSubtitleOutput(project, both))).toThrow(/INVALID_SRT_TEXT/);
    expect(() => serializeSrt(project.captionCues, project.settings.fps)).toThrow(/blank lines/);
  });

  it("rejects the complete requested set on a blocking issue even if warnings were accepted", () => {
    const project = multi();
    project.dialogueTracks[1]!.cues[0]!.text = "Bad\n\nline";
    const plan = planSubtitleOutput(project, { ...both, srt: "per-track" });
    expect(() => serializePlannedSrt(plan, { acceptWarnings: true })).toThrow(/INVALID_SRT_TEXT/);
    project.textTracks = [];
    project.dialogueTracks.pop();
    expect(() => serializePlannedSrt(planSubtitleOutput(project, both))).toThrow(/EMPTY_VIDEO/);
    expect(serializePlannedSrt(planSubtitleOutput(project, { ...both, video: false }))).toHaveLength(1);
  });

  it("rejects malformed or out-of-order entries instead of silently rewriting the review", () => {
    const plan = planSubtitleOutput(multi(), { ...both, srt: "per-track" });
    const entries = plan.subtitles[0]!.entries;
    entries.reverse();
    expect(() => serializePlannedSrt(plan)).toThrow(/chronological/);
    entries.reverse();
    entries[0]!.endTime = "invalid";
    expect(() => serializePlannedSrt(plan)).toThrow(/timestamps/);
  });
});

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

  it("keeps visibility separate from SRT and rejects overrides from a different track namespace", () => {
    const project = multi();
    project.textTracks[0]!.visible = false;
    const tracks = timedTextTracks(project);
    const title = tracks.find(row => row.kind === "title" && row.id === "titles")!;
    const speech = tracks.find(row => row.kind === "dialogue" && row.id === "titles")!;
    expect(textOutputPreference(title, { kind: "title", trackId: title.id, srt: true }))
      .toEqual({ burn: false, srt: true });
    expect(textOutputPreference(speech, { kind: "dialogue", trackId: speech.id, burn: true }))
      .toEqual({ burn: true, srt: true });
    expect(() => textOutputPreference(title, { kind: "dialogue", trackId: speech.id, burn: true }))
      .toThrow(/stale/);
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
