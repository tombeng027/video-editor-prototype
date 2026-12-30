import { useEffect, useId } from "react";
import { useTooltipPreference } from "../useTooltipPreference.js";

const HOVER_DELAY_MS = 1000;

function tooltipPosition(anchor: HTMLElement, tooltip: HTMLElement) {
  const target = anchor.getBoundingClientRect();
  const popup = tooltip.getBoundingClientRect();
  const left = Math.max(8, Math.min(target.left, window.innerWidth - popup.width - 8));
  const above = target.top - popup.height - 8;
  const top = above >= 8 ? above : Math.max(8, Math.min(target.bottom + 8, window.innerHeight - popup.height - 8));
  return { left, top, side: above >= 8 ? "above" : "below" } as const;
}

// One listener set per window, including controls in portals. Never wrap
// timeline handles or change the hit targets used for pointer capture.
export function ControlHints() {
  const id = useId();
  const { enabled } = useTooltipPreference();
  useEffect(() => {
    if (!enabled) return;
    const tip = document.createElement("span");
    tip.id = id;
    tip.className = "control-tooltip";
    tip.setAttribute("role", "tooltip");
    let described: HTMLElement | null = null;
    let anchor: HTMLElement | null = null;
    let timer: number | undefined;
    let pressed = false;
    const observer = new MutationObserver(() => {
      if (anchor && (!anchor.isConnected || anchor.dataset.hint !== tip.textContent)) close();
    });
    const close = () => {
      observer.disconnect();
      window.clearTimeout(timer);
      if (described) {
        const rest = described.getAttribute("aria-describedby")?.split(/\s+/).filter(key => key !== id).join(" ");
        if (rest) described.setAttribute("aria-describedby", rest);
        else described.removeAttribute("aria-describedby");
      }
      described = null;
      tip.remove();
      anchor = null;
    };
    const control = (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLElement>("[data-hint]") : null;
    const show = (target: HTMLElement) => {
      if (pressed || !target.isConnected || !target.dataset.hint) { close(); return; }
      const button = target.matches(".tooltip-anchor");
      tip.style.pointerEvents = button ? "auto" : "none";
      described = button ? target.querySelector<HTMLButtonElement>("button:enabled") ?? target : target;
      tip.textContent = target.dataset.hint;
      (target.closest("dialog") ?? document.body).append(tip);
      observer.observe(target, { attributes: true, attributeFilter: ["data-hint"] });
      for (let parent = target.parentElement; parent; parent = parent.parentElement) {
        observer.observe(parent, { childList: true });
      }
      const { left, top, side } = tooltipPosition(target, tip);
      tip.dataset.side = side;
      tip.style.left = left + "px";
      tip.style.top = top + "px";
      described.setAttribute("aria-describedby", [described.getAttribute("aria-describedby"), id].filter(Boolean).join(" "));
    };
    const enter = (event: MouseEvent | FocusEvent) => {
      const target = control(event.target);
      if (event.type === "focusin" && target?.hasAttribute("data-modal-initial-focus")) return;
      if (!target || pressed || (event instanceof MouseEvent && event.buttons)) return;
      if (anchor === target && (tip.isConnected || event.type === "mouseover")) return;
      close();
      anchor = target;
      if (event.type === "focusin") show(target);
      else timer = window.setTimeout(() => show(target), HOVER_DELAY_MS);
    };
    const leave = (event: MouseEvent | FocusEvent) => {
      if (event.relatedTarget === tip) return;
      if (anchor && control(event.target) === anchor && control(event.relatedTarget) !== anchor) close();
    };
    const down = () => { pressed = true; close(); };
    const up = () => { pressed = false; };
    const blur = () => { up(); close(); };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !anchor) return;
      if (tip.isConnected) { event.preventDefault(); event.stopPropagation(); }
      close();
    };
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    document.addEventListener("mouseover", enter, options);
    document.addEventListener("mouseout", leave, options);
    document.addEventListener("focusin", enter, options);
    document.addEventListener("focusout", leave, options);
    document.addEventListener("pointerdown", down, options);
    document.addEventListener("pointerup", up, options);
    document.addEventListener("pointercancel", up, options);
    document.addEventListener("keydown", key, options);
    window.addEventListener("blur", blur, options);
    window.addEventListener("resize", close, options);
    window.addEventListener("scroll", close, options);
    tip.addEventListener("mouseout", event => {
      if (control(event.relatedTarget) !== anchor) close();
    }, options);
    return () => { controller.abort(); close(); };
  }, [enabled, id]);
  return null;
}
