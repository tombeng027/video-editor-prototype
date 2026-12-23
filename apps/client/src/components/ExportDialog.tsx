import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_EXPORT_SETTINGS, EXPORT_FRAME_RATES, ExportSettingsSchema, exportFrameRateLabel, resolveExportSettings,
  type ErrorContext, type ExportState, type ExportSettings, type ExportProjectSettings } from "@ve/schema";
import { getBridge } from "../desktop.js";
import type { EngineConfig } from "../engine.js";
import { cancelExport, getExport, startExport, startReviewedExport } from "../projectApi.js";
import type { Delivery, Project } from "@ve/schema";
import { formatTimecode, textOutputPreference, timedTextTracks } from "@ve/timeline-core";
import { useExportReview } from "./useExportReview.js";
import { Modal } from "./Modal.js";
import { RecoveryErrorNotice } from "./RecoveryErrorNotice.js";
import { exportProblem } from "../exportErrors.js";

type Props = { videoReason?: string | null; config: EngineConfig; projectSettings: ExportProjectSettings; captionCount?: number; onClose: () => void } &
  ({ project: Project; folder: string } | { project?: undefined; folder?: undefined });
type ExportProblem = { context: ErrorContext; detail: string };
const rejectedStartCodes = new Set(["EMPTY_TIMELINE", "OFFLINE_MEDIA", "TOO_MANY_CUTS", "MISSING_ASSET",
  "EXPORT_BUSY", "EXPORT_CANCELLED", "NO_PROJECT", "PROJECT_CHANGED", "INVALID_REQUEST", "INVALID_EXPORT_SETTINGS", "REVIEW_REQUIRED"]);

