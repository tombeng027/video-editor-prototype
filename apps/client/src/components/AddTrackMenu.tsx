import { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Ellipsis } from "lucide-react";

type Props = { disabled?: boolean; manage?: string; actions: { label: string; disabled?: boolean; title?: string; run: () => void }[] };

export function TrackMenu({ disabled, manage, actions }: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [initial, setInitial] = useState<"first" | "last" | null>(null);
  const close = () => {
    setInitial(null);
    trigger.current?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    const anchor = trigger.current, popup = menu.current;
    if (!anchor || !popup || !initial) return;
    if (disabled) { setInitial(null); return; }
    const place = () => {
      const box = anchor.getBoundingClientRect();
      popup.style.left = Math.max(0, Math.min(box.left, innerWidth - popup.offsetWidth)) + "px";
      popup.style.top = (box.bottom + popup.offsetHeight + 4 <= innerHeight
        ? box.bottom + 4 : Math.max(0, box.top - popup.offsetHeight - 4)) + "px";
    };
    place();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    observer?.observe(anchor.closest(".timeline") ?? anchor);
    const items = popup.querySelectorAll<HTMLButtonElement>("button:enabled");
    (items[initial === "last" ? items.length - 1 : 0] ?? popup).focus();
    const outside = (event: PointerEvent) => {
      if (!popup.contains(event.target as Node) && !anchor.contains(event.target as Node)) setInitial(null);
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      observer?.disconnect();
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [initial, disabled]);

  return <>
    <button type="button" ref={trigger} disabled={disabled} aria-haspopup="menu"
      aria-label={manage} title={manage} className={manage ? "track-icon" : undefined}
      aria-expanded={!!initial} aria-controls={initial ? id : undefined}
      onMouseDown={event => { if (initial) event.preventDefault(); }}
      onKeyDown={event => {
        if (["ArrowUp", "ArrowDown", "Enter", " "].includes(event.key)) {
          event.preventDefault();
          event.stopPropagation();
          setInitial(event.key === "ArrowUp" ? "last" : "first");
        }
      }}
      onClick={() => setInitial(initial ? null : "first")}>
      {manage ? <Ellipsis size={16} aria-hidden="true" /> : <><span>Add track</span> <ChevronDown size={12} aria-hidden="true" /></>}
    </button>
    {initial && createPortal(<div id={id} ref={menu} role="menu" aria-label={manage ?? "Add track"} className="asset-context-menu" tabIndex={-1}
      onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setInitial(null); }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === "Tab") { close(); return; }
        if (event.key === "Escape") { event.preventDefault(); close(); return; }
        const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"));
        const i = items.indexOf(event.target as HTMLButtonElement);
        const index = ({ ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 } as Record<string, number>)[event.key];
        if (index !== undefined) {
          event.preventDefault();
          items[(index + items.length) % items.length]?.focus();
        }
      }}>
      {actions.map(action => <button type="button" key={action.label} role="menuitem" tabIndex={-1}
        disabled={disabled || action.disabled} title={action.title} onClick={() => { close(); action.run(); }}>{action.label}</button>)}
    </div>, document.body)}
  </>;
}
