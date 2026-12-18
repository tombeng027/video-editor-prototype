import { describe, expect, it } from "vitest";
import { analyzeSpeakerLabels } from "./speakerLabels.js";
import { parseSrt, serializeSrt } from "./srt.js";

const analyze = (...lines: string[]) => analyzeSpeakerLabels(lines.map((text, i) => ({
  id: String(i), start: i * 30, end: (i + 1) * 30, text,
})));

describe("SRT speaker suggestions", () => {
  it("keeps possible inline replies intact for review", () => {
    const result = analyze("John: First", "John: Hello — Sarah: Hi", "[John] Hello [Sarah] Hi", "John: Last", "[John]:");
    expect(result.suggestions[0]?.cueIds).toEqual(["0", "3"]);
    expect(result.review.map(item => [item.cueId, item.reason])).toEqual([["1", "ambiguous"], ["2", "ambiguous"]]);
    expect(result.unassigned).toEqual(["4"]);
  });

  it("groups recurring labels across formats without guessing aliases", () => {
    const result = analyze("John: Hello", "[JOHN] Welcome", "(Sarah) Yes", "Sarah: Okay",
      "Speaker 1: A", "Speaker 1: B", "Narrator: Once");
    expect(result.suggestions).toEqual([
      { label: "John", variants: ["John", "JOHN"], cueIds: ["0", "1"] },
      { label: "Sarah", variants: ["Sarah"], cueIds: ["2", "3"] },
      { label: "Speaker 1", variants: ["Speaker 1"], cueIds: ["4", "5"] },
    ]);
    expect(result.review).toEqual([{ cueId: "6", labels: ["Narrator"], reason: "single" }]);
  });

  it("handles international names, canonical accents and full-width separators", () => {
    const result = analyze("Zoë: Hi", "Zoe\u0308: Hey", "小明：你好", "[小明] 再见", "Anne-Marie: A", "Anne-Marie: B");
    expect(result.suggestions.map(group => group.cueIds)).toEqual([["0", "1"], ["2", "3"], ["4", "5"]]);
  });

  it("leaves unlabelled dialogue, timestamps, URLs and common sound cues unassigned", () => {
    const examples = ["Hello", "- Hi", "Time: 10:30", "10:30 AM", "[Music]", "[Music playing] Hey",
      "(laughs) Okay", "https://example.com", "<b>John:</b> Hello"];
    const result = analyze(...examples, ...examples);
    expect(result.unassigned).toHaveLength(examples.length * 2);
    expect(result.suggestions).toEqual([]);
    expect(result.review).toEqual([]);
  });

  it("keeps mixed dialogue intact and counts recurrence across cues, not lines", () => {
    const result = analyze("- John: A\n- Sarah: B", "John: A\n- B", "A\nSarah: B", "John: A\nJohn: B");
    expect(result.suggestions).toEqual([]);
    expect(result.review).toEqual([
      { cueId: "0", labels: ["John", "Sarah"], reason: "mixed" },
      { cueId: "1", labels: ["John"], reason: "ambiguous" },
      { cueId: "2", labels: ["Sarah"], reason: "ambiguous" },
      { cueId: "3", labels: ["John"], reason: "single" },
    ]);
  });

  it("accounts for every parsed cue once and preserves timing, literal text and SRT output", () => {
    const fps = { num: 30, den: 1 };
    let id = 0;
    const parsed = parseSrt("00:00:00,000 --> 00:00:01,000\nJohn: First\ncontinued\n\n" +
      "00:00:01,000 --> 00:00:02,000\nJohn: <b>Next</b>\n\n" +
      "00:00:02,000 --> 00:00:03,000\nHello\n\n00:00:03,000 --> 00:00:04,000\nSarah: Yes", fps, () => String(++id));
    if (!parsed.ok) throw new Error(parsed.message);
    const before = serializeSrt(parsed.cues, fps);
    const result = analyzeSpeakerLabels(Object.freeze(parsed.cues.map(cue => Object.freeze(cue))));
    expect([...result.suggestions.flatMap(group => group.cueIds), ...result.unassigned,
      ...result.review.map(item => item.cueId)].sort()).toEqual(["1", "2", "3", "4"]);
    expect(serializeSrt(parsed.cues, fps)).toBe(before);
  });
});