export function ExportDialog({ config, videoReason, projectSettings, captionCount = 0, project, folder, onClose }: Props) {
  const attemptedVideo = useRef(true);
  const [delivery, setDelivery] = useState<Delivery | undefined>(videoReason ? { video: false, srt: "combined" } : undefined);
  const output = delivery ?? { video: true, srt: "off" };
  const rows = useMemo(() => project ? timedTextTracks(project) : [], [project]);
  const [settings, setSettings] = useState<ExportSettings>({ ...DEFAULT_EXPORT_SETTINGS });
  const [state, setState] = useState<ExportState>({ state: "idle", percent: 0 });
  const [error, setError] = useState<ExportProblem | null>(null);
  const [starting, setStarting] = useState(false);
  const [unknownStart, setUnknownStart] = useState(false);
  const [checkingStart, setCheckingStart] = useState(false);
  const [activeExportAvailable, setActiveExportAvailable] = useState(false);
  const attempt = useRef<string | null>(null);
  const pendingCheck = useRef(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelRequested, setCancelRequested] = useState(false);
  const [cancelUnconfirmed, setCancelUnconfirmed] = useState(false);
  const [pollError, setPollError] = useState<ExportProblem | null>(null);
  const [pollAttempt, setPollAttempt] = useState(0);
  const pendingStart = useRef(false);
  const pendingCancel = useRef(false);
  const revision = useRef(0);
  const mounted = useRef(true);
  const bridge = getBridge();
  const running = state.state === "running";
  const settingsLocked = running || starting || unknownStart || checkingStart || cancelling;
  const review = useExportReview(config, project, folder, settings, settingsLocked, delivery);
  const ready = review.state.status === "ready" ? review.state.review : undefined;
  const missed = ready?.missed ?? [];
  const warned = !!(missed.length || ready?.warnings?.length);
  const needsReview = Boolean(project && (!ready || ready.blocked));

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; revision.current++; };
  }, []);

  const start = async () => {
    if (pendingStart.current || settingsLocked || pendingCheck.current || needsReview) return;
    attemptedVideo.current = output.video;
    pendingStart.current = true;
    const request = ++revision.current;
    setStarting(true);
    setState({ state: "idle", percent: 0 });
    setError(null);
    setActiveExportAvailable(false);
    setPollError(null);
    setCancelRequested(false);
    setCancelUnconfirmed(false);
    attempt.current = crypto.randomUUID();
    if (project) review.consume();
    const result = project
      ? await startReviewedExport(config, attempt.current, settings, ready!.token, warned, ...(delivery ? [delivery] : []))
      : await startExport(config, attempt.current, undefined, settings);
    if (!mounted.current || request !== revision.current) return;
    if (result.ok && result.data.state !== "idle" && result.data.attemptId === attempt.current) setState(result.data);
    else if (result.ok) {
      setError(exportProblem("BAD_RESPONSE", "[BAD_RESPONSE] Export start did not identify this attempt with a non-idle state.", "export-start", "unconfirmed"));
      setUnknownStart(true);
    }
    else {
      setError(exportProblem(result.code, `[${result.code}] ${result.message}`, "export-start",
        rejectedStartCodes.has(result.code) ? "not-applied" : "unconfirmed", result.diagnosticId));
      setUnknownStart(!rejectedStartCodes.has(result.code));
      setActiveExportAvailable(result.code === "EXPORT_BUSY");
    }
    pendingStart.current = false;
    setStarting(false);
  };

  const checkStart = async (checkActive = false) => {
    if (pendingCheck.current || (!unknownStart && !checkActive)) return;
    pendingCheck.current = true;
    const request = ++revision.current;
    setCheckingStart(true);
    const result = await getExport(config);
    if (!mounted.current || request !== revision.current) return;
    if (!result.ok) setError(exportProblem(result.code, `[${result.code}] ${result.message}`, "export-status", "unconfirmed", result.diagnosticId));
    else if ((!checkActive && result.data.attemptId !== attempt.current) || !result.data.attemptId || result.data.state === "idle") {
      setError(exportProblem("EXPORT_START_UNCONFIRMED", "[EXPORT_START_UNCONFIRMED] Status does not identify this export attempt. A late request may still arrive.", "export-status", "unconfirmed"));
    } else {
      if (checkActive) attempt.current = result.data.attemptId;
      setState(result.data);
      setUnknownStart(false);
      setActiveExportAvailable(false);
      setError(null);
    }
    pendingCheck.current = false;
    setCheckingStart(false);
  };

  useEffect(() => {
    if (state.state !== "running" || cancelling || pollError) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const request = revision.current;
      const result = await getExport(config);
      if (!active || request !== revision.current || pendingCancel.current) return;
      if (!result.ok) {
        setPollError(exportProblem(result.code, `[${result.code}] ${result.message}`, "export-status", "unconfirmed", result.diagnosticId));
        return;
      }
      if (result.data.attemptId !== attempt.current || result.data.state === "idle") {
        setPollError(exportProblem("EXPORT_START_UNCONFIRMED",
          "[EXPORT_START_UNCONFIRMED] Status no longer identifies the running attempt; no result was adopted.", "export-status", "unconfirmed"));
        return;
      }
      setState(result.data);
      setCancelUnconfirmed(false);
      setError(null);
      if (result.data.state === "running") timer = setTimeout(() => void poll(), 500);
    };
    timer = setTimeout(() => void poll(), 500);
    return () => { active = false; clearTimeout(timer); };
  }, [config, state.state, cancelling, pollError, pollAttempt]);

  const cancel = async () => {
    if (pendingCancel.current || cancelRequested || cancelUnconfirmed || pollError) return;
    pendingCancel.current = true;
    const request = ++revision.current;
    setCancelling(true);
    setError(null);
    setPollError(null);
    const result = await cancelExport(config);
    if (!mounted.current || request !== revision.current) return;
    if (result.ok && result.data.attemptId === attempt.current && result.data.state !== "idle") {
      setState(result.data);
      setCancelRequested(result.data.state === "running");
    }
    else {
      setCancelUnconfirmed(true);
      setError(result.ok
        ? exportProblem("EXPORT_START_UNCONFIRMED", "[EXPORT_START_UNCONFIRMED] Cancellation response does not identify this attempt.", "export-cancel", "unconfirmed")
        : exportProblem(result.code, `[${result.code}] ${result.message}`, "export-cancel", "unconfirmed", result.diagnosticId));
    }
    pendingCancel.current = false;
    setCancelling(false);
    setPollAttempt((attempt) => attempt + 1);
  };

  const resolved = resolveExportSettings(projectSettings, settings);
  const summary = state.state !== "idle" ? state.settings : resolved;
  const updateSetting = (key: "frameRate" | "resolution" | "quality", value: string) => {
    const parsed = ExportSettingsSchema.safeParse({ ...settings, [key]: value });
    if (!parsed.success) {
      setError(exportProblem("INVALID_EXPORT_SETTINGS", "The selected export setting is not supported.", "export-start", "not-applied"));
      return;
    }
    setSettings(parsed.data);
  };
  const close = () => {
    if (!pendingStart.current && !pendingCancel.current && !running && !unknownStart && !pendingCheck.current) onClose();
  };

  return (
    <Modal label="Export video" dismissible={!running && !starting && !unknownStart && !checkingStart} onClose={close}>
        <h2>Export video</h2>
        <p className="muted">Export uses saved edits. Output settings leave the project unchanged.</p>
        {output.video && captionCount > 0 && <p role="status">{(settingsLocked ? summary : resolved)?.burnCaptions
          ? "Saved captions will be burned into the video. Later cues extend the video over black, with silence after media ends."
          : "Captions are not included in the video unless Burn in captions is enabled."}</p>}
        {!(state.state === "idle" ? output.video : attemptedVideo.current) ? <p>Subtitles only. No video will be rendered.</p> : summary
          ? <p aria-label="Export settings summary">{state.state === "idle" ? "Selected output" : "This attempt"}: MP4 / H.264, {summary.width} x {summary.height}, {exportFrameRateLabel(summary.fps)} fps, {summary.quality} quality (CRF {summary.crf}).</p>
          : <p>Output settings for this attempt are unavailable. Do not infer them from the form.</p>}
        <details open={!settingsLocked && state.state !== "done"}>
          <summary>Export options{settingsLocked ? " (locked while export is active or unconfirmed)" : ""}</summary>
          <fieldset disabled={settingsLocked}>
            <legend>{state.state === "idle" ? "Output settings" : "Next export settings"}</legend>
            {project && <>
              <label className="check"><input type="checkbox" disabled={!!videoReason} checked={output.video}
                onChange={e => setDelivery({ ...output, video: e.target.checked })} />Include MP4</label>
              {videoReason && <p>{videoReason}</p>}
              <label>Subtitle files
                <select value={output.srt} onChange={e => setDelivery({ ...output, srt: e.target.value as Delivery["srt"] })}>
                  <option value="off">None</option><option value="combined">Combined SRT</option>
                  <option value="per-track">One SRT per track</option>
                </select>
              </label>
              {rows.map(row => {
                const others = (output.overrides ?? []).filter(o => o.trackId !== row.id || o.kind !== row.kind);
                const choice = output.overrides?.find(o => o.trackId === row.id && o.kind === row.kind);
                const { srt, burn } = textOutputPreference(row, choice);
                const change = (include: boolean, render: boolean) => setDelivery({ ...output, overrides: [...others,
                  row.kind === "title" ? { kind: "title", trackId: row.id, srt: include }
                    : { kind: "dialogue", trackId: row.id, srt: include, burn: render }] });
                const allowBurn = row.video === "optional" && output.video && settings.burnCaptions;
                return (allowBurn || output.srt !== "off") && <fieldset className="output-track" key={row.kind + row.id}>
                  <legend>{row.name} ({row.kind === "title" ? "Text" : "Subtitles"})</legend>
                  {allowBurn && <label className="check"><input type="checkbox" checked={burn} onChange={e => change(srt, e.target.checked)} />Burn into MP4</label>}
                  {output.srt !== "off" && <label className="check"><input type="checkbox" checked={srt} onChange={e => change(e.target.checked, burn)} />Include in SRT</label>}
                </fieldset>;
              })}
            </>}
            {output.video && <>
            <div className="output-video"><p>Format: MP4 / H.264 video + AAC audio (192 kbps stereo)</p>
            <label>Frame rate
              <select data-modal-initial-focus value={settings.frameRate} onChange={(event) => updateSetting("frameRate", event.target.value)}>
                <option value="project">Project rate ({exportFrameRateLabel(projectSettings.fps)} fps)</option>
                {EXPORT_FRAME_RATES.map((rate) => <option key={rate.value} value={rate.value}>{rate.label} fps</option>)}
              </select>
            </label>
            <p className="muted">Higher fps repeats frames; it does not interpolate smoother motion or restore frames excluded by the project rate.</p>
            <label>Resolution
              <select value={settings.resolution} onChange={(event) => updateSetting("resolution", event.target.value)}>
                <option value="project">Project size</option>
                <option value="720p">720p (1280 longest edge)</option>
                <option value="1080p">1080p (1920 longest edge)</option>
                <option value="4k">4K (3840 longest edge)</option>
              </select>
            </label>
            <p className="muted">Keeps the canvas aspect ratio, including portrait. Even-pixel rounding may slightly adjust dimensions.</p>
            {(resolved.width > projectSettings.width || resolved.height > projectSettings.height) &&
              <p>Upscaling increases output pixels, not source detail.</p>}
            <label>Quality
              <select value={settings.quality} onChange={(event) => updateSetting("quality", event.target.value)}>
                <option value="smaller">Smaller file</option>
                <option value="standard">Standard</option>
                <option value="high">High</option>
              </select>
            </label>
            <p className="muted">Higher quality usually produces larger files. File size is not guaranteed.</p>
            </div><label className="check"><input type="checkbox" checked={settings.burnCaptions}
              onChange={(event) => setSettings({ ...settings, burnCaptions: event.target.checked })} />Burn in captions</label>
            <p className="muted">Off by default. Uses saved plain captions, not text drafts. Rendering is permanent;
              turn this off for a clean video. Font layout may differ slightly from Preview.</p></>}
          </fieldset>
        </details>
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
          {ready?.files?.map((file, i) => <p key={i}>SRT {i + 1} · {file.name} · {file.count} cues</p>)}
          {ready?.warnings?.map(code => <p key={code}>{code === "SRT_OVERLAP"
            ? "Overlapping SRT cues may display differently in some players. Timestamps will be preserved."
            : "Some cues are shorter than one video frame and will be omitted from the video."}</p>)}
          {ready?.errors?.map(code => <p key={code}>{({
            NO_OUTPUT: "Choose MP4 or a subtitle file.", EMPTY_VIDEO: "Add media or disable MP4.",
            EMPTY_SRT: "Select a track with text for SRT.", DESKTOP_REQUIRED: "Open the desktop app for Dialogue burn-in.",
            CUSTOM_STYLE: "Only custom subtitle color can be burned in. Choose SRT or turn off burn-in for other custom styles.",
            INVALID_SRT_INTERVAL: "Check subtitle start and end times.", INVALID_SRT_TEXT: "Check for blank lines in subtitle text.",
            INVALID_VIDEO_TEXT: "Check for unsupported characters in Dialogue.",
          } as Record<string, string>)[code] ?? code}</p>)}
          {output.video && ready && !ready.blocked && <p>Next MP4 · {formatTimecode(ready.totalFrames, projectSettings.fps)} (project time)
            {settings.burnCaptions && ` · ${ready.captionCount} caption${ready.captionCount === 1 ? "" : "s"} selected`}</p>}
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
              {pollError && <button onClick={() => {
                setPollError(null);
                setPollAttempt((attempt) => attempt + 1);
              }}>Retry status check</button>}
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
