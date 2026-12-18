import { CaptionCueSchema, captionCuesError, hasUnsupportedCaptionControls, RationalSchema, type CaptionCue, type Rational } from "@ve/schema";

export const MAX_SRT_BYTES = 2 * 1024 * 1024;
type ParsedSrt = { ok: true; cues: CaptionCue[] } | { ok: false; message: string };
const timestamp = /^(\d{2,}):([0-5]\d):([0-5]\d)[,.](\d{3})$/;
const rounded = (value: bigint, divisor: bigint) => (value + divisor / 2n) / divisor;
const safeNumber = (value: bigint) => value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : NaN;

type SourceCue = { start: bigint; end: bigint; text: string };
type ParseFailure = { ok: false; message: string };

function parseTimestamp(value: string) {
  const match = timestamp.exec(value);
  return match && ((BigInt(match[1]!) * 60n + BigInt(match[2]!)) * 60n + BigInt(match[3]!)) * 1000n + BigInt(match[4]!);
}

function readSrt(text: string): { ok: true; source: SourceCue[] } | ParseFailure {
  const content = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/^(?:[ \t]*\n)+|(?:\n[ \t]*)+$/g, "");
  if (!content.trim()) return { ok: false, message: "The SRT file is empty. Existing captions were not changed." };
  if (hasUnsupportedCaptionControls(content)) {
    return { ok: false, message: "SRT text contains unsupported control characters." };
  }
  const source: SourceCue[] = [];
  for (const [index, block] of content.split(/\n[ \t]*\n+/).entries()) {
    const lines = block.split("\n");
    if (/^\d+$/.test(lines[0]!.trim())) lines.shift();
    const times = lines.shift()?.trim().split(/\s+-->\s+/);
    const start = times?.length === 2 ? parseTimestamp(times[0]!) : null;
    const end = times?.length === 2 ? parseTimestamp(times[1]!) : null;
    if (start === null || end === null) {
      return { ok: false, message: `SRT cue ${index + 1} needs HH:MM:SS,mmm --> HH:MM:SS,mmm timing.` };
    }
    if (start >= end) return { ok: false, message: `SRT cue ${index + 1} must end after it starts.` };
    source.push({ start, end, text: lines.join("\n") });
  }
  return { ok: true, source };
}

/** Existing single-lane import keeps its whole-frame and non-overlap rules. */
export function parseSrt(text: string, fps: Rational, newId: () => string): ParsedSrt {
  const parsed = readSrt(text);
  if (!parsed.ok) return parsed;
  const intervals = parsed.source;
  const frame = (ms: bigint) => safeNumber(rounded(ms * BigInt(fps.num), 1000n * BigInt(fps.den)));
  const cues = intervals.map(item => ({ id: newId(), start: frame(item.start), end: frame(item.end), text: item.text }));
  intervals.sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : 0);
  if (intervals.some((interval, i) => i > 0 && interval.start < intervals[i - 1]!.end)) {
    return { ok: false, message: "SRT cues overlap. Fix the file before importing; existing captions were not changed." };
  }
  const problem = captionCuesError(cues);
  if (problem) return { ok: false, message: `${problem} SRT times are rounded to the nearest project frame; very short cues may collapse.` };
  return { ok: true, cues: cues.sort((a, b) => a.start - b.start) };
}

export type DialogueCandidate = CaptionCue & { startOffset?: number; endOffset?: number };
export type ParsedDialogue = {
  ok: true;
  fps: Rational;
  cues: DialogueCandidate[];
  sourceTimes: Map<string, { startMs: number; endMs: number }>;
} | ParseFailure;

