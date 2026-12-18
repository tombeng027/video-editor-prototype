import { describe, expect, it } from "vitest";
import { StoredProjectSchema, toStoredProject } from "@ve/schema";
import { createEmptyProject } from "./project.js";
import { parseDialogueSrt, parseSrt, serializeSrt } from "./srt.js";

const fps = { num: 30000, den: 1001 };
describe("disposable Dialogue import candidates", () => {
  const source = "1\r\n00:00:01,001 --> 00:00:01,002\r\nJo: Ready?\r\nYes!\r\n\r\n" +
    "2\r\n00:00:00,000 --> 00:00:05,010\r\nSam: Yes.";
  it("keeps source order, precise review times and literal words separate from storage metadata", () => {
    let id = 0;
    const parsed = parseDialogueSrt(source, fps, () => String(++id));
    if (!parsed.ok) throw new Error(parsed.message);
    expect(parsed.sourceTimes.get("1")).toEqual({ startMs: 1001, endMs: 1002 });
    expect(parsed.sourceTimes.get("2")).toEqual({ startMs: 0, endMs: 5010 });
    expect(parsed.cues).toEqual([
      { id: "1", start: 30, end: 30, endOffset: 30000, text: "Jo: Ready?\nYes!" },
      { id: "2", start: 0, end: 150, text: "Sam: Yes." },
    ]);
    const project = toStoredProject(createEmptyProject({ id: "p", name: "Test", width: 640, height: 360, fps }));
    project.dialogueTracks.push({ id: "row", name: "Dialogue", locked: false, order: 0, burn: true, srt: true, cues: parsed.cues });
    expect(StoredProjectSchema.parse(JSON.parse(JSON.stringify(project)))).toEqual(project);
    expect(parseSrt(source, fps, () => String(++id))).toMatchObject({ ok: false, message: expect.stringContaining("overlap") });
  });
  it("rejects invalid inputs without returning partial candidates", () => {
    for (const result of [
      parseDialogueSrt(source, fps, () => "duplicate"),
      parseDialogueSrt(source, { num: 0, den: 1 }, () => "id"),
      parseDialogueSrt(source.replace("Sam: Yes.", "x".repeat(2001)), fps, () => "id"),
      parseDialogueSrt(source.replace("00:00:05", "999999999999:00:05"), fps, () => "id"),
    ]) {
      expect(result).toEqual({ ok: false, message: expect.any(String) });
    }
  });
});
const parse = (text: string) => {
  let id = 0;
  return parseSrt(text, fps, () => `cue${++id}`);
};

describe("SRT interchange", () => {
  it.each([[24000, 1001], [24, 1], [25, 1], [30000, 1001], [30, 1], [50, 1], [60000, 1001], [60, 1]] as const)(
    "bounds endpoint rounding and stabilizes at fixed %i/%i fps", (num, den) => {
      const rate = { num, den };
      const stamp = (ms: number) => new Date(ms).toISOString().slice(11, 23).replace(".", ",");
      const boundaries = Array.from({ length: 1001 }, (_, i) => 20_000_000 + i * 2003);
      const source = boundaries.map(t => stamp(t) + " --> " + stamp(t + 701) + "\nLine").join("\n\n");
      const roundTrip = (input: string) => {
        let id = 0;
        const result = parseSrt(input, rate, () => String(++id));
        if (!result.ok) throw new Error(result.message);
        return serializeSrt(result.cues, rate);
      };
      const first = roundTrip(source);
      const times = [...first.matchAll(/(\d+):(\d+):(\d+),(\d+)/g)].map(match =>
        Number(match[1]) * 3600000 + Number(match[2]) * 60000 + Number(match[3]) * 1000 + Number(match[4]));
      expect(times).toHaveLength(boundaries.length * 2);
      const errors = times.map((ms, i) => Math.abs(ms - boundaries[Math.floor(i / 2)]! - (i % 2) * 701));
      expect(Math.max(...errors)).toBeLessThanOrEqual(Math.min(100, 500 * den / num + 0.5));
      let current = first;
      for (let i = 0; i < 10; i++) current = roundTrip(current);
      expect(current).toBe(first);
    });

  it("exposes collapse and loss of a tiny overlap when rounding individual intervals", () => {
    const rate = { num: 30, den: 1 };
    const read = (times: string) => parseSrt(times + "\nLine", rate, () => "cue");
    expect(read("00:00:01,001 --> 00:00:01,002")).toMatchObject({ ok: false, message: /collapse/ });
    expect(read("00:00:00,000 --> 00:00:01,001")).toMatchObject({ cues: [{ end: 30 }] });
    expect(read("00:00:01,000 --> 00:00:02,000")).toMatchObject({ cues: [{ start: 30 }] });
  });

  it("reads BOM/CRLF, multiline Unicode and literal markup; fractional-rate export/import preserves frames", () => {
    const text = "\uFEFF7\r\n00:00:01,001 --> 00:00:02,002\r\nHello <b>literal</b>\r\n\u4e16\u754c\r\n\r\n9\r\n01:02:03.004 --> 01:02:04.005\r\nNext\r\n";
    const result = parse(text);
    if (!result.ok) throw new Error(result.message);
    expect(result.cues[0]).toEqual({ id: "cue1", start: 30, end: 60, text: "Hello <b>literal</b>\n\u4e16\u754c" });
    const serialized = serializeSrt(result.cues, fps);
    expect(serialized).toContain("1\r\n00:00:01,001 --> 00:00:02,002");
    const reparsed = parse(serialized);
    expect(reparsed).toEqual(result);
  });

  it("allows adjacency and sorts whole cues without altering whitespace or words", () => {
    const result = parse("2\n00:00:02,002 --> 00:00:03,003\n tail  \n\n1\n00:00:01,001 --> 00:00:02,002\n first  \n");
    expect(result).toMatchObject({ ok: true, cues: [
      { start: 30, end: 60, text: " first  " }, { start: 60, end: 90, text: " tail  " },
    ] });
  });

  it.each([
    "", "1\n00:60:00,000 --> 00:61:00,000\nBad minutes",
    "1\n00:00:02,000 --> 00:00:01,000\nReversed",
    "1\n00:00:00,001 --> 00:00:00,002\nCollapsed",
    "1\n00:00:00,000 --> 00:00:01,000\nA\n\n2\n00:00:00,999 --> 00:00:02,000\nOverlap",
    `1\n00:00:00,000 --> 00:00:01,000\n${"x".repeat(2001)}`,
    "1\n999999999999999999999:00:00,000 --> 999999999999999999999:00:01,000\nUnsafe",
    "1\n00:00:00,000 --> 00:00:01,000\n\n2\ninvalid\nNo partial import",
  ])("rejects the entire invalid input without partial cues", (text) => {
    const result = parse(text);
    expect(result.ok).toBe(false);
    expect(result).not.toHaveProperty("cues");
  });

  it("does not export ambiguous blank lines as a success-shaped SRT file", () => {
    expect(() => serializeSrt([{ id: "a", start: 0, end: 30, text: "A\n\nB" }], fps)).toThrow(/blank lines/);
  });
});
