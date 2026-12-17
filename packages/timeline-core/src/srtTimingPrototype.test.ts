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
  function preserve({ group, rounded }: ReturnType<typeof boundary>) {
    // Restore the entire group together so equal boundaries stay equal.
    const collision = group.starts && group.ends && group.min !== group.max;
    const outsideTolerance = Math.max(rounded - group.min, group.max - rounded) > 100;
    return collision || outsideTolerance;
  }
  function editable(edge: ReturnType<typeof boundary>): Edge {
    const offset = BigInt(edge.ms) * rate - edge.frame * frameMs;
    return preserve(edge) && offset !== 0n ? { frame: edge.frame, offset } : { frame: edge.frame };
  }
  const rows = pairs.map(([a, b], id) => ({ id, start: editable(a), end: editable(b) }));
  return {
    editable: rows,
    output: times(rows, fps),
    frames: pairs.map(([a, b]) => [Number(a.frame), Number(b.frame)]),
    collapsed: pairs.filter(([a, b]) => a.frame === b.frame).length,
    exceptions: rows.reduce((count, row) =>
      count + Number(row.start.offset !== undefined) + Number(row.end.offset !== undefined), 0),
  };
}

// Exact residuals are in 1/fps.num milliseconds. Test arithmetic only, never JSON.
type Edge = { frame: bigint; offset?: bigint };
type Row = { id: number; start: Edge; end: Edge };

function times(rows: Row[], fps: Rational = thirty): Interval[] {
  const rate = BigInt(fps.num);
  function ms(edge: Edge) {
    const ticks = edge.frame * 1000n * BigInt(fps.den) + (edge.offset ?? 0n);
    if (ticks < 0n) throw new Error("Before project start");
    return Number((ticks + rate / 2n) / rate);
  }
  return rows.map(row => {
    const start = ms(row.start), end = ms(row.end);
    if (end <= start) throw new Error("Invalid SRT duration");
    return [start, end];
  });
}

function move(row: Row, delta: bigint): Row {
  const shift = (edge: Edge) => ({ ...edge, frame: edge.frame + delta });
  return { ...row, start: shift(row.start), end: shift(row.end) };
}

// Simulate a reversible batch of replacements/deletions by stable ID.
type Patch = Map<number, Row | null>;
function apply(rows: Row[], patch: Patch, fps: Rational = thirty) {
  const next = new Map(rows.map(row => [row.id, row]));
  const inverse: Patch = new Map();
  for (const [id, replacement] of patch) {
    inverse.set(id, next.get(id) ?? null);
    if (replacement) next.set(id, replacement);
    else next.delete(id);
  }
  const result = [...next.values()].sort((a, b) => a.id - b.id);
  times(result, fps);
  return { rows: result, inverse };
}

describe("disposable timing edits", () => {
  it("keeps surviving endpoints after deletion and clears only a deliberately edited edge", () => {
    const { editable } = projectTimes([[0, 1002], [1001, 2002], [2001, 3000]]);
    const deleted = apply(editable, new Map([[0, null]]));
    expect(times(deleted.rows)).toEqual([[1001, 2002], [2001, 3000]]);
    const trimmed = apply(deleted.rows, new Map([[1, { ...deleted.rows[0]!, start: { frame: 33n } }]]));
    expect(times(trimmed.rows)).toEqual([[1100, 2002], [2001, 3000]]);
    const undo = apply(trimmed.rows, trimmed.inverse);
    expect(undo.rows).toEqual(deleted.rows);
    expect(apply(undo.rows, deleted.inverse).rows).toEqual(editable);
    expect(apply(undo.rows, undo.inverse).rows).toEqual(trimmed.rows);
  });

  it("moves a group repeatedly at fractional FPS without rounding each step or moving neighbors", () => {
    const fps = { num: 30000, den: 1001 };
    const { editable } = projectTimes([[0, 1002], [1001, 2002], [2500, 3000]], fps);
    const shift = (rows: Row[], delta: bigint) =>
      apply(rows, new Map(rows.slice(0, 2).map(row => [row.id, move(row, delta)])), fps);
    let rows = editable;
    for (let i = 0; i < 30; i++) rows = shift(rows, 1n).rows;
    const batch = shift(editable, 30n);
    expect(rows).toEqual(batch.rows);
    expect(times(rows, fps)).toEqual([[1001, 2003], [2002, 3003], times(editable, fps)[2]]);
    expect(rows[2]).toBe(editable[2]);
    const undo = apply(batch.rows, batch.inverse, fps);
    expect(undo.rows).toEqual(editable);
    expect(apply(undo.rows, undo.inverse, fps).rows).toEqual(batch.rows);
  });

  it("rejects the whole move on a negative residual at frame zero or an inverted trim", () => {
    const { editable } = projectTimes([[999, 2000], [500, 1001]]);
    const before = editable.map(row => ({ ...row, start: { ...row.start }, end: { ...row.end } }));
    expect(() => apply(editable, new Map([[1, move(editable[1]!, 1n)], [0, move(editable[0]!, -30n)]])))
      .toThrow("Before project start");
    expect(() => apply(editable, new Map([[0, { ...editable[0]!, end: { frame: 29n } }]])))
      .toThrow("Invalid SRT duration");
    expect(editable).toEqual(before);
  });

  it("retains SRT-only cues on move and reprojects effective times when FPS changes", () => {
    const { editable } = projectTimes([[1001, 1002]]);
    const moved = move(editable[0]!, 30n);
    expect(moved.start.frame).toBe(moved.end.frame);
    expect(times([moved])).toEqual([[2001, 2002]]);
    const fps = { num: 24000, den: 1001 };
    const converted = projectTimes(times([moved]), fps);
    expect(times(converted.editable, fps)).toEqual([[2001, 2002]]);
    expect(times([{ ...moved, end: { frame: 63n } }])).toEqual([[2001, 2100]]);
  });
});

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
    expect(result).toMatchObject({ output: [[1001, 1002]], frames: [[30, 30]], collapsed: 1, exceptions: 2 });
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