/** Disposable, source-ordered candidates. Keep original times separate for impact review. */
export function parseDialogueSrt(text: string, fps: Rational, newId: () => string): ParsedDialogue {
  if (!RationalSchema.safeParse(fps).success) return { ok: false, message: "Invalid project frame rate." };
  const parsed = readSrt(text);
  if (!parsed.ok) return parsed;
  const rate = BigInt(fps.num), unit = 1000n * BigInt(fps.den);
  const groups = new Map<bigint, { first: bigint; start: boolean; end: boolean; distinct: boolean; outside: boolean }>();
  function boundary(ms: bigint, kind: "start" | "end") {
    const frame = rounded(ms * rate, unit);
    const group = groups.get(frame) ?? { first: ms, start: false, end: false, distinct: false, outside: false };
    group[kind] = true;
    group.distinct ||= group.first !== ms;
    const delta = rounded(frame * unit, rate) - ms;
    group.outside ||= delta < -100n || delta > 100n;
    groups.set(frame, group);
    return { ms, frame, group };
  }
  // Resolve after collecting both sides. Equal boundaries must move together.
  function residual({ group, ms, frame }: ReturnType<typeof boundary>) {
    return group.outside || (group.start && group.end && group.distinct)
      ? Number(ms * rate - frame * unit) : 0;
  }
  const pairs = parsed.source.map(item => ({
    start: boundary(item.start, "start"), end: boundary(item.end, "end"), text: item.text,
  }));
  const cues: DialogueCandidate[] = [];
  const sourceTimes = new Map<string, { startMs: number; endMs: number }>();
  for (const [i, pair] of pairs.entries()) {
    const start = safeNumber(pair.start.frame), end = safeNumber(pair.end.frame);
    const startMs = safeNumber(pair.start.ms), endMs = safeNumber(pair.end.ms);
    const startOffset = residual(pair.start), endOffset = residual(pair.end);
    if (![start, end, startMs, endMs, startOffset, endOffset].every(Number.isSafeInteger)) {
      return { ok: false, message: `SRT cue ${i + 1} exceeds safe timing limits.` };
    }
    if (!CaptionCueSchema.shape.text.safeParse(pair.text).success) {
      return { ok: false, message: `SRT cue ${i + 1} needs nonblank text up to 2000 characters.` };
    }
    const id = newId();
    if (!id || sourceTimes.has(id)) return { ok: false, message: "Dialogue cue IDs must be nonempty and unique." };
    sourceTimes.set(id, { startMs, endMs });
    cues.push({ id, start, end, text: pair.text, ...(startOffset && { startOffset }), ...(endOffset && { endOffset }) });
  }
  return { ok: true, fps: { ...fps }, cues, sourceTimes };
}

export function formatSrtTime(ms: bigint) {
  const pad = (value: bigint, length = 2) => String(value).padStart(length, "0");
  return `${pad(ms / 3600000n)}:${pad(ms / 60000n % 60n)}:${pad(ms / 1000n % 60n)},${pad(ms % 1000n, 3)}`;
}

/** Project a validated Dialogue endpoint, including its signed sub-frame residual. */
export function dialogueMilliseconds(frame: number, fps: Rational, offset = 0): bigint {
  return rounded(BigInt(frame) * BigInt(fps.den) * 1000n + BigInt(offset), BigInt(fps.num));
}

export function formatDialogueTimestamp(frame: number, fps: Rational, offset = 0): string {
  return formatSrtTime(dialogueMilliseconds(frame, fps, offset));
}

export function canSerializeSrtText(text: string) {
  return !hasUnsupportedCaptionControls(text) && !/\r|(?:^|\n)[ \t]*(?:\n|$)/.test(text);
}

function srtBlock(index: number, startTime: string, endTime: string, text: string) {
  if (!canSerializeSrtText(text)) {
    throw new Error("SRT cannot preserve caption control characters or blank lines inside a cue. Edit the text before exporting.");
  }
  return `${index + 1}\r\n${startTime} --> ${endTime}\r\n${text.replace(/\n/g, "\r\n")}\r\n`;
}

/** Write the reviewed sequence verbatim. Overlaps are allowed and each file restarts at one. */
export function serializeSrtEntries(entries: readonly { startTime: string; endTime: string; text: string }[]): string {
  let previous = -1n;
  return entries.map(({ startTime, endTime, text }, index) => {
    const start = parseTimestamp(startTime), end = parseTimestamp(endTime);
    if (start === null || end === null || start < previous || start >= end) {
      throw new Error("SRT entries require valid, chronological timestamps and positive durations.");
    }
    previous = start;
    return srtBlock(index, startTime, endTime, text);
  }).join("\r\n");
}

export function serializeSrt(cues: CaptionCue[], fps: Rational): string {
  const problem = captionCuesError(cues);
  if (problem) throw new Error(problem);
  return [...cues].sort((a, b) => a.start - b.start).map((cue, index) => {
    const start = dialogueMilliseconds(cue.start, fps), end = dialogueMilliseconds(cue.end, fps);
    if (start >= end) throw new Error("A caption is shorter than SRT's millisecond precision. Lengthen it before exporting.");
    return srtBlock(index, formatSrtTime(start), formatSrtTime(end), cue.text);
  }).join("\r\n");
}
