import { useEffect, useRef, useState } from "react";
import { DEFAULT_TEXT_BACKGROUND, DEFAULT_TEXT_OUTLINE, DEFAULT_TEXT_SHADOW, TEXT_FONTS, TextClipSchema, type Project, type TextClip, type TextTrack } from "@ve/schema";
import { RichTextEditor, type RichTextHandle } from "./RichTextEditor.js";

type Props = {
  project: Project; track: TextTrack; clip: TextClip; disabled?: boolean;
  onDraft: (clip: TextClip | null) => void;
  onApply: (trackId: string, clip: TextClip) => Promise<boolean>;
};
export function TextProperties({ project, track, clip, disabled, onDraft, onApply }: Props) {
  const [draft, setDraft] = useState(clip);
  const [trackId, setTrackId] = useState(track.id);
  const [error, setError] = useState<string | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const editor = useRef<RichTextHandle>(null);
  useEffect(() => () => onDraft(null), [onDraft]);
  const change = (next: TextClip) => { setDraft(next); onDraft(TextClipSchema.safeParse(next).success ? next : null); setError(null); };
  const locked = disabled || track.locked;
  const { background, outline, shadow } = draft.style;
  return <section className="pane clip-properties text-properties" aria-label="Text properties">
    <h2>Text properties</h2>
    <p>Changes preview here; Apply saves one undoable edit. Text always exports as picture content.</p>
    {track.locked && <p>Unlock this text track before editing.</p>}
    <form onSubmit={(event) => {
      event.preventDefault();
      const parsed = TextClipSchema.safeParse(editor.current?.snapshot() ?? draft);
      if (!parsed.success) { setError("Enter nonblank text (up to 2,000 characters), valid typography/background/effect values, position and whole-frame timing."); return; }
      void onApply(trackId, parsed.data).then((ok) => { if (ok) { onDraft(null); setError(null); } });
    }}>
      <fieldset disabled={locked}>
        <legend>Content and typography</legend>
        <div className="text-content-field">Text
          <RichTextEditor key={editorKey} ref={editor} clip={draft} label="Text content" disabled={locked} onChange={change} />
        </div>
        <label>Font<select value={draft.style.fontFamily} onChange={(event) => {
          const fontFamily = TEXT_FONTS.find((font) => font === event.target.value);
          if (fontFamily) change({ ...draft, style: { ...draft.style, fontFamily } });
        }}>{TEXT_FONTS.map((font) => <option key={font}>{font}</option>)}</select></label>
        <div className="text-font-fields">
          <label>Font size<input type="number" min={8} max={400} step="any" value={Number.isFinite(draft.style.fontSize) ? draft.style.fontSize : ""}
            onChange={(event) => change({ ...draft, style: { ...draft.style, fontSize: event.target.valueAsNumber } })} /></label>
          <label>Text color<input type="color" value={draft.style.color}
            onChange={(event) => change({ ...draft, style: { ...draft.style, color: event.target.value } })} /></label>
        </div>
        <label>Text alignment<select value={draft.style.align} onChange={(event) => {
          const align = event.target.value;
          if (align === "left" || align === "center" || align === "right") change({ ...draft, style: { ...draft.style, align } });
        }}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
      </fieldset>
      <fieldset disabled={locked}>
        <legend>Background</legend>
        <label className="text-effect-toggle"><input type="checkbox" checked={Boolean(background)} onChange={(event) => {
          const style = { ...draft.style };
          if (event.target.checked) style.background = { ...DEFAULT_TEXT_BACKGROUND };
          else delete style.background;
          change({ ...draft, style });
        }} />Enable text background</label>
        {background && <>
          <label>Background color<input type="color" value={background.color}
            onChange={(event) => change({ ...draft, style: { ...draft.style, background: { ...background, color: event.target.value } } })} /></label>
          <div className="text-effect-fields">
            <label>Background opacity<input type="number" min={0} max={1} step="any"
              value={Number.isFinite(background.opacity) ? background.opacity : ""}
              onChange={(event) => change({ ...draft, style: { ...draft.style, background: { ...background, opacity: event.target.valueAsNumber } } })} /></label>
            <label>Background padding (px)<input type="number" min={0} max={80} step="any"
              value={Number.isFinite(background.padding) ? background.padding : ""}
              onChange={(event) => change({ ...draft, style: { ...draft.style, background: { ...background, padding: event.target.valueAsNumber } } })} /></label>
          </div>
        </>}
      </fieldset>
      <fieldset disabled={locked}>
        <legend>Outline</legend>
        <label className="text-effect-toggle"><input type="checkbox" checked={Boolean(outline)} onChange={(event) => {
          const style = { ...draft.style };
          if (event.target.checked) style.outline = { ...DEFAULT_TEXT_OUTLINE };
          else delete style.outline;
          change({ ...draft, style });
        }} />Enable text outline</label>
        {outline && <div className="text-effect-fields">
          <label>Outline color<input type="color" value={outline.color}
            onChange={(event) => change({ ...draft, style: { ...draft.style, outline: { ...outline, color: event.target.value } } })} /></label>
          <label>Outline width (px)<input type="number" min={0} max={40} step="any" value={Number.isFinite(outline.width) ? outline.width : ""}
            onChange={(event) => change({ ...draft, style: { ...draft.style, outline: { ...outline, width: event.target.valueAsNumber } } })} /></label>
        </div>}
      </fieldset>
      <fieldset disabled={locked}>
        <legend>Shadow</legend>
        <label className="text-effect-toggle"><input type="checkbox" checked={Boolean(shadow)} onChange={(event) => {
          const style = { ...draft.style };
          if (event.target.checked) style.shadow = { ...DEFAULT_TEXT_SHADOW };
          else delete style.shadow;
          change({ ...draft, style });
        }} />Enable text shadow</label>
        {shadow && <>
          <label>Shadow color<input type="color" value={shadow.color}
            onChange={(event) => change({ ...draft, style: { ...draft.style, shadow: { ...shadow, color: event.target.value } } })} /></label>
          <div className="text-effect-fields">
            {(["opacity", "blur", "offsetX", "offsetY"] as const).map((field) => <label key={field}>
              {field === "opacity" ? "Shadow opacity" : field === "blur" ? "Shadow blur (px)" : field === "offsetX" ? "Shadow horizontal offset (px)" : "Shadow vertical offset (px)"}
              <input type="number" min={field === "offsetX" || field === "offsetY" ? -200 : 0}
                max={field === "opacity" ? 1 : field === "blur" ? 80 : 200} step="any" value={Number.isFinite(shadow[field]) ? shadow[field] : ""}
                onChange={(event) => change({ ...draft, style: { ...draft.style, shadow: { ...shadow, [field]: event.target.valueAsNumber } } })} />
            </label>)}
          </div>
        </>}
      </fieldset>
      <fieldset disabled={locked}>
        <legend>Timing and placement</legend>
        <label>Text track<select value={trackId} onChange={(event) => setTrackId(event.target.value)}>
          {[...project.textTracks].sort((a, b) => b.order - a.order).map((item) =>
            <option key={item.id} value={item.id} disabled={item.locked && item.id !== track.id}>{item.name}{item.locked ? " (locked)" : ""}</option>)}
        </select></label>
        <label>Start frame<input type="number" min={0} step={1} value={Number.isFinite(draft.timelineStart) ? draft.timelineStart : ""}
          onChange={(event) => change({ ...draft, timelineStart: event.target.valueAsNumber })} /></label>
        <label>Duration frames<input type="number" min={1} step={1} value={Number.isFinite(draft.durationFrames) ? draft.durationFrames : ""}
          onChange={(event) => change({ ...draft, durationFrames: event.target.valueAsNumber })} /></label>
        {(["x", "y", "scale", "opacity"] as const).map((field) => <label key={field}>{field === "x" ? "Horizontal position" : field === "y" ? "Vertical position" : field === "scale" ? "Text scale" : "Text opacity"}
          <input type="number" step="any" min={field === "opacity" ? 0 : field === "scale" ? 0.01 : -10}
            max={field === "opacity" ? 1 : 10} value={Number.isFinite(draft.transform[field]) ? draft.transform[field] : ""}
            onChange={(event) => change({ ...draft, transform: { ...draft.transform, [field]: event.target.valueAsNumber } })} />
        </label>)}
        <label>Text box width (%)<input type="number" min={5} max={200} step="any" value={Number.isFinite(draft.width) ? draft.width * 100 : ""}
          onChange={(event) => change({ ...draft, width: event.target.valueAsNumber / 100 })} /></label>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="row">
        <button type="submit" disabled={locked}>Apply text</button>
        <button type="button" onClick={() => { setDraft(clip); setTrackId(track.id); setError(null); onDraft(null); setEditorKey((value) => value + 1); }}>Cancel text changes</button>
      </div>
    </form>
  </section>;
}
