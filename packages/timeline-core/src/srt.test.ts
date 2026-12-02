import { describe, expect, it } from "vitest";
import { parseSrt, serializeSrt } from "./srt.js";

const fps = { num: 30000, den: 1001 };
const parse = (text: string) => {
  let id = 0;
  return parseSrt(text, fps, () => `cue${++id}`);
};

describe("SRT interchange", () => {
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
