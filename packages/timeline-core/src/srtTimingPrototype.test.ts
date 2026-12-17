import { describe, expect, it } from "vitest";
import type { Rational } from "@ve/schema";
import { parseSrt, serializeSrt } from "./srt.js";

// Disposable experiment on validated SRT millisecond pairs. No project writes.
type Interval = readonly [number, number];
const thirty = { num: 30, den: 1 };

function projectTimes(source: readonly Interval[], fps: Rational = thirty) {
  const frameMs = 1000n * BigInt(fps.den);
  const rate = BigInt(fps.num);
  const groups = new Map<bigint, { starts: boolean; ends: boolean; min: number; max: number }>();
  function boundary(ms: number, start: boolean) {
    const frame = (BigInt(ms) * rate + frameMs / 2n) / frameMs;
    const rounded = Number((frame * frameMs + rate / 2n) / rate);
    const group = groups.get(frame) ?? { starts: false, ends: false, min: ms, max: ms };
    group.starts ||= start;
    group.ends ||= !start;
    group.min = Math.min(group.min, ms);
    group.max = Math.max(group.max, ms);
    groups.set(frame, group);
    return { ms, frame, rounded, group };
  }
  const pairs = source.map(([start, end]) => {
    if (start >= end) throw new Error("Invalid interval");
    return [boundary(start, true), boundary(end, false)] as const;
  });
  let exceptions = 0;
  function exportTime({ ms, rounded, group }: ReturnType<typeof boundary>) {
    // Restore the entire group together so equal boundaries stay equal.
    const collision = group.starts && group.ends && group.min !== group.max;
    const outsideTolerance = Math.max(rounded - group.min, group.max - rounded) > 100;
    if (!collision && !outsideTolerance) return rounded;
    if (ms !== rounded) exceptions++;
    return ms;
  }
  return {
    output: pairs.map(([a, b]): Interval => [exportTime(a), exportTime(b)]),
    frames: pairs.map(([a, b]) => [Number(a.frame), Number(b.frame)]),
    collapsed: pairs.filter(([a, b]) => a.frame === b.frame).length,
    exceptions,
  };
}

describe("SRT timing exception prototype", () => {
  it("matches live conversion on 1,000 ordinary adjacent cues with no extra endpoints", () => {
    const source = Array.from({ length: 1000 }, (_, i): Interval => [1001 + i * 701, 1702 + i * 701]);
    const stamp = (ms: number) => new Date(ms).toISOString().slice(11, 23).replace(".", ",");
    const srt = (pairs: readonly Interval[]) => pairs.map(([a, b], i) =>
      [String(i + 1), stamp(a) + " --> " + stamp(b), "Line", ""].join("\r\n")).join("\r\n");
    for (const fps of [thirty, { num: 24000, den: 1001 }]) {
      const result = projectTimes(source, fps);
      let id = 0;
      const parsed = parseSrt(srt(source), fps, () => String(++id));
      if (!parsed.ok) throw new Error(parsed.message);
      expect(result.exceptions).toBe(0);
      expect(result.frames).toEqual(parsed.cues.map(c => [c.start, c.end]));
      expect(srt(result.output)).toBe(serializeSrt(parsed.cues, fps));
    }
  });

  it("retains a collapsed cue for SRT without assigning it a fake video frame", () => {
    const result = projectTimes([[1001, 1002]]);
    expect(result).toEqual({ output: [[1001, 1002]], frames: [[30, 30]], collapsed: 1, exceptions: 2 });
    expect(() => projectTimes([[1001, 1001]])).toThrow("Invalid interval");
  });

  it("recovers a brief overlap and gap with only the changed endpoints", () => {
    const source: Interval[] = [[0, 1001], [1000, 2000], [2001, 3000]];
    const result = projectTimes(source);
    expect(result.frames).toEqual([[0, 30], [30, 60], [60, 90]]);
    expect(result.output).toEqual(source);
    expect(result.exceptions).toBe(2);
  });

  it("isolates sparse exceptions in a long file and exposes the dense worst case", () => {
    const source = Array.from({ length: 1000 }, (_, i): Interval => [i * 1000, (i + 1) * 1000]);
    source[100] = [100000, 101001];
    source[500] = [500001, 501000];
    source[800] = [800001, 800002];
    const result = projectTimes(source);
    expect(result.output).toEqual(source);
    expect(result.exceptions).toBe(4);
    expect(result.collapsed).toBe(1);
    const tiny = Array.from({ length: 1000 }, (_, i): Interval => [i * 1000 + 1, i * 1000 + 2]);
    expect(projectTimes(tiny).exceptions).toBe(2000);
  });

  it("accepts 100 ms and retains larger deviations at low frame rates", () => {
    const fps = { num: 2, den: 1 };
    expect(projectTimes([[100, 1100]], fps).output).toEqual([[0, 1000]]);
    expect(projectTimes([[101, 1101]], fps).output).toEqual([[101, 1101]]);
  });

  it("preserves all start/end relationships through repeated projection of dense dialogue", () => {
    const source: Interval[] = [[0, 5000], [1000, 2000], [1000, 2000], [1100, 1200]];
    for (let i = 0; i < 80; i++) source.push([990 + i, 991 + 2 * i]);
    for (const fps of [thirty, { num: 30000, den: 1001 }, { num: 2, den: 1 }]) {
      const { output } = projectTimes(source, fps);
      const relations = (pairs: Interval[]) => pairs.map(([start]) =>
        pairs.map(([, end]) => Math.sign(start - end)));
      expect(relations(output)).toEqual(relations(source));
      expect(projectTimes(output, fps).output).toEqual(output);
    }
  });
});
