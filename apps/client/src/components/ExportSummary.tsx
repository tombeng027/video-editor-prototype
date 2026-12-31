import { exportFrameRateLabel, type ResolvedExportSettings } from "@ve/schema";
import { formatTimecode } from "@ve/timeline-core";
import type { ExportManagerOptions, useExportManager } from "./useExportManager.js";

function encoding(settings: ResolvedExportSettings) {
  return `${settings.width} x ${settings.height}, ${exportFrameRateLabel(settings.fps)} fps, ${settings.quality} quality (CRF ${settings.crf})`;
}

export function ExportSummary({ manager, options }: {
  manager: ReturnType<typeof useExportManager>; options: ExportManagerOptions;
}) {
  const { output, ready, submitted, resolved, settingsLocked, state, rows } = manager;
  const { project, projectSettings, captionCount = 0 } = options;
  const attempt = state.state !== "idle";
  const plan = settingsLocked ? submitted?.review : ready;
  const video = settingsLocked ? submitted?.video : output.video;
  const created = state.outputPaths?.length ?? (state.outputPath ? 1 : 0);
  const files = plan?.files ?? [];
  const count = files.length + Number(!!video);
  const titles = rows.some(row => row.video === "visible" && row.clips.length);
  const burn = settingsLocked ? (state.settings ?? resolved).burnCaptions : resolved.burnCaptions;
  return <section className="export-summary" aria-label="Output summary">
    {attempt && <>
      <strong>{state.state === "running" ? "In progress" : "Last attempt"}</strong>
      {submitted?.video === false ? <p>Subtitles only · SRT</p>
        : state.settings ? <p aria-label="Export settings summary">This attempt: {submitted?.video && "MP4 / H.264, "}{encoding(state.settings)}.</p>
        : <p>Output settings for this attempt are unavailable. Do not infer them from the form.</p>}
      {!submitted && <p>Recovered job. Output file choices are unavailable.</p>}
      {state.state === "done" && created > 0 && <p>{created} {created === 1 ? "file" : "files"} created.</p>}
    </>}
    {(!settingsLocked || !attempt) && <>
      <strong>{attempt ? "Next export" : "Selected output"}</strong>
      {output.video ? <p aria-label={attempt ? "Next video settings" : "Export settings summary"}>
        MP4 / H.264, {encoding(resolved)}.</p> : output.srt !== "off" && <p>Subtitles only. No video will be rendered.</p>}
    </>}
    {video && titles && <p>Visible Text titles stay in the video regardless of subtitle burn-in.</p>}
    {video && captionCount > 0 && !burn &&
      <p role="status">Captions are not included in the video unless Burn in captions is enabled.</p>}
    {!project && video && captionCount > 0 && burn &&
      <p role="status">Saved captions will be burned into the video. Later cues extend the video over black, with silence after media ends.</p>}
    {plan && !plan.blocked && <>
      <p><strong>{count} {count === 1 ? "file" : "files"}</strong> · Project / exports</p>
      {video && <>
        <p>Duration · {formatTimecode(plan.totalFrames, projectSettings.fps)} (project time)</p>
        {burn && <p>{plan.captionCount ? `${plan.captionCount} subtitle ${plan.captionCount === 1 ? "cue" : "cues"} selected for burn-in` : "No subtitle cues to burn in."}</p>}
        {plan.captionCount > 0 && <p className="muted">Subtitles beyond the last clip extend the video over black and silence.</p>}
      </>}
      {files.map((file, i) => <p key={i}>SRT {i + 1} · {file.name} · {file.count} {file.count === 1 ? "cue" : "cues"}</p>)}
    </>}
  </section>;
}
