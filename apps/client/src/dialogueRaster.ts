import { dialogueShadow, dialogueSurfaceSize, type DialogueMeasurementRequest } from "@ve/timeline-core";
import { dialogueBox, dialogueLine } from "./dialogueLayout.js";
import { withDialogueLayout } from "./dialogueMeasurement.js";

type Line = Readonly<{ text: string; left: number; baseline: number }>;
type Box = Readonly<{ width: number; height: number }>;
export type DialogueDrawing = Box & Readonly<{ font: string; color: string; lines: readonly Line[] }>;

/** Keep grapheme clusters intact. Read the browser's actual soft wraps rather
 * than asking Canvas to wrap independently. Empty rows still advance the baseline. */
function readLines(node: HTMLDivElement, lineHeight: number): Line[] {
  const source = node.firstChild;
  if (!(source instanceof Text) || !Number.isFinite(lineHeight) || lineHeight <= 0) {
    throw new Error("Dialogue line metrics unavailable.");
  }
  const origin = node.getBoundingClientRect();
  const range = document.createRange();
  const rows = new Map<number, { text: string; left: number }>();
  for (const { index, segment } of new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(source.data)) {
    if (/^[\r\n]+$/.test(segment)) continue;
    range.setStart(source, index);
    range.setEnd(source, index + segment.length);
    const bounds = range.getBoundingClientRect();
    const row = Math.floor((bounds.top + bounds.height / 2 - origin.top) / lineHeight);
    if (row < 0 || !bounds.height) throw new Error("Incomplete Dialogue glyph bounds.");
    const line = rows.get(row) ?? { text: "", left: Infinity };
    line.left = Math.min(line.left, bounds.left - origin.left);
    line.text += segment;
    rows.set(row, line);
  }

  // Probe baselines on a separate copy so markers cannot affect soft wrapping.
  const probe = dialogueLine("");
  probe.style.whiteSpace = "pre";
  const markers = new Map<number, HTMLElement>();
  let previous = 0;
  for (const [row, line] of rows) {
    const marker = document.createElement("span");
    marker.style.display = "inline-block";
    probe.append("\n".repeat(row - previous), marker, line.text);
    markers.set(row, marker);
    previous = row;
  }
  node.after(probe);
  try {
    const top = probe.getBoundingClientRect().top;
    return [...rows].map(([row, line]) => ({
      ...line, baseline: Math.round(markers.get(row)!.getBoundingClientRect().top - top),
    }));
  } finally {
    probe.remove();
  }
}

/** Recheck one scheduled cue after preflight. Never retain the DOM or project. */
export function prepareDialogueDrawing(
  area: DialogueMeasurementRequest["area"], text: string, expected: Box & { color?: string }, signal: AbortSignal,
): Promise<DialogueDrawing> {
  return withDialogueLayout({ area, texts: [text], colors: [expected.color ?? null] }, signal, nodes => {
    const node = nodes[0]!;
    const { width, height } = dialogueBox(node, area.width);
    if (width !== expected.width || height !== expected.height || !height ||
        node.clientWidth !== area.width || width > area.width || height > area.height) {
      throw new Error("Dialogue layout changed. Review the delivery again.");
    }
    const style = getComputedStyle(node);
    const font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
    const lines = readLines(node, parseFloat(style.lineHeight));
    if (!style.color) throw new Error("Dialogue foreground color unavailable.");
    return { width, height, font, color: style.color, lines };
  });
}

let surfaceInUse = false;

/** Paint a padded cue and release it after consumption or cancellation.
 * Subtract padding from both scheduled coordinates when compositing. */
export async function withDialogueSurface<T>(
  drawing: DialogueDrawing, maxBytes: number, signal: AbortSignal,
  consume: (surface: HTMLCanvasElement, padding: number) => Promise<T>,
) {
  signal.throwIfAborted();
  if (surfaceInUse) throw new Error("Dialogue surface already in use.");
  const { width, height, font, color, lines } = drawing;
  const size = dialogueSurfaceSize(drawing);
  if (!Number.isSafeInteger(maxBytes) || size.bytes > maxBytes) throw new RangeError("Invalid Dialogue surface or pixel budget.");
  const surface = document.createElement("canvas");
  surfaceInUse = true;
  let interrupt: (() => void) | undefined;
  try {
    surface.width = size.width;
    surface.height = size.height;
    const ctx = surface.getContext("2d");
    if (!ctx || surface.width !== size.width || surface.height !== size.height) throw new Error("Dialogue canvas unavailable.");
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = "left";
    for (const { text, left, baseline } of lines) {
      const metrics = ctx.measureText(text);
      if (left - metrics.actualBoundingBoxLeft < 0 || left + metrics.actualBoundingBoxRight > width ||
          baseline - metrics.actualBoundingBoxAscent < 0 || baseline + metrics.actualBoundingBoxDescent > height) {
        throw new Error("Dialogue glyphs exceed the measured surface.");
      }
    }
    // Move the source outside the surface and offset its shadow back onto
    // the canvas. This paints all shadows behind a single foreground pass.
    ctx.shadowColor = dialogueShadow.color;
    ctx.shadowBlur = dialogueShadow.blur;
    for (const [x, y] of dialogueShadow.offsets) {
      ctx.shadowOffsetX = size.width + x;
      ctx.shadowOffsetY = y;
      for (const line of lines) {
        ctx.fillText(line.text, line.left + size.padding - size.width, line.baseline + size.padding);
      }
    }
    ctx.shadowColor = "transparent";
    for (const line of lines) {
      ctx.fillText(line.text, line.left + size.padding, line.baseline + size.padding);
    }
    const cancelled = new Promise<never>((_, reject) => {
      interrupt = () => reject(signal.reason);
      signal.addEventListener("abort", interrupt, { once: true });
    });
    const result = await Promise.race([cancelled, Promise.resolve().then(() => {
      signal.throwIfAborted();
      return consume(surface, size.padding);
    })]);
    signal.throwIfAborted();
    return result;
  } finally {
    if (interrupt) signal.removeEventListener("abort", interrupt);
    surface.width = surface.height = 0;
    surfaceInUse = false;
  }
}
