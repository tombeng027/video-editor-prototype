import { useEffect, useState, type ReactNode } from "react";
import { Eye } from "lucide-react";
import type { Side } from "../layout.js";

export function WorkspacePanel({ side, open, overlay, opacity, change, children }: {
  side: Side; open: boolean; overlay: boolean; opacity: number;
  change: (value: number) => void; children: ReactNode;
}) {
  const [peek, setPeek] = useState(false);
  useEffect(() => {
    if (!peek) return;
    if (!open || !overlay) { setPeek(false); return; }
    const restore = () => setPeek(false);
    window.addEventListener("blur", restore);
    document.addEventListener("visibilitychange", restore);
    return () => {
      window.removeEventListener("blur", restore);
      document.removeEventListener("visibilitychange", restore);
    };
  }, [peek, open, overlay]);
  return <div id={`workspace-${side}`} className={`workspace-panel panel-${side}`} hidden={!open}
    style={overlay ? { backgroundColor: `color-mix(in srgb, var(--pane) ${opacity}%, transparent)`, opacity: peek ? 0 : 1 } : undefined}>
    {overlay && open && <div className="drawer-tools">
      <label>Opacity
        <input type="range" aria-label={`${side} background opacity`} min={40} max={100}
          value={opacity} aria-valuetext={`${opacity}%`} onChange={e => change(e.target.valueAsNumber)} />
        <span>{opacity}%</span>
      </label>
      <button type="button" data-hint="Hold to see the unobstructed preview" aria-label={`Hold to peek behind ${side}`}
        onPointerDown={e => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          setPeek(true);
        }}
        onPointerUp={() => setPeek(false)} onPointerCancel={() => setPeek(false)}
        onLostPointerCapture={() => setPeek(false)} onBlur={() => setPeek(false)}
        onKeyDown={e => {
          if (e.key === " " || e.key === "Enter") { e.preventDefault(); setPeek(true); }
        }}
        onKeyUp={e => { if (e.key === " " || e.key === "Enter") setPeek(false); }}>
        <Eye size={15} aria-hidden="true" /> Peek
      </button>
    </div>}
    {children}
  </div>;
}
