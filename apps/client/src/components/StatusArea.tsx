import { useId } from "react";
import type { ComponentStatus } from "@ve/schema";
import type { HealthResult } from "../engine.js";

const services = {
  engine: ["Editing engine", "Projects and timeline edits"],
  ffmpeg: ["FFmpeg", "Media processing and export"],
  ffprobe: ["FFprobe", "Media inspection and import"],
  ollama: ["Ollama", "Local AI service"],
  vision: ["Vision", "Visual analysis (planned)"],
} as const;
const core = ["engine", "ffmpeg", "ffprobe"] as const;
const optional = ["ollama", "vision"] as const;

export function StatusArea({ result }: { result: HealthResult | null }) {
  const id = useId();
  if (!result) return <div className="status" role="status">Checking components…</div>;
  if (result.state === "error") return <div className="status" role="status">
    <span className="dot bad" /> Engine: {result.message}
  </div>;

  const lookup = (name: ComponentStatus["name"]) => result.health.components.find(c => c.name === name);
  const issues = core.filter(name => lookup(name)?.status !== "ok");
  const summary = issues.length ? "Check " + issues.map(name => services[name][0]).join(" and ") : "Editing services ready";
  function row(name: ComponentStatus["name"]) {
    const c = lookup(name);
    const [label, description] = services[name];
    const ready = c?.status === "ok";
    const details = [c?.detail, c?.hint].filter(Boolean).join(" - ");
    return <div className="service-row" key={name}>
      <strong>{label}</strong>
      <span className={issues.some(issue => issue === name) ? "status-detail bad" : ""}>
        {ready ? "Available" : c?.status === "unavailable" ? "Unavailable" : "Unverified"}
      </span>
      <small>{description}</small>
      {!ready && details && <small aria-label={label + " status details"}>{details}</small>}
    </div>;
  }
  return <div className="status">
    <button className="status-item" popoverTarget={id}>
      <span aria-hidden="true" className={issues.length ? "dot bad" : "dot ok"} />
      <span role="status">{summary}</span> · Service details ▴
    </button>
    <section id={id} popover="auto" className="service-panel" aria-label="System status">
      <button popoverTarget={id} popoverTargetAction="hide" style={{ float: "right" }}>Close</button>
      <h3>Required for full editing</h3>
      {core.map(row)}
      <h3>Optional services</h3>
      <p>Standard editing works without these services.</p>
      {optional.map(row)}
      <p>Checked automatically every 10 seconds.</p>
    </section>
  </div>;
}
