import { captionCuesError, hasUnsupportedCaptionControls, type CaptionCue, type Rational } from "@ve/schema";

export const MAX_SRT_BYTES = 2 * 1024 * 1024;
type ParsedSrt = { ok: true; cues: CaptionCue[] } | { ok: false; message: string };
const timestamp = /^(\d{2,}):([0-5]\d):([0-5]\d)[,.](\d{3})$/;
const rounded = (value: bigint, divisor: bigint) => (value + divisor / 2n) / divisor;
const safeNumber = (value: bigint) => value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : NaN;

export function parseSrt(text: string, fps: Rational, newId: () => string): ParsedSrt {
  const content = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/^(?:[ \t]*\n)+|(?:\n[ \t]*)+$/g, "");
  if (!content.trim()) return { ok: false, message: "The SRT file is empty. Existing captions were not changed." };
  if (hasUnsupportedCaptionControls(content)) {
    return { ok: false, message: "SRT text contains unsupported control characters." };
  }
  const cues: CaptionCue[] = [];
  const intervals: { start: bigint; end: bigint }[] = [];
  for (const [index, block] of content.split(/\n[ \t]*\n+/).entries()) {
    const lines = block.split("\n");
    if (/^\d+$/.test(lines[0]!.trim())) lines.shift();
    const times = lines.shift()?.trim().split(/\s+-->\s+/);
    const matches = times?.map((time) => timestamp.exec(time));
    if (matches?.length !== 2 || !matches[0] || !matches[1]) {
      return { ok: false, message: `SRT cue ${index + 1} needs HH:MM:SS,mmm --> HH:MM:SS,mmm timing.` };
    }
    const milliseconds = (match: RegExpExecArray) =>
      ((BigInt(match[1]!) * 60n + BigInt(match[2]!)) * 60n + BigInt(match[3]!)) * 1000n + BigInt(match[4]!);
    const start = milliseconds(matches[0]), end = milliseconds(matches[1]);
    if (start >= end) return { ok: false, message: `SRT cue ${index + 1} must end after it starts.` };
    intervals.push({ start, end });
    const frame = (ms: bigint) => safeNumber(rounded(ms * BigInt(fps.num), 1000n * BigInt(fps.den)));
    cues.push({ id: newId(), start: frame(start), end: frame(end), text: lines.join("\n") });
  }
  intervals.sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : 0);
  if (intervals.some((interval, i) => i > 0 && interval.start < intervals[i - 1]!.end)) {
    return { ok: false, message: "SRT cues overlap. Fix the file before importing; existing captions were not changed." };
  }
  const problem = captionCuesError(cues);
  if (problem) return { ok: false, message: `${problem} SRT times are rounded to the nearest project frame; very short cues may collapse.` };
  return { ok: true, cues: cues.sort((a, b) => a.start - b.start) };
}

function time(ms: bigint) {
  const pad = (value: bigint, length = 2) => String(value).padStart(length, "0");
  return `${pad(ms / 3600000n)}:${pad(ms / 60000n % 60n)}:${pad(ms / 1000n % 60n)},${pad(ms % 1000n, 3)}`;
}

/** Display a validated Dialogue endpoint, including its signed sub-frame residual. */
export function formatDialogueTimestamp(frame: number, fps: Rational, offset = 0): string {
  return time(rounded(BigInt(frame) * BigInt(fps.den) * 1000n + BigInt(offset), BigInt(fps.num)));
}

export function serializeSrt(cues: CaptionCue[], fps: Rational): string {
  const problem = captionCuesError(cues);
  if (problem) throw new Error(problem);
  const milliseconds = (frame: number) => rounded(BigInt(frame) * BigInt(fps.den) * 1000n, BigInt(fps.num));
  return [...cues].sort((a, b) => a.start - b.start).map((cue, index) => {
    const start = milliseconds(cue.start), end = milliseconds(cue.end);
    if (start >= end) throw new Error("A caption is shorter than SRT's millisecond precision. Lengthen it before exporting.");
    if (hasUnsupportedCaptionControls(cue.text) || /\r|\n[ \t]*\n|^\n|\n$/.test(cue.text)) {
      throw new Error("SRT cannot preserve caption control characters or blank lines inside a cue. Edit the text before exporting.");
    }
    return `${index + 1}\r\n${time(start)} --> ${time(end)}\r\n${cue.text.replace(/\n/g, "\r\n")}\r\n`;
  }).join("\r\n");
}
