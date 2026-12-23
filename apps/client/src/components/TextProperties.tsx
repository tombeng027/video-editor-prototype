import { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { DEFAULT_TEXT_BACKGROUND, DEFAULT_TEXT_OUTLINE, DEFAULT_TEXT_SHADOW, TEXT_FONTS, TextClipSchema, type Project, type TextClip, type TextTrack } from "@ve/schema";
import type { PropertyEditHandle } from "./ClipProperties.js";
import { RichTextEditor, type RichTextHandle } from "./RichTextEditor.js";

// Validate once per change. Schema order keeps equality stable across saves.
function textEdit(clip: TextClip, trackId: string) {
  const parsed = TextClipSchema.safeParse(clip);
  return { clip, trackId, parsed, key: parsed.success ? JSON.stringify(parsed.data) : null };
}
type Edit = ReturnType<typeof textEdit>;
const sameEdit = (a: Edit, b: Edit) => a.trackId === b.trackId && a.key !== null && a.key === b.key;

type Props = {
  ref?: React.Ref<PropertyEditHandle>;
  onStatus?: (status: "editing" | "invalid" | null) => void;
  project: Project; track: TextTrack; clip: TextClip; disabled?: boolean;
  onDraft: (clip: TextClip | null) => void;
  onApply: (trackId: string, clip: TextClip) => Promise<boolean>;
};
export function TextProperties({ ref, onStatus, project, track, clip, disabled, onDraft, onApply }: Props) {
  const [draft, setDraft] = useState(clip);
  const [trackId, setTrackId] = useState(track.id);
  const [error, setError] = useState<string | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const editor = useRef<RichTextHandle>(null);
  const form = useRef<HTMLFormElement>(null);
  const confirmed = useMemo(() => textEdit(clip, track.id), [clip, track.id]);
  const saved = useRef(confirmed);
  const latest = useRef(saved.current);
  const pending = useRef<Promise<boolean> | null>(null);
  const submitted = useRef<Edit | null>(null);
  const failed = useRef(false);
  const locked = disabled || track.locked;
  const dirty = () => Boolean(pending.current) || !sameEdit(latest.current, saved.current);

  useEffect(() => () => { onDraft(null); onStatus?.(null); }, [onDraft, onStatus]);
  const reset = (value: Edit) => {
    latest.current = value;
    failed.current = false;
    submitted.current = null;
    setDraft(value.clip); setTrackId(value.trackId); setError(null);
    setEditorKey(key => key + 1);
    onDraft(null); onStatus?.(null);
  };
  useEffect(() => {
    const value = confirmed;
    if (sameEdit(saved.current, value)) return;
    saved.current = value;
    // Keep focus and any subsequent typing when our own command is confirmed.
    if (submitted.current && sameEdit(submitted.current, value) && (pending.current || failed.current)) {
      submitted.current = null;
      if (!pending.current && sameEdit(latest.current, value)) reset(value);
      return;
    }
    reset(value);
  }, [confirmed]);

  const finish = async (retry = false): Promise<boolean> => {
    if (pending.current) {
      const waiting = latest.current;
      if (!await pending.current || waiting !== latest.current) return false;
      return finish();
    }
    if (!dirty()) return true;
    if (locked || (failed.current && !retry)) return false;
    const value = latest.current;
    const { parsed } = value;
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(issue?.path[0] === "text" ? "Enter nonblank text up to 2,000 characters."
        : "Check timing, position and effect values. " + (issue ? issue.path.join(".") + " - " + issue.message : ""));
      onStatus?.("invalid");
      return false;
    }
    submitted.current = value;
    const request = onApply(value.trackId, parsed.data);
    pending.current = request;
    const ok = await request;
    pending.current = null;
    if (!ok && dirty()) {
      failed.current = true;
      setError("Text change not confirmed. Check the save message before retrying or discarding.");
      onStatus?.("invalid");
      return false;
    }
    if (ok) { saved.current = value; submitted.current = null; }
    failed.current = false;
    if (!dirty()) { onDraft(null); onStatus?.(null); setError(null); }
    return !dirty();
  };

  const change = (next: TextClip, immediate = false, destination = trackId) => {
    latest.current = textEdit(next, destination);
    failed.current = false;
    setDraft(next); setTrackId(destination); setError(null);
    const valid = latest.current.parsed.success;
    const changed = dirty();
    onDraft(changed && valid ? next : null);
    onStatus?.(!changed ? null : valid ? "editing" : "invalid");
    if (immediate) void finish();
  };
  const finishContent = () => {
    // Lexical may still have a pending formatting update at the focus boundary.
    const snapshot = editor.current?.snapshot();
    if (snapshot && JSON.stringify(snapshot) !== JSON.stringify(latest.current.clip)) change(snapshot);
    return finish();
  };
  useImperativeHandle(ref, () => ({
    finish: () => form.current?.querySelector(".rich-text-editor")?.contains(document.activeElement)
      ? finishContent() : finish(),
    dirty,
  }));
  // Chromium reports every color preview as input, then one native change.
  useEffect(() => {
    const node = form.current;
    const finalize = (event: Event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === "color") {
        queueMicrotask(() => void finish());
      }
    };
    node?.addEventListener("change", finalize);
    return () => node?.removeEventListener("change", finalize);
  });
  const { background, outline, shadow } = draft.style;
  const content = <div className="text-content-field">Text
    <RichTextEditor key={editorKey} ref={editor} clip={draft} label="Text content" disabled={locked} onChange={change}
      onFinish={() => void finishContent()} onCancel={() => { if (!pending.current) reset(saved.current); }} />
  </div>;
  return <section className="pane clip-properties text-properties" aria-label="Text properties">
    <h2>Text properties</h2>
    <p>Text saves when you leave the text editor or press Ctrl+Enter. Numbers save on Enter or when you leave the field.</p>
    {track.locked && <p>Unlock this text track before editing.</p>}
    {error && <p role="alert">{error}</p>}
    {error && <div className="row">
      {failed.current && <button disabled={locked} onClick={() => void finish(true)}>Retry text change</button>}
      <button disabled={locked} onClick={() => reset(saved.current)}>Discard unsaved text changes</button>
    </div>}
    <form ref={form} noValidate onSubmit={event => { event.preventDefault(); void finish(); }}
      onKeyDown={event => {
        if (event.key === "Enter" && event.target instanceof HTMLInputElement && event.target.type === "number") {
          event.preventDefault(); void finish();
        }
      }}
      onBlur={event => {
        const target = event.target;
        const group = target.closest(".rich-text-editor, .text-timing");
        if (group && event.relatedTarget instanceof Node && group.contains(event.relatedTarget)) return;
        if (group?.matches(".rich-text-editor")) { void finishContent(); return; }
        if (group || target instanceof HTMLInputElement && ["number", "color"].includes(target.type)) void finish();
      }}>
      {content}
      <details open>
        <summary>Typography</summary>
        <fieldset disabled={locked} aria-label="Typography">
          <label>Font<select value={draft.style.fontFamily} onChange={(event) => {
            const fontFamily = TEXT_FONTS.find((font) => font === event.target.value);
            if (fontFamily) change({ ...draft, style: { ...draft.style, fontFamily } }, true);
          }}>{TEXT_FONTS.map((font) => <option key={font}>{font}</option>)}</select></label>
          <div className="text-font-fields">
            <label>Font size<input type="number" min={8} max={400} step="any" value={Number.isFinite(draft.style.fontSize) ? draft.style.fontSize : ""}
              onChange={(event) => change({ ...draft, style: { ...draft.style, fontSize: event.target.valueAsNumber } })} /></label>
            <label>Text color<input type="color" value={draft.style.color}
              onChange={(event) => change({ ...draft, style: { ...draft.style, color: event.target.value } })} /></label>
          </div>
          <label>Text alignment<select value={draft.style.align} onChange={(event) => {
            const align = event.target.value;
            if (align === "left" || align === "center" || align === "right") change({ ...draft, style: { ...draft.style, align } }, true);
          }}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
        </fieldset>
      </details>
      <details>
        <summary>Background</summary>
        <fieldset disabled={locked} aria-label="Background">
          <label className="text-effect-toggle"><input type="checkbox" checked={Boolean(background)} onChange={(event) => {
            const style = { ...draft.style };
            if (event.target.checked) style.background = { ...DEFAULT_TEXT_BACKGROUND };
            else delete style.background;
            change({ ...draft, style }, true);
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
      </details>
      <details>
        <summary>Outline</summary>
        <fieldset disabled={locked} aria-label="Outline">
          <label className="text-effect-toggle"><input type="checkbox" checked={Boolean(outline)} onChange={(event) => {
            const style = { ...draft.style };
            if (event.target.checked) style.outline = { ...DEFAULT_TEXT_OUTLINE };
            else delete style.outline;
            change({ ...draft, style }, true);
          }} />Enable text outline</label>
          {outline && <div className="text-effect-fields">
            <label>Outline color<input type="color" value={outline.color}
              onChange={(event) => change({ ...draft, style: { ...draft.style, outline: { ...outline, color: event.target.value } } })} /></label>
            <label>Outline width (px)<input type="number" min={0} max={40} step="any" value={Number.isFinite(outline.width) ? outline.width : ""}
              onChange={(event) => change({ ...draft, style: { ...draft.style, outline: { ...outline, width: event.target.valueAsNumber } } })} /></label>
          </div>}
        </fieldset>
      </details>
      <details>
        <summary>Shadow</summary>
        <fieldset disabled={locked} aria-label="Shadow">
          <label className="text-effect-toggle"><input type="checkbox" checked={Boolean(shadow)} onChange={(event) => {
            const style = { ...draft.style };
            if (event.target.checked) style.shadow = { ...DEFAULT_TEXT_SHADOW };
            else delete style.shadow;
            change({ ...draft, style }, true);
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
      </details>
      <details>
        <summary>Timing</summary>
        <fieldset disabled={locked} aria-label="Timing">
          <div className="text-timing" style={{ display: "contents" }}>
            <label>Text track<select value={trackId} onChange={(event) => change(draft, true, event.target.value)}>
              {[...project.textTracks].sort((a, b) => b.order - a.order).map((item) =>
                <option key={item.id} value={item.id} disabled={item.locked && item.id !== track.id}>{item.name}{item.locked ? " (locked)" : ""}</option>)}
            </select></label>
            <label>Start frame<input type="number" min={0} step={1} value={Number.isFinite(draft.timelineStart) ? draft.timelineStart : ""}
              onChange={(event) => change({ ...draft, timelineStart: event.target.valueAsNumber })} /></label>
            <label>Duration frames<input type="number" min={1} step={1} value={Number.isFinite(draft.durationFrames) ? draft.durationFrames : ""}
              onChange={(event) => change({ ...draft, durationFrames: event.target.valueAsNumber })} /></label>
          </div>
        </fieldset>
      </details>
      <details>
        <summary>Placement</summary>
        <fieldset disabled={locked} aria-label="Placement">
          {(["x", "y", "scale", "opacity"] as const).map((field) => <label key={field}>{field === "x" ? "Horizontal position" : field === "y" ? "Vertical position" : field === "scale" ? "Text scale" : "Text opacity"}
            <input type="number" step="any" min={field === "opacity" ? 0 : field === "scale" ? 0.01 : -10}
              max={field === "opacity" ? 1 : 10} value={Number.isFinite(draft.transform[field]) ? draft.transform[field] : ""}
              onChange={(event) => change({ ...draft, transform: { ...draft.transform, [field]: event.target.valueAsNumber } })} />
          </label>)}
          <label>Text box width (%)<input type="number" min={5} max={200} step="any" value={Number.isFinite(draft.width) ? draft.width * 100 : ""}
            onChange={(event) => change({ ...draft, width: event.target.valueAsNumber / 100 })} /></label>
        </fieldset>
      </details>
    </form>
  </section>;
}
