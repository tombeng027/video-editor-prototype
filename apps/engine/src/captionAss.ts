import { captionCuesError, hasUnsupportedCaptionControls, textRuns, type CaptionCue } from "@ve/schema";
import type { RenderPlan } from "@ve/timeline-core";

/** ASS events use a centisecond per project frame; exportArgs restores real timestamps after rendering. */
export function captionAss(cues: CaptionCue[], width: number, height: number, textClips: NonNullable<RenderPlan["textClips"]> = []): string {
  const problem = captionCuesError(cues);
  if (problem) throw new Error(problem);
  const time = (frame: number) => {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${Math.floor(frame / 360000)}:${pad(Math.floor(frame / 6000) % 60)}:${pad(Math.floor(frame / 100) % 60)}.${pad(frame % 100)}`;
  };
  const text = (value: string) => {
    if (hasUnsupportedCaptionControls(value)) throw new Error("Caption text contains unsupported control characters.");
    // Doubling a backslash still lets libass interpret \N; a zero-width word joiner prevents that.
    return value.replace(/\\/g, "\\\u2060").replace(/{/g, "\\{").replace(/}/g, "\\}")
      .replace(/\r\n?|\n/g, "\\N");
  };
  const margin = Math.round(width * 0.06), bottom = Math.round(height * 0.06);
  const assColor = (color: string, opacity: number) =>
    `&H${Math.round((1 - opacity) * 255).toString(16).padStart(2, "0")}${color.slice(5, 7)}${color.slice(3, 5)}${color.slice(1, 3)}`;
  const textStyles = textClips.flatMap(({ clip }, index) => {
    const { style, transform } = clip;
    const inset = Math.max(0, Math.round((width - clip.width * width * transform.scale) / 2));
    const align = style.align === "left" ? 4 : style.align === "right" ? 6 : 5;
    const format = (name: string, color: string, outline: string, border: number, borderStyle = 1) =>
      `Style: ${name},${style.fontFamily},${style.fontSize * transform.scale},${color},${color},${outline},&H00000000,${style.bold ? -1 : 0},${style.italic ? -1 : 0},0,0,100,100,0,0,${borderStyle},${border},0,${align},${inset},${inset},0,1`;
    const color = assColor(style.color, transform.opacity);
    const result = [format(`Text${index}`, color, assColor(style.outline?.color ?? "#000000", transform.opacity), (style.outline?.width ?? 0) * transform.scale)];
    if (style.background && style.background.opacity > 0) {
      result.push(format(`TextBackground${index}`, assColor(style.color, 0),
        assColor(style.background.color, style.background.opacity * transform.opacity),
        style.background.padding * transform.scale, 3));
    }
    if (style.shadow && style.shadow.opacity > 0) {
      const shadow = assColor(style.shadow.color, transform.opacity * style.shadow.opacity);
      result.push(format(`TextShadow${index}`, shadow, shadow, 0));
    }
    return result;
  });
  const textEvents = textClips.flatMap(({ clip, layer }, index) => {
    const boxWidth = clip.width * width * clip.transform.scale;
    const x = clip.transform.x * width + (clip.style.align === "left" ? -boxWidth / 2 : clip.style.align === "right" ? boxWidth / 2 : 0);
    const content = clip.runs ? textRuns(clip).map((run) => `{\\b${run.bold ? 1 : 0}\\i${run.italic ? 1 : 0}}${text(run.text)}`).join("") : text(clip.text);
    const event = (name: string, x: number, y: number, extra = "") =>
      `Dialogue: ${layer},${time(clip.timelineStart)},${time(clip.timelineStart + clip.durationFrames)},${name},,0,0,0,,{\\pos(${x},${y})${extra}}${content}`;
    const foreground = event(`Text${index}`, x, clip.transform.y * height);
    const background = clip.style.background, shadow = clip.style.shadow, scale = clip.transform.scale;
    const events: string[] = [];
    if (background && background.opacity > 0) events.push(event(`TextBackground${index}`, x, clip.transform.y * height));
    if (!shadow || shadow.opacity === 0) return [...events, foreground];
    // Same-layer read order keeps this shadow below its own text, but above lower Text tracks.
    events.push(event(`TextShadow${index}`, x + shadow.offsetX * scale, clip.transform.y * height + shadow.offsetY * scale,
      `\\blur${shadow.blur * scale / 2}`));
    return [...events, foreground];
  });
  return [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${width}`, `PlayResY: ${height}`,
    "WrapStyle: 0", "ScaledBorderAndShadow: yes", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Default,Arial,${Math.min(width, height) * 0.055},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,1,2,2,${margin},${margin},${bottom},1`,
    ...textStyles,
    "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...textEvents,
    ...cues.map((cue) => `Dialogue: ${Math.max(0, ...textClips.map((item) => item.layer)) + 1},${time(cue.start)},${time(cue.end)},Default,,0,0,0,,${text(cue.text)}`),
    "",
  ].join("\n");
}
