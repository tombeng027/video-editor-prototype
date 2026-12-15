import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef, type MouseEvent } from "react";
import { createPortal } from "react-dom";

type Props = Omit<ComponentPropsWithoutRef<"button">, "aria-label" | "title"> & {
  label: string;
  description: string;
  disabledReason: string;
};

const OPEN_EVENT = "ve-control-tooltip-open";

export function TooltipButton({ label, description, disabledReason, disabled = false, ...props }: Props) {
  const id = useId();
  const anchor = useRef<HTMLSpanElement>(null);
  const tooltip = useRef<HTMLSpanElement>(null);
  const hovering = useRef(false);
  const focused = useRef(false);
  const pointerFocus = useRef(false);
  const dismissed = useRef(false);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number; side: "above" | "below" } | null>(null);

  const show = () => {
    if (dismissed.current) return;
    window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
    setOpen(true);
  };
  const enter = () => {
    hovering.current = true;
    show();
  };
  const leave = (event: MouseEvent) => {
    const next = event.relatedTarget;
    if (next instanceof Node && (anchor.current?.contains(next) || tooltip.current?.contains(next))) return;
    hovering.current = false;
    pointerFocus.current = false;
    if (!focused.current) {
      dismissed.current = false;
      setOpen(false);
      setPosition(null);
    }
  };

  useEffect(() => {
    const closeOther = (event: Event) => {
      if (!(event instanceof CustomEvent) || event.detail === id) return;
      dismissed.current = hovering.current || focused.current;
      setOpen(false);
      setPosition(null);
    };
    window.addEventListener(OPEN_EVENT, closeOther);
    return () => window.removeEventListener(OPEN_EVENT, closeOther);
  }, [id]);

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      if (!anchor.current || !tooltip.current) return;
      const target = anchor.current.getBoundingClientRect();
      const popup = tooltip.current.getBoundingClientRect();
      const left = Math.max(8, Math.min(target.left, window.innerWidth - popup.width - 8));
      const above = target.top - popup.height - 8;
      const top = above >= 8 ? above : Math.max(8, Math.min(target.bottom + 8, window.innerHeight - popup.height - 8));
      setPosition({ left, top, side: above >= 8 ? "above" : "below" });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, description, disabledReason, disabled]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      dismissed.current = true;
      setOpen(false);
      setPosition(null);
    };
    document.addEventListener("keydown", dismiss, true);
    return () => document.removeEventListener("keydown", dismiss, true);
  }, [open]);
  return <>
    <span ref={anchor} className="tooltip-anchor" role={disabled ? "group" : undefined}
      tabIndex={disabled ? 0 : undefined} aria-label={disabled ? `${label} unavailable` : undefined}
      aria-describedby={disabled ? id : undefined} onMouseEnter={enter} onMouseLeave={leave}
      onPointerDown={() => { pointerFocus.current = true; focused.current = false; }}
      onPointerUp={() => { pointerFocus.current = false; }}
      onPointerCancel={() => { pointerFocus.current = false; }}
      onFocus={() => { if (!pointerFocus.current) { focused.current = true; show(); } }}
      onBlur={() => {
        focused.current = false;
        pointerFocus.current = false;
        if (!hovering.current) { dismissed.current = false; setOpen(false); setPosition(null); }
      }}>
      <button {...props} type="button" disabled={disabled} aria-label={label} aria-describedby={disabled ? undefined : id} />
    </span>
    {createPortal(<span id={id} role="tooltip" ref={tooltip} hidden={!open} className="control-tooltip"
      data-side={position?.side}
      style={position ? { left: position.left, top: position.top } : { visibility: "hidden" }}
      onMouseEnter={enter} onMouseLeave={leave}>{disabled ? disabledReason : description}</span>, document.body)}
  </>;
}
