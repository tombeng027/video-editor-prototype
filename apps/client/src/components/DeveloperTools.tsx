import { MotionSampleDialog, type MotionSampleKind } from "./MotionSampleDialog.js";
import { useRef, useState, type KeyboardEvent } from "react";
import type { PlayheadClock } from "../clock.js";
import type { EngineConfig } from "../engine.js";
import { clipDuration, findClip } from "@ve/timeline-core";
import type { Project } from "@ve/schema";
import { PreviewExperiments, type PreviewExperimentSettings } from "./Preview.js";
import type { RegionalPreview } from "./RegionalClipPreview.js";
import { RegionalPreviewControls } from "./RegionalPreviewControls.js";
import { UnknownErrorInbox } from "./UnknownErrorInbox.js";
import { RecorderPanel, type RecorderControls } from "./RecorderPanel.js";

type Tab = "recorder" | "experiments" | "console" | "followups";

export function DeveloperTools({ recording, onOpenExperiment, open, onClose, config, clock, folder, experiments, onTarget, project, selectedClipId, regionalPreview, onRegionalPreview, onClearRegionalPreview,
  onEndFrameChange, onConservativeEndFrameChange, onSegmentsChange, onTimingsChange, onWarmPlaybackChange }: {
  recording: RecorderControls | null;
  onOpenExperiment: () => void;
  open: boolean;
  onClose: () => void;
  config: EngineConfig;
  clock: PlayheadClock;
  folder: string;
  experiments: PreviewExperimentSettings;
  project: Project;
  selectedClipId: string | null;
  regionalPreview: RegionalPreview | null;
  onRegionalPreview: (clipId: string, design: RegionalPreview["design"]) => void;
  onClearRegionalPreview: () => void;
  onTarget: (target: HTMLDivElement | null) => void;
  onEndFrameChange: (enabled: boolean) => void;
  onConservativeEndFrameChange: (enabled: boolean) => void;
  onSegmentsChange: (enabled: boolean) => void;
  onTimingsChange: (enabled: boolean) => void;
  onWarmPlaybackChange: (enabled: boolean) => void;
}) {
  const tabs: { id: Tab; label: string }[] = import.meta.env.DEV
    ? [{ id: "experiments", label: "Experiments" }, { id: "console", label: "Console" }, { id: "recorder", label: "Recorder" }, { id: "followups", label: "Follow-ups" }]
    : [{ id: "followups", label: "Follow-ups" }];
  const found = open && selectedClipId ? findClip(project, selectedClipId) : undefined;
  const visual = found && found.track.kind !== "audio" &&
    project.assets.some(asset => asset.id === found.clip.assetId && asset.kind !== "audio") ? found.clip : undefined;
  const [sample, setSample] = useState<MotionSampleKind | null>(null);
  const [tab, setTab] = useState<Tab>(() => import.meta.env.DEV ? "experiments" : "followups");
  const buttons = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  const navigate = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((item) => item.id === tab);
    const next = event.key === "ArrowRight" ? (index + 1) % tabs.length
      : event.key === "ArrowLeft" ? (index + tabs.length - 1) % tabs.length
      : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    const id = tabs[next]!.id;
    setTab(id);
    buttons.current[id]?.focus();
  };
  return <section id="developer-tools" className="developer-tools" aria-label="Developer tools" hidden={!open}>
    <header className="developer-tools-bar">
      <strong>Developer tools</strong>
      <div role="tablist" aria-label="Developer tools" onKeyDown={navigate}>
        {tabs.map(({ id, label }) => <button key={id} role="tab" id={`developer-tab-${id}`}
          aria-selected={tab === id} aria-controls={`developer-panel-${id}`} tabIndex={tab === id ? 0 : -1}
          ref={(element) => { buttons.current[id] = element; }} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      <span className="spacer" />
      <button onClick={onClose} aria-label="Close developer tools">Close</button>
    </header>
    {import.meta.env.DEV && <>
      <div role="tabpanel" id="developer-panel-experiments" aria-labelledby="developer-tab-experiments" hidden={tab !== "experiments"}>
        <PreviewExperiments clock={clock} folder={folder} experiments={experiments} regionalActive={Boolean(regionalPreview)}
          onEndFrameChange={onEndFrameChange} onConservativeEndFrameChange={onConservativeEndFrameChange}
          onSegmentsChange={onSegmentsChange} onTimingsChange={onTimingsChange} onWarmPlaybackChange={onWarmPlaybackChange} />
        <button onClick={onOpenExperiment}>Open Shake and Tint sample</button>
        <button onClick={() => setSample("Pop")}>Open Pop sample</button>
        <button onClick={() => setSample("Bounce")}>Open Bounce sample</button>
        {open && sample && <MotionSampleDialog kind={sample} onClose={() => setSample(null)}
          target={visual ? { frames: clipDuration(visual), fps: project.settings.fps } : undefined}
          onTrial={trial => {
            if (!visual) return;
            clock.pause();
            clock.seek(visual.timelineStart);
            onRegionalPreview(visual.id, trial);
            setSample(null);
            onClose();
          }} />}
        <RegionalPreviewControls config={config} project={project} clock={clock} selectedClipId={selectedClipId}
          preview={regionalPreview} onPreview={onRegionalPreview} onClear={onClearRegionalPreview} />
      </div>
      {recording && <div role="tabpanel" id="developer-panel-recorder" aria-labelledby="developer-tab-recorder" hidden={tab !== "recorder"}>
        {open && tab === "recorder" && <RecorderPanel {...recording} />}
      </div>}
      <div role="tabpanel" id="developer-panel-console" aria-labelledby="developer-tab-console" hidden={tab !== "console"}>
        <p>Local preview diagnostics. Enable Preview timing trace in Experiments for timing events.</p>
        <div className="developer-console" ref={onTarget} />
      </div>
    </>}
    <div role="tabpanel" id="developer-panel-followups" aria-labelledby="developer-tab-followups" hidden={tab !== "followups"}>
      <UnknownErrorInbox config={config} />
    </div>
  </section>;
}
