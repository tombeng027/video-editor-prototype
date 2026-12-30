import { useRef } from "react";

export type BarHandle = { label: string; hint?: string; value: number; onChange: (value: number) => void; min?: number; max?: number; valueText?: string };
type Side = "start" | "end";
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function pickBarHandle(position: number, startPosition: number | undefined, endPosition: number | undefined,
  overlap: number): Side | "undecided" | null {
  if (startPosition === undefined) return endPosition === undefined ? null : "end";
  if (endPosition === undefined) return "start";
  const toStart = Math.abs(position - startPosition), toEnd = Math.abs(position - endPosition);
  if (Math.abs(startPosition - endPosition) <= overlap && Math.min(toStart, toEnd) <= overlap) return "undecided";
  return toStart <= toEnd ? "start" : "end";
}

const THUMB_PX = 16;

/** One track with two handles; reverseEnd measures the end handle from the right edge. */
export function RangeBar({ min, max, step = 1, start, end, reverseEnd = false, fills, disabled = false, onSettle }: {
  min: number; max: number; step?: number; start?: BarHandle; end?: BarHandle; reverseEnd?: boolean;
  fills: [number, number][];
  disabled?: boolean;
  onSettle?: () => void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const drag = useRef<{ side: Side | "undecided"; x: number } | null>(null);
  const span = max - min || 1;
  const pct = (value: number) => `${clamp((value - min) / span * 100, 0, 100)}%`;
  const handles = { start, end };
  const positionOf = (side: Side) => {
    const handle = handles[side];
    if (!handle) return undefined;
    return side === "end" && reverseEnd ? max - (handle.value - min) : handle.value;
  };
  const setPosition = (side: Side, position: number) => {
    const handle = handles[side];
    if (!handle) return;
    const snapped = clamp(Math.round((position - min) / step) * step + min, min, max);
    const value = side === "end" && reverseEnd ? max - (snapped - min) : snapped;
    handle.onChange(Number(clamp(value, handle.min ?? min, handle.max ?? max).toFixed(6)));
  };
  const pointerPosition = (clientX: number) => {
    const rect = bar.current!.getBoundingClientRect();
    const usable = rect.width - THUMB_PX;
    return usable > 0 ? min + clamp((clientX - rect.left - THUMB_PX / 2) / usable, 0, 1) * span : undefined;
  };
  const focusHandle = (side: Side) => bar.current?.querySelector<HTMLElement>(`[data-side="${side}"]`)?.focus();

  return <div ref={bar} className={`range-bar${disabled ? " disabled" : ""}`}
    onPointerDown={(event) => {
      if (disabled || event.button !== 0) return;
      const position = pointerPosition(event.clientX);
      const rect = bar.current!.getBoundingClientRect();
      if (position === undefined) return;
      const overlap = THUMB_PX / Math.max(1, rect.width - THUMB_PX) * span;
      const side = pickBarHandle(position, positionOf("start"), positionOf("end"), overlap);
      if (!side) return;
      event.preventDefault();
      bar.current!.setPointerCapture?.(event.pointerId);
      drag.current = { side, x: event.clientX };
      if (side !== "undecided") {
        focusHandle(side);
        // Pressing a thumb grabs it; pressing the empty track jumps the nearer handle there.
        if (Math.abs(position - positionOf(side)!) > overlap / 2) setPosition(side, position);
      }
    }}
    onPointerMove={(event) => {
      const current = drag.current;
      if (!current) return;
      if (current.side === "undecided") {
        if (event.clientX === current.x) return;
        current.side = event.clientX < current.x ? "start" : "end";
        focusHandle(current.side);
      }
      const position = pointerPosition(event.clientX);
      if (position !== undefined) setPosition(current.side, position);
    }}
    onPointerUp={(event) => {
      if (!drag.current) return;
      drag.current = null;
      bar.current?.releasePointerCapture?.(event.pointerId);
      onSettle?.();
    }}
    onPointerCancel={() => { if (drag.current) { drag.current = null; onSettle?.(); } }}>
    <div className="range-bar-track" aria-hidden="true">
      {fills.map(([from, to], index) => <span key={index} className="range-bar-fill"
        style={{ left: pct(from), width: `calc(${pct(to)} - ${pct(from)})` }} />)}
    </div>
    {(["start", "end"] as const).map((side) => {
      const handle = handles[side];
      if (!handle) return null;
      const position = positionOf(side)!;
      return <span key={side} role="slider" data-side={side} className={`range-bar-thumb ${side}`}
        data-hint={disabled ? undefined : handle.hint ?? `${handle.label}. Drag or use the arrow keys to adjust.`}
        aria-label={`${handle.label} slider`} aria-valuemin={handle.min ?? min} aria-valuemax={handle.max ?? max} aria-valuenow={handle.value}
        aria-valuetext={handle.valueText}
        aria-disabled={disabled || undefined} tabIndex={disabled ? -1 : 0}
        style={{ left: `calc(${THUMB_PX / 2}px + (100% - ${THUMB_PX}px) * ${clamp((position - min) / span, 0, 1)})` }}
        onKeyDown={(event) => {
          if (disabled) return;
          const delta = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step }[event.key];
          const target = delta !== undefined ? position + delta : event.key === "Home" ? min : event.key === "End" ? max : undefined;
          if (target === undefined) return;
          event.preventDefault();
          setPosition(side, target);
        }}
        onKeyUp={() => onSettle?.()} />;
    })}
  </div>;
}
