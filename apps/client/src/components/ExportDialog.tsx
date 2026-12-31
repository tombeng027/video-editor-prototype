import { type Delivery, EXPORT_FRAME_RATES, exportFrameRateLabel } from "@ve/schema";
import { formatTimecode } from "@ve/timeline-core";
import { getBridge } from "../desktop.js";
import { Modal } from "./Modal.js";
import { RecoveryErrorNotice } from "./RecoveryErrorNotice.js";
import { exportProblem } from "../exportErrors.js";
import { useExportManager, type ExportManagerOptions } from "./useExportManager.js";
import { ExportSummary } from "./ExportSummary.js";

export function ExportDialog(props: ExportManagerOptions) {
  const { config, videoReason, projectSettings, project } = props;
  const bridge = getBridge();
  const manager = useExportManager(props);
  const {
    state, settings, setSettings, output, setDelivery, rows, resolved,
    ready, review, warned, missed, needsReview, settingsLocked,
    starting, running, unknownStart, checkingStart, activeExportAvailable,
    cancelling, cancelRequested, cancelUnconfirmed, error, pollError,
    start, checkStart, cancel, retryPoll, updateSetting, close,
  } = manager;

  return (
    <Modal label="Export" dismissible={!running && !starting && !unknownStart && !checkingStart} onClose={close}>
        <h2>Export</h2>
        <p className="muted">Exports use saved edits and leave your project unchanged.</p>
        <div className="export-layout" data-phase={manager.phase}>
          <details open={!settingsLocked && state.state !== "done"}>
            <summary>Export options{settingsLocked ? " (locked while export is active or unconfirmed)" : ""}</summary>
            <fieldset disabled={settingsLocked}>
              <legend className="export-legend">{state.state === "idle" ? "Output settings" : "Next export settings"}</legend>
              {project && <>
                <label className="check"><input type="checkbox" disabled={!!videoReason} checked={output.video} data-modal-initial-focus={videoReason ? undefined : true}
                  onChange={e => setDelivery({ ...output, video: e.target.checked })} />Include MP4</label>
                {videoReason && <p>{videoReason}</p>}
              </>}
              {output.video && <>
              <div className="output-video"><p>H.264 video · AAC stereo, 192 kbps</p>
              <label>Frame rate
                <select data-modal-initial-focus value={settings.frameRate} onChange={(event) => updateSetting("frameRate", event.target.value)}>
                  <option value="project">Project rate ({exportFrameRateLabel(projectSettings.fps)} fps)</option>
                  {EXPORT_FRAME_RATES.map((rate) => <option key={rate.value} value={rate.value}>{rate.label} fps</option>)}
                </select>
              </label>
              <p className="muted">Higher fps repeats frames without adding motion detail.</p>
              <label>Resolution
                <select value={settings.resolution} onChange={(event) => updateSetting("resolution", event.target.value)}>
                  <option value="project">Project size</option>
                  <option value="720p">720p (1280 longest edge)</option>
                  <option value="1080p">1080p (1920 longest edge)</option>
                  <option value="4k">4K (3840 longest edge)</option>
                </select>
              </label>
              <p className="muted">Keeps the canvas aspect ratio with even-pixel rounding.</p>
              {(resolved.width > projectSettings.width || resolved.height > projectSettings.height) &&
                <p>Upscaling increases output pixels, not source detail.</p>}
              <label>Quality
                <select value={settings.quality} onChange={(event) => updateSetting("quality", event.target.value)}>
                  <option value="smaller">Smaller file</option>
                  <option value="standard">Standard</option>
                  <option value="high">High</option>
                </select>
              </label>
              <p className="muted">Higher quality usually produces larger files.</p>
              </div></>}
              <strong className="export-subheading">Text &amp; subtitles</strong>
              {project && <>
                <label>Subtitle files
                  <select data-modal-initial-focus={videoReason ? true : undefined} value={output.srt} onChange={e => setDelivery({ ...output, srt: e.target.value as Delivery["srt"] })}>
                    <option value="off">None</option><option value="combined">Combined SRT</option>
                    <option value="per-track">One SRT per track</option>
                  </select>
                </label>
              </>}
              {output.video && <>
              <label className="check"><input type="checkbox" checked={settings.burnCaptions}
                onChange={(event) => setSettings({ ...settings, burnCaptions: event.target.checked })} />Burn in captions</label>
              <p className="muted">Burn-in permanently draws selected subtitles above visible Text. Font layout may vary slightly.</p></>}
              {project && <>
                {rows.map(row => {
                  const { burn, srt, allowBurn, change } = manager.trackChoice(row);
                  return (allowBurn || output.srt !== "off") && <fieldset className="output-track" key={row.kind + row.id}>
                    <legend>{row.name} ({row.kind === "title" ? "Text" : "Subtitles"})</legend>
                    {allowBurn && <label className="check"><input type="checkbox" checked={burn} onChange={e => change(srt, e.target.checked)} />Burn into MP4</label>}
                    {output.srt !== "off" && <label className="check"><input type="checkbox" checked={srt} onChange={e => change(e.target.checked, burn)} />Include in SRT</label>}
                  </fieldset>;
                })}
              </>}
            </fieldset>
          </details>
          <ExportSummary manager={manager} options={props} />
        </div>
        {state.state !== "idle" && !settingsLocked && <p>The form above applies only to your next explicit export.</p>}

        {starting && <p role="status">Starting export... Please wait.</p>}
        {unknownStart && <p role="status">Export start is unconfirmed. Check this attempt's status before retrying or closing.</p>}
        {state.state === "idle" && !error && !starting && !needsReview && !warned && <p>Ready to export into the project's exports folder.</p>}
        {running && (
          <>
            <progress value={state.percent} max={100} aria-label="Export progress" />
            <p>{Math.round(state.percent)}%</p>
          </>
        )}
        {state.state === "done" && (
          <p role="status">
            Export finished: <code>{state.outputPath}</code>
            {state.outputPaths?.slice(1).map(file => <code key={file}> · {file}</code>)}
          </p>
        )}
        {state.state === "cancelled" && <p role="status">Export cancelled. The engine finished cleanup; no completed file was produced by this attempt. Project edits and original media were not changed.</p>}
        {state.state === "failed" && (
          <RecoveryErrorNotice config={config} problem={exportProblem(state.code ?? "EXPORT_FAILED",
            state.message ?? "Export failed without details.", "export", "failed", state.diagnosticId)} />
        )}
        {error && <RecoveryErrorNotice config={config} problem={error} />}
        {project && !settingsLocked && <div id="export-review">
          {ready?.warnings?.map(code => <p key={code}>{code === "SRT_OVERLAP"
            ? "Overlapping SRT cues may display differently in some players. Timestamps will be preserved."
            : "Some cues are shorter than one video frame and will be omitted from the video."}</p>)}
          {ready?.errors?.map(code => <p key={code}>{({
            NO_OUTPUT: "Choose MP4 or a subtitle file.", EMPTY_VIDEO: "Add media or disable MP4.",
            EMPTY_SRT: "Select a track with text for SRT.", DESKTOP_REQUIRED: "Open the desktop app to burn in subtitles.",
            CUSTOM_STYLE: "Only custom subtitle color can be burned in. Choose SRT or turn off burn-in for other custom styles.",
            INVALID_SRT_INTERVAL: "Check subtitle start and end times.", INVALID_SRT_TEXT: "Check for blank lines in subtitle text.",
            INVALID_VIDEO_TEXT: "Check for unsupported characters in subtitles.",
          } as Record<string, string>)[code] ?? code}</p>)}
          <div role="status">
            {review.state.status === "pending" && "Checking export settings…"}
            {review.state.status === "failed" && "Could not review this export. Check the project and try again."}
            {ready?.blocked && "This output cannot be rendered. Check timeline content and captions."}
            {ready && !ready.blocked && missed.length > 0 &&
              <strong>{missed.length} {missed.length === 1 ? "caption" : "captions"} may disappear at {exportFrameRateLabel(ready.outputFps)} fps.</strong>}
          </div>
          {review.state.status === "failed" && <button onClick={review.retry}>Retry review</button>}
          {ready && !ready.blocked && missed.length > 0 && <>
            <p>Use the project rate to preserve these captions, or continue at the selected rate.</p>
            <button onClick={() => updateSetting("frameRate", "project")}>Use project rate ({exportFrameRateLabel(projectSettings.fps)} fps)</button>
            <details><summary>Affected captions</summary>
              <ul>{missed.map(cue => <li key={cue.id}>Captions · {formatTimecode(cue.start, projectSettings.fps)}</li>)}</ul>
            </details>
          </>}
        </div>}
        {pollError && <RecoveryErrorNotice config={config} problem={pollError} />}
        {running && pollError && <p>Progress above is the last confirmed value, not proof the export stopped. Check this attempt again; starting another export and closing remain unavailable.</p>}
        {cancelUnconfirmed && <p role="status">Cancellation was not confirmed. Another cancellation request is paused until a matching export status is received.</p>}
        {cancelling && <p role="status">Requesting cancellation... Waiting for the engine.</p>}
        {running && cancelRequested && <p role="status">Cancellation requested. Waiting for export cleanup to finish.</p>}

        <div className="row modal-actions">
          {unknownStart ? (
            <button disabled={checkingStart} onClick={() => void checkStart()}>{checkingStart ? "Checking export status..." : "Check export status"}</button>
          ) : running ? (
            <>
              <button disabled={cancelling || cancelRequested || cancelUnconfirmed || Boolean(pollError)} onClick={() => void cancel()}>{cancelling ? "Requesting cancellation..." : "Cancel export"}</button>
              {pollError && <button onClick={retryPoll}>Retry status check</button>}
            </>
          ) : (
            <>
              {state.state === "done" && state.outputPath && bridge?.revealInFolder && (
                <button onClick={() => void bridge.revealInFolder?.(state.outputPath!)}>Show in folder</button>
              )}
              {activeExportAvailable && <button disabled={checkingStart} onClick={() => void checkStart(true)}>Check active export</button>}
              <button disabled={starting || checkingStart || needsReview} aria-describedby={project && !settingsLocked ? "export-review" : undefined}
                onClick={() => void start()}>{warned ? "Export with warnings" : state.state === "idle" && !error ? "Start export" : "Export again"}</button>
              <button disabled={starting || checkingStart} onClick={close}>Close</button>
            </>
          )}
        </div>
    </Modal>
  );
}
