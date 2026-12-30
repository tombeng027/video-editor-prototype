import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { textBackgroundCssColor, TextClipSchema, textRuns, withTextRuns, type Project, type TextClip } from "@ve/schema";
import type { PlayheadClock } from "../clock.js";
import { useClockTick } from "../useClock.js";
import { RichTextEditor, type RichTextHandle } from "./RichTextEditor.js";

const isPreviewViewControl = (target: EventTarget | null) =>
  target instanceof Element && Boolean(target.closest("[data-preview-view-control]"));

export type TextCanvasControls = {
  selectedClipId: string | null; disabled?: boolean;
  onSelect: (id: string) => void; onCommit: (clip: TextClip) => void;
  onEditingChange?: (editing: boolean) => void;
};
export function PreviewText({ project, clock, controls }: { project: Project; clock: PlayheadClock; controls?: TextCanvasControls }) {
  const root = useRef<SVGSVGElement>(null);
  const [editing, setEditing] = useState<{ clip: TextClip; value: TextClip } | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const editingRef = useRef(editing);
  editingRef.current = editing;
  const editor = useRef<RichTextHandle>(null);
  const inlineBox = useRef<HTMLDivElement>(null);
  const onEditingChange = controls?.onEditingChange;
  const isEditing = Boolean(editing), editingId = editing?.clip.id;
  useEffect(() => {
    onEditingChange?.(isEditing);
    return () => onEditingChange?.(false);
  }, [isEditing, onEditingChange]);
  const sync = useCallback(() => {
    root.current?.querySelectorAll<SVGGElement>("[data-text-start]").forEach((item) => {
      item.style.display = clock.frame >= Number(item.dataset.textStart) && clock.frame < Number(item.dataset.textEnd) ? "" : "none";
    });
    const active = editingRef.current?.clip;
    if (active && (clock.frame < active.timelineStart || clock.frame >= active.timelineStart + active.durationFrames)) {
      editingRef.current = null;
      setEditing(null);
    }
  }, [clock, project]);
  useClockTick(clock, sync);
  const gesture = useRef<{ clip: TextClip; x: number; y: number; resize: boolean } | null>(null);
  const [draft, setDraft] = useState<TextClip | null>(null);
  useEffect(() => {
    gesture.current = null; setDraft(null);
    editingRef.current = null; setEditing(null); setEditError(null);
  }, [project, controls?.disabled]);
  useEffect(() => {
    if (editingRef.current && editingRef.current.clip.id !== controls?.selectedClipId) {
      editingRef.current = null; setEditing(null); setEditError(null);
    }
  }, [controls?.selectedClipId]);
  const finishEditing = useCallback(() => {
    const active = editingRef.current;
    if (!active) return true;
    const parsed = TextClipSchema.safeParse(editor.current?.snapshot() ?? active.value);
    if (!parsed.success) {
      setEditError("Enter nonblank text (up to 2,000 characters) without unsupported control characters, or press Escape to cancel.");
      editor.current?.focus();
      return false;
    }
    editingRef.current = null; setEditing(null); setEditError(null);
    const original = withTextRuns(active.clip, textRuns(active.clip));
    if (parsed.data.text !== original.text || JSON.stringify(parsed.data.runs) !== JSON.stringify(original.runs)) controls?.onCommit(parsed.data);
    return true;
  }, [controls]);
  useEffect(() => {
    if (!editingId) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !inlineBox.current?.contains(event.target) && !isPreviewViewControl(event.target)) {
        if (!finishEditing()) { event.preventDefault(); event.stopPropagation(); }
      }
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [editingId, finishEditing]);
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape" && gesture.current) { event.preventDefault(); event.stopPropagation(); gesture.current = null; setDraft(null); }
    };
    window.addEventListener("keydown", cancel, true);
    return () => window.removeEventListener("keydown", cancel, true);
  }, []);
  const { width, height } = project.settings;
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    const measure = () => {
      const displayedWidth = element.getBoundingClientRect().width;
      if (displayedWidth > 0) element.style.setProperty("--text-ui-scale", String(width / displayedWidth));
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(element);
    window.addEventListener("resize", measure);
    return () => { observer?.disconnect(); window.removeEventListener("resize", measure); };
  }, [width]);
  return <svg ref={root} className="preview-text" viewBox={`0 0 ${width} ${height}`} aria-label="Preview text layers"
    onLostPointerCapture={() => { gesture.current = null; setDraft(null); }}
    onPointerMove={(event) => {
      const current = gesture.current, rect = root.current?.getBoundingClientRect();
      if (!current || !rect?.width || !rect.height) return;
      const { clip } = current, dx = (event.clientX - current.x) / rect.width, dy = (event.clientY - current.y) / rect.height;
      const scale = Math.min(10, Math.max(0.01, clip.transform.scale + dx * 2 / clip.width));
      setDraft({ ...clip, transform: current.resize ? { ...clip.transform, scale } : {
        ...clip.transform, x: Math.min(10, Math.max(-10, clip.transform.x + dx)), y: Math.min(10, Math.max(-10, clip.transform.y + dy)),
      } });
    }}
    onPointerUp={() => {
      if (gesture.current && draft && JSON.stringify(gesture.current.clip.transform) !== JSON.stringify(draft.transform)) controls?.onCommit(draft);
      gesture.current = null; setDraft(null);
    }}
    onPointerCancel={() => { gesture.current = null; setDraft(null); }}>
    {[...project.textTracks].filter((track) => track.visible).sort((a, b) => a.order - b.order).flatMap((track) => track.clips.map((saved) => {
      const clip = draft?.id === saved.id ? draft : saved;
      const selected = controls?.selectedClipId === clip.id;
      const readOnly = !controls || controls.disabled || track.locked;
      const active = editing?.clip.id === clip.id ? editing : null;
      const { background, outline, shadow } = clip.style;
      const effectStyle: CSSProperties = {
        WebkitTextStroke: outline ? `${outline.width * 2}px ${outline.color}` : undefined,
        paintOrder: "stroke fill",
        textShadow: shadow ? `${shadow.offsetX}px ${shadow.offsetY}px ${shadow.blur}px ${shadow.color}${Math.round(shadow.opacity * 255).toString(16).padStart(2, "0")}` : undefined,
      };
      const backgroundStyle: CSSProperties = background ? {
        display: "inline", backgroundColor: textBackgroundCssColor(background), padding: `${background.padding}px`,
        boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone",
      } : {};
      const boxStyle: CSSProperties & { "--text-clip-scale": number } = {
        "--text-clip-scale": clip.transform.scale,
        left: `${clip.transform.x * 100}%`, top: `${clip.transform.y * 100}%`, width: clip.width * width,
        transform: `translate(-50%, -50%) scale(${clip.transform.scale})`,
        fontFamily: clip.style.fontFamily, fontSize: clip.style.fontSize, fontWeight: clip.style.bold ? "bold" : "normal",
        fontStyle: clip.style.italic ? "italic" : "normal", color: clip.style.color, textAlign: clip.style.align,
        pointerEvents: controls ? "auto" : "none",
      };
      return <g key={clip.id} data-text-start={clip.timelineStart} data-text-end={clip.timelineStart + clip.durationFrames}
        style={{ display: clock.frame >= clip.timelineStart && clock.frame < clip.timelineStart + clip.durationFrames ? "" : "none" }}>
        <foreignObject x={0} y={0} width={width} height={height} style={{ overflow: "visible", pointerEvents: "none" }}>
          <div ref={active ? inlineBox : undefined}
          className={`preview-text-box${selected ? " selected-text" : ""}${readOnly ? " text-readonly" : ""}${active ? " text-editing" : ""}`} style={boxStyle}
          onDoubleClick={(event) => {
            if (readOnly || active || (event.target as HTMLElement).dataset.textResize === "true") return;
            event.preventDefault(); event.stopPropagation(); clock.pause(); controls?.onSelect(clip.id);
            gesture.current = null; setDraft(null); setEditError(null);
            const next = { clip, value: clip };
            editingRef.current = next; setEditing(next);
          }}
          onPointerDown={(event) => {
            if (active) { event.stopPropagation(); return; }
            if (event.button !== 0 || !controls) return;
            event.preventDefault(); event.stopPropagation(); clock.pause(); controls.onSelect(clip.id);
            if (controls.disabled || track.locked) return;
            gesture.current = { clip, x: event.clientX, y: event.clientY, resize: (event.target as HTMLElement).dataset.textResize === "true" };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}>
            {!active && <span className="preview-text-content" style={{ ...effectStyle, ...backgroundStyle, opacity: clip.transform.opacity }}>
              {textRuns(clip).map((run, index) => <span key={index} style={{ fontWeight: run.bold ? "bold" : "normal", fontStyle: run.italic ? "italic" : "normal" }}>{run.text}</span>)}
            </span>}
            {active && background && <span className="text-canvas-background-preview" aria-hidden="true">
              <span style={{ display: "inline", backgroundColor: textBackgroundCssColor(background), padding: `${background.padding}px`,
                boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }}>
                {textRuns(active.value).map((run, index) => <span key={index} style={{ fontWeight: run.bold ? "bold" : "normal", fontStyle: run.italic ? "italic" : "normal" }}>{run.text}</span>)}
              </span>
            </span>}
            {active && <div className="text-canvas-input" style={effectStyle} onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget) && !isPreviewViewControl(event.relatedTarget)) finishEditing();
            }}>
              <RichTextEditor ref={editor} clip={active.value} label="Edit text on canvas" autoFocus
                invalid={Boolean(editError)} describedBy={editError ? "text-canvas-error" : undefined}
                onChange={(value) => {
                  const next = { ...active, value };
                  editingRef.current = next; setEditing(next); setEditError(null);
                }} onFinish={finishEditing} onCancel={() => {
                  editingRef.current = null; setEditing(null); setEditError(null);
                }} />
            </div>}
            {active && editError && <span id="text-canvas-error" role="alert" className="text-canvas-error">{editError}</span>}
            {selected && !readOnly && !active && <span data-text-resize="true" className="text-resize-handle" data-hint="Drag horizontally to resize text" />}
          </div>
        </foreignObject>
      </g>;
    }))}
  </svg>;
}
