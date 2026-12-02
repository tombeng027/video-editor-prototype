import type { TextBackground, TextClip, TextOutline, TextRun, TextShadow } from "./project.js";

export const DEFAULT_TEXT_OUTLINE: TextOutline = { color: "#000000", width: 2 };
export const DEFAULT_TEXT_SHADOW: TextShadow = { color: "#000000", opacity: 0.6, blur: 6, offsetX: 3, offsetY: 3 };
export const DEFAULT_TEXT_BACKGROUND: TextBackground = { color: "#000000", opacity: 0.65, padding: 8 };

export function textBackgroundCssColor(background: TextBackground): string {
  const red = Number.parseInt(background.color.slice(1, 3), 16);
  const green = Number.parseInt(background.color.slice(3, 5), 16);
  const blue = Number.parseInt(background.color.slice(5, 7), 16);
  return `rgba(${red}, ${green}, ${blue}, ${background.opacity})`;
}

export function textRuns(clip: Pick<TextClip, "text" | "style" | "runs">): TextRun[] {
  return clip.runs ?? [{ text: clip.text, bold: clip.style.bold, italic: clip.style.italic }];
}

export function withTextRuns(clip: TextClip, input: readonly TextRun[]): TextClip {
  const runs: TextRun[] = [];
  const append = (run: TextRun) => {
    if (!run.text) return;
    const previous = runs[runs.length - 1];
    if (previous && previous.bold === run.bold && previous.italic === run.italic) previous.text += run.text;
    else runs.push({ ...run });
  };
  for (const run of input) {
    // Paragraph and soft-break editors must agree about invisible newline formatting.
    for (const part of run.text.replace(/\r\n?/g, "\n").split(/(\n)/)) {
      if (part === "\n") {
        const previous = runs[runs.length - 1];
        append({ text: part, bold: previous?.bold ?? clip.style.bold, italic: previous?.italic ?? clip.style.italic });
      } else append({ ...run, text: part });
    }
  }
  const next = { ...clip, text: runs.map((run) => run.text).join("") };
  if (runs.every((run) => run.bold === clip.style.bold && run.italic === clip.style.italic)) delete next.runs;
  else next.runs = runs;
  return next;
}
