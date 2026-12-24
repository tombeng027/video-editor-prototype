import { expect, it } from "vitest";
import { allocateTimedTextRows } from "./timedTextAllocation.js";
import { parseDialogueSrt } from "./srt.js";

const cue = (start: number, end: number) => ({ start, end });

it("plans the reviewed 3+1 example without changing source order or payloads", () => {
  const source = Object.freeze([cue(9, 12), cue(3, 6), cue(5, 8), cue(1, 4)]
    .map((item, id) => Object.freeze({ ...item, id, text: "Line " + id })));
  const rows = allocateTimedTextRows(source);
  expect(rows.map(row => row.map(item => item.id))).toEqual([[3, 2, 0], [1]]);
  expect(rows[0]![0]).toBe(source[3]);
  expect(allocateTimedTextRows([...source].reverse())).toEqual(rows);
});

it("keeps identical entries distinct and uses row order to break equal end ties", () => {
  const input = [cue(0, 3), cue(0, 3), cue(0, 3), cue(3, 4), cue(3, 6)];
  const rows = allocateTimedTextRows(input);
  expect(rows.map(row => row.map(item => input.indexOf(item)))).toEqual([[0, 3], [1, 4], [2]]);
});

it("returns to the first free row even when another finished earlier", () => {
  const input = [cue(0, 10), cue(1, 3), cue(2, 7), cue(10, 11)];
  expect(allocateTimedTextRows(input).map(row => row.length)).toEqual([2, 1, 1]);
  expect(allocateTimedTextRows([])).toEqual([]);
});

it("rejects invalid and residual intervals before allocating any rows", () => {
  for (const bad of [cue(-1, 2), cue(1, 1), cue(3, 2), cue(0.5, 2), cue(1, Infinity),
    cue(1, Number.MAX_SAFE_INTEGER + 1), { ...cue(1, 3), startOffset: -10 }, { ...cue(1, 3), endOffset: 2 }]) {
    expect(() => allocateTimedTextRows([cue(0, 1), bad])).toThrow(/Entry 2/);
  }
});

it("accepts parsed whole-frame overlap but never stretches a one-millisecond cue", () => {
  let id = 0;
  const parse = (s: string) => {
    const result = parseDialogueSrt(s, { num: 30, den: 1 }, () => String(++id));
    if (!result.ok) throw new Error(result.message);
    return result.cues;
  };
  const source = parse("00:00:00,000 --> 00:00:02,000\nA\n\n00:00:01,000 --> 00:00:03,000\nB");
  expect(allocateTimedTextRows(source)).toHaveLength(2);
  expect(() => allocateTimedTextRows(parse("00:00:01,001 --> 00:00:01,002\nTiny"))).toThrow(RangeError);
});

it("matches peak simultaneous demand and preserves every entry across nested and touching intervals", () => {
  for (let k = 1; k <= 40; k++) {
    const input = Array.from({ length: k * 5 }, (_, i) => {
      const start = (i * 37 + k) % 61;
      return cue(start, start + 1 + ((i * 13 + k) % 20));
    });
    const peak = Math.max(...input.map(({ start }) => input.filter(c => c.start <= start && start < c.end).length));
    const rows = allocateTimedTextRows(input);
    expect(rows).toHaveLength(peak);
    expect(rows.every(row => row.every((c, i) => !i || row[i - 1]!.end <= c.start))).toBe(true);
    expect(rows.flat()).toHaveLength(input.length);
    const seen = new Set(rows.flat());
    expect(input.every(item => seen.has(item))).toBe(true);
  }
});
