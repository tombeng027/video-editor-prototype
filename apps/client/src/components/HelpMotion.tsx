import { useEffect, useRef, useState } from "react";
import { Play, Square } from "lucide-react";
import { animatedTransform, CLIP_ANIMATION_OPTIONS, ClipAnimationsSchema } from "@ve/schema";
import { configuredSettings, readMotion } from "./MotionControls.js";

type Preset = (typeof CLIP_ANIMATION_OPTIONS)[number];

// Sample one complete phase at a slower teaching pace. Each tile is a 2:1 stage.
export function demoFrames(preset: Preset) {
  const frames = 60;
  const settings = preset.id === "entrance.bounce"
    ? { id: preset.id, version: 1, heightPercent: 35, bounciness: 65 }
    : configuredSettings(preset.id, { ...readMotion(undefined), direction: preset.phase === "entrance" ? "left" : "right" });
  const motion = ClipAnimationsSchema.parse({ [preset.phase]: { ...settings, durationFrames: frames } });
  return Array.from({ length: frames }, (_, frame) => {
    const pose = animatedTransform(motion, frames, frame, undefined, undefined, { width: 0.3, height: 0.6 });
    return {
      transform: `translate(${(pose.x - 0.5) / 0.3 * 100}%, ${(pose.y - 0.5) / 0.6 * 100}%) scale(${pose.scale})`,
      opacity: pose.opacity,
    };
  });
}

export function HelpMotion() {
  const active = useRef<Animation | null>(null);
  const [playing, setPlaying] = useState("");
  useEffect(() => () => { active.current?.cancel(); }, []);

  const toggle = (preset: Preset, target: HTMLElement) => {
    active.current?.cancel();
    active.current = null;
    if (playing === preset.id) { setPlaying(""); return; }
    const animation = target.animate(demoFrames(preset), { duration: 1500, easing: "linear" });
    active.current = animation;
    setPlaying(preset.id);
    animation.onfinish = () => {
      if (active.current !== animation) return;
      active.current = null;
      setPlaying("");
    };
  };

  return <>
    <p>Play a slowed example with Ube Pao. These examples leave your project unchanged.</p>
    {(["entrance", "exit"] as const).map(phase => <section key={phase}>
      <h3>{phase === "entrance" ? "Entrance presets" : "Exit presets"}</h3>
      <div className="help-motion-grid">
        {CLIP_ANIMATION_OPTIONS.filter(item => item.phase === phase).map(item => {
          const running = playing === item.id;
          const Icon = running ? Square : Play;
          return <article key={item.id}>
            <h4>{item.name}</h4>
            <button type="button" aria-label={`${running ? "Stop" : "Play"} ${item.name} example`}
              onClick={event => toggle(item, event.currentTarget.querySelector<HTMLElement>(".guide-pao")!)}>
              <span className="motion-stage" aria-hidden="true"><span className="guide-pao" /></span>
              <span><Icon size={14} aria-hidden="true" />{running ? "Stop" : "Play example"}</span>
            </button>
            <p>{item.description}</p>
            <details><summary tabIndex={0}>Preset details</summary>
              <p>{item.id}, version {item.version} · default {item.defaultSeconds} seconds</p>
            </details>
          </article>;
        })}
      </div>
    </section>)}
  </>;
}
