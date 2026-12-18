import { useCallback, useLayoutEffect, useRef } from "react";
import type { Project, StoredProject } from "@ve/schema";
import { buildTranscript, planSubtitleStack } from "@ve/timeline-core";
import type { PlayheadClock } from "../clock.js";
import { useClockTick } from "../useClock.js";

export function PreviewCaptions({ project, clock }: { project: Project; clock: PlayheadClock }) {
  const text = useRef<HTMLDivElement>(null);
  const cues = "captionCues" in project ? project.captionCues : undefined;
  const sync = useCallback(() => {
    const element = text.current;
    if (!element) return;
    const cue = cues?.find((item) => clock.frame >= item.start && clock.frame < item.end);
    if (element.textContent !== (cue?.text ?? "")) element.textContent = cue?.text ?? "";
  }, [cues, clock]);
  useClockTick(clock, sync);
  const { width, height } = project.settings;
  if ("dialogueTracks" in project) return <DialoguePreview project={project} clock={clock} />;
  return <svg className="preview-captions" viewBox={`0 0 ${width} ${height}`} aria-label="Preview captions">
    <foreignObject x="0" y="0" width={width} height={height}>
      <div className="preview-caption-layout" style={{ padding: `${height * 0.06}px ${width * 0.06}px`,
        fontSize: Math.min(width, height) * 0.055 }}>
        <div ref={text} className="preview-caption-text" />
      </div>
    </foreignObject>
  </svg>;
}

type Box = ReturnType<typeof planSubtitleStack>["placements"][number];

// Build one snapshot per boundary so scrubbing in either direction needs no layout reads.
function indexStack(plan: ReturnType<typeof planSubtitleStack>) {
  const events = new Map<number, { add: Box[]; remove: Box[]; overflow: number }>();
  function at(frame: number) {
    let event = events.get(frame);
    if (!event) {
      event = { add: [], remove: [], overflow: 0 };
      events.set(frame, event);
    }
    return event;
  }
  for (const box of plan.placements) {
    at(box.cue.start).add.push(box);
    at(box.cue.end).remove.push(box);
  }
  for (const { cue } of plan.overflow) {
    at(cue.start).overflow++;
    at(cue.end).overflow--;
  }
  const active = new Set<Box>();
  let count = 0;
  return [...events.keys()].sort((a, b) => a - b).map(frame => {
    const event = at(frame);
    for (const box of event.remove) active.delete(box);
    for (const box of event.add) active.add(box);
    count += event.overflow;
    return { frame, boxes: [...active], overflow: count };
  });
}

function DialoguePreview({ project, clock }: { project: StoredProject; clock: PlayheadClock }) {
  const layer = useRef<HTMLDivElement>(null);
  const warning = useRef<HTMLSpanElement>(null);
  const { dialogueTracks, settings: { width, height } } = project;
  const x = Math.round(width * 0.06), y = Math.round(height * 0.06);
  const fontSize = Math.min(width, height) * 0.055;
  useLayoutEffect(() => {
    const root = layer.current!, status = warning.current!;
    const cues = buildTranscript({ dialogueTracks, textTracks: [], speakers: [] })
      .filter(cue => cue.end > cue.start);
    const area = { width: width - 2 * x, height: height - 2 * y, gap: Math.ceil(fontSize * 0.2) };
    function line(text: string) {
      const node = document.createElement("div");
      node.className = "preview-caption-text";
      node.style.position = "absolute";
      node.style.width = "100%";
      node.textContent = text;
      return node;
    }
    let frames: ReturnType<typeof indexStack> = [];
    let current = -2, waitingForLayout = false;
    function sync() {
      if (waitingForLayout) return;
      let low = 0, high = frames.length;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (frames[mid]!.frame <= clock.frame) low = mid + 1;
        else high = mid;
      }
      if (current === low - 1) return;
      current = low - 1;
      const state = frames[current];
      root.replaceChildren(...(state?.boxes ?? []).map(box => {
        const node = line(box.cue.text);
        node.style.top = box.top + "px";
        node.style.left = box.left + "px";
        return node;
      }));
      status.textContent = state?.overflow ? `Dialogue too large to fit · ${state.overflow} hidden` : "";
    }
    function measure() {
      // Batch writes before reads. Scroll dimensions are unscaled project pixels.
      const nodes = cues.map(cue => line(cue.text));
      root.replaceChildren(...nodes);
      waitingForLayout = nodes.length > 0 && !root.clientWidth;
      if (waitingForLayout) {
        root.replaceChildren();
        status.textContent = "Dialogue preview unavailable";
        return;
      }
      let index = 0;
      frames = indexStack(planSubtitleStack(cues, area, () => {
        const node = nodes[index++]!;
        return { width: Math.max(area.width, node.scrollWidth), height: Math.max(1, node.scrollHeight) };
      }));
      current = -2;
      sync();
    }
    measure();
    const unsubscribe = clock.onTick(sync);
    document.fonts?.addEventListener("loadingdone", measure);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => {
      if (waitingForLayout && root.clientWidth) measure();
    }) : null;
    observer?.observe(root);
    return () => {
      observer?.disconnect();
      document.fonts?.removeEventListener("loadingdone", measure);
      unsubscribe();
    };
  }, [dialogueTracks, clock, width, height, x, y, fontSize]);
  return <>
    <svg className="preview-captions" viewBox={`0 0 ${width} ${height}`} aria-label="Preview captions">
      <foreignObject x={x} y={y} width={width - 2 * x} height={height - 2 * y}>
        <div className="preview-caption-layout" ref={layer} style={{ position: "relative", fontSize }} />
      </foreignObject>
    </svg>
    <span ref={warning} role="status" className="dialogue-fit-warning" />
  </>;
}
