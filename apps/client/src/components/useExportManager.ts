import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_EXPORT_SETTINGS, ExportSettingsSchema, resolveExportSettings,
  type ErrorContext, type ExportState, type ExportSettings, type ExportProjectSettings, type Delivery,
  type Project, type ExportReview } from "@ve/schema";
import type { EngineConfig } from "../engine.js";
import { cancelExport, getExport, startExport, startReviewedExport } from "../projectApi.js";
import { timedTextTracks, textOutputPreference } from "@ve/timeline-core";
import { useExportReview } from "./useExportReview.js";
import { exportProblem } from "../exportErrors.js";

export type ExportManagerOptions = { videoReason?: string | null; config: EngineConfig; projectSettings: ExportProjectSettings; captionCount?: number; onClose: () => void } &
  ({ project: Project; folder: string } | { project?: undefined; folder?: undefined });
type ExportProblem = { context: ErrorContext; detail: string };
const rejectedStartCodes = new Set(["EMPTY_TIMELINE", "OFFLINE_MEDIA", "TOO_MANY_CUTS", "MISSING_ASSET",
  "EXPORT_BUSY", "EXPORT_CANCELLED", "NO_PROJECT", "PROJECT_CHANGED", "INVALID_REQUEST", "INVALID_EXPORT_SETTINGS", "REVIEW_REQUIRED"]);

export function useExportManager({ config, videoReason, projectSettings, project, folder, onClose }: ExportManagerOptions) {
  // A recovered job may have encoder settings even when it produces only SRT.
  const [submitted, setSubmitted] = useState<{ video: boolean; review?: ExportReview }>();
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
    setSubmitted({ video: output.video, review: ready });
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
      if (checkActive) {
        attempt.current = result.data.attemptId;
        setSubmitted(undefined);
      }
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

  const trackChoice = (row: (typeof rows)[number]) => {
    const others = (output.overrides ?? []).filter(o => o.trackId !== row.id || o.kind !== row.kind);
    const choice = output.overrides?.find(o => o.trackId === row.id && o.kind === row.kind);
    const { srt, burn } = textOutputPreference(row, choice);
    const change = (include: boolean, render: boolean) => setDelivery({ ...output, overrides: [...others,
      row.kind === "title" ? { kind: "title", trackId: row.id, srt: include }
        : { kind: "dialogue", trackId: row.id, srt: include, burn: render }] });
    const allowBurn = row.video === "optional" && output.video && settings.burnCaptions;
    return { burn, srt, allowBurn, change };
  };
  const retryPoll = () => {
    setPollError(null);
    setPollAttempt(value => value + 1);
  };
  // Stable, content-free lifecycle values for a future diagnostic observer.
  const phase = checkingStart ? "checking" : unknownStart ? "unconfirmed" : starting ? "starting"
    : pollError ? "status-unavailable" : cancelUnconfirmed ? "cancel-unconfirmed"
    : cancelling || (running && cancelRequested) ? "cancelling"
    : state.state !== "idle" ? state.state : error ? "rejected" : needsReview ? "review-required" : "ready";
  return {
    phase, trackChoice, state, settings, setSettings, output, setDelivery, rows, submitted, resolved,
    ready, review, warned, missed, needsReview, settingsLocked,
    starting, running, unknownStart, checkingStart, activeExportAvailable,
    cancelling, cancelRequested, cancelUnconfirmed, error, pollError,
    start, checkStart, cancel, retryPoll, updateSetting, close,
  };
}
