import { animationAttempt, observeTransport } from "../diagnosticEvents.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CANVAS_ASPECT_PRESETS, canvasSizeForAspect, findErrorDefinition, type ClipAnimations, type ClipZoom, type ErrorContext, type EditOperation, type Asset, type Command, type CommandsResponse, type Project, type ProjectResponse, type RegionalAnimation, type TextClip, type Transform } from "@ve/schema";
import { PlayheadClock } from "../clock.js";
import { clipDuration, findClip, formatTimecode } from "@ve/timeline-core";
import { CommandHistory, type HistoryAction } from "../commandHistory.js";
import type { EngineConfig } from "../engine.js";
import { forgetDialogueHistory, diagnosticMessage, getCommandOperation, getMediaStatus, getProject, recordUnknownEditError, sendCommands, updatePreviewJob } from "../projectApi.js";
import { editOperation, safeErrorContext } from "../editErrors.js";
import { EditErrorNotice, ErrorHelpProvider } from "./EditErrorNotice.js";
import { createDiagnosticRecorder } from "../diagnosticRecorder.js";
import { RecorderExit, RecordingStatus } from "./RecorderPanel.js";
import { DeveloperTools } from "./DeveloperTools.js";
import { useDeveloperTools } from "../useDeveloperTools.js";
import {
  planAddAudioTrack, planAddToTimeline, planAddVisualTrack, planDelete, planLayerClip, planSplitAudio, planMove,
  planRemoveAsset, planRemoveTrack, planReorderVisualTrack, planSetTrackMuted, planSplit, planTrim,
  copyTimelineClip, planPasteClip, type CopiedClip, type LayerAction, type Plan,
} from "../timelineOps.js";
import { resolveShortcut } from "../shortcuts.js";
import { pasteDestinationId } from "../pasteDestination.js";
import { Preview } from "./Preview.js";
import { Timeline } from "./Timeline.js";
import { useProxyStatus } from "../useProxyStatus.js";
import { AssetsPane } from "./AssetsPane.js";
import { SubtitleAssets } from "./SubtitleAssets.js";
import { DEFAULT_SIZES, clampSize, fitPaneWidths, fitTimelineHeight, loadSizes, saveSizes,
  workspaceMode, defaultOpacity, opacityKey, readOpacity, type Side, type PaneSizes } from "../layout.js";
import { WorkspacePanel } from "./WorkspacePanel.js";
import type { HealthResult } from "../engine.js";
import { ExportDialog } from "./ExportDialog.js";
import { dialogueRows } from "@ve/schema";
import { videoDisabledReason, exportDisabledReason, saveLabel, type SaveStatus } from "../exportStatus.js";
import { TooltipButton } from "./TooltipButton.js";
import { Splitter } from "./Splitter.js";
import { StatusArea } from "./StatusArea.js";
import { ClipProperties, type PropertyDraftStatus, type PropertyEditHandle } from "./ClipProperties.js";
import { Undo2, Redo2 } from "lucide-react";
import { ApplicationHeader } from "./ApplicationHeader.js";
import { AnimationCreator } from "./AnimationCreator.js";
import type { CreatorClipSelection } from "./CreatorClipSnapshot.js";
import type { RegionalPreview } from "./RegionalClipPreview.js";
import { RecoveryErrorNotice } from "./RecoveryErrorNotice.js";
import { previewProblem, type PreviewProblem } from "../previewErrors.js";
import { type CropMode } from "../cropEdit.js";
import type { ClipCrop } from "@ve/schema";
import { Modal } from "./Modal.js";
import type { CaptionDraft, CaptionEdit } from "./CaptionWorkspace.js";
import { TextProperties } from "./TextProperties.js";
import { copyTextClip, findTextClip, newTextTrack, planPasteText, planSplitText, type CopiedTextClip } from "../textOps.js";

type Props = { config: EngineConfig; project: Project; folder: string; health: HealthResult | null; warnings?: ProjectResponse["warnings"]; recoveredFromBackup?: boolean; onClose: () => void; importEnabled?: boolean };

export function Editor({ config, project: initialProject, folder, health, warnings, recoveredFromBackup = false, onClose, importEnabled = true }: Props) {
  const [project, setProject] = useState(initialProject);
  const developerTools = useDeveloperTools();
  const [recorder] = useState(() => import.meta.env.DEV ? createDiagnosticRecorder() : null);
  const [reviewExit, setReviewExit] = useState(false);
  const [, updateRecorder] = useState(0);
  const disconnectRecorder = useRef<(() => void) | undefined>(undefined);
  const stopRecording = useCallback(() => {
    disconnectRecorder.current?.();
    disconnectRecorder.current = undefined;
    recorder?.stop();
    updateRecorder(n => n + 1);
  }, [recorder]);
  useEffect(() => {
    if (!developerTools.enabled && recorder?.current) stopRecording();
  }, [developerTools.enabled, recorder, stopRecording]);
  useEffect(() => () => { disconnectRecorder.current?.(); recorder?.clear(); }, [recorder]);
  function leaveProject() {
    if (!recorder?.status().hasReport) return onClose();
    stopRecording();
    setReviewExit(true);
  }
  const [developerToolsOpen, setDeveloperToolsOpen] = useState(false);
  const [diagnosticsTarget, setDiagnosticsTarget] = useState<HTMLDivElement | null>(null);
  const developerToolsButton = useRef<HTMLButtonElement>(null);
  const [migrationDismissed, setMigrationDismissed] = useState(false);
  const [offline, setOffline] = useState<ReadonlySet<string>>(new Set());
  const [mediaStatusError, setMediaStatusError] = useState<PreviewProblem | null>(null);
  const [refreshingMedia, setRefreshingMedia] = useState(false);
  const [projectRefreshError, setProjectRefreshError] = useState<string | null>(null);
  const [refreshingProject, setRefreshingProject] = useState(false);
  const projectRef = useRef(project);
  projectRef.current = project;
  const mediaRequestId = useRef(0);
  const projectRequestId = useRef(0);

  const refreshProject = useCallback(async () => {
    const requestId = ++projectRequestId.current;
    const projectAtStart = projectRef.current;
    setRefreshingProject(true);
    const result = await getProject(config);
    if (requestId !== projectRequestId.current) return;
    setRefreshingProject(false);
    if (!result.ok) {
      setProjectRefreshError(`[${result.code}] ${result.message}`);
      return;
    }
    if (result.data.project.id !== projectAtStart.id || result.data.folder !== folder) {
      setProjectRefreshError("The engine now has a different project open. This editor was not replaced.");
      return;
    }
    if (projectRef.current.updatedAt !== projectAtStart.updatedAt) {
      setProjectRefreshError("The project changed while refreshing. Current edits were kept; refresh again to reconcile.");
      return;
    }
    setProject(result.data.project);
    setProjectRefreshError(null);
  }, [config, folder]);

  const proxyStatus = useProxyStatus(config, () => { void refreshProject(); });
  const proxyStates = proxyStatus.states;
  const [previewJobBusy, setPreviewJobBusy] = useState(false);
  const [previewJobError, setPreviewJobError] = useState<PreviewProblem | null>(null);
  const [previewJobUnconfirmed, setPreviewJobUnconfirmed] = useState(false);
  const previewJobUnconfirmedRef = useRef(false);
  const previewJobPending = useRef(false);
  const previewJobGeneration = useRef(0);
  useEffect(() => () => { previewJobGeneration.current++; }, [config.url, config.token, folder]);
  const previewJob = useCallback(async (assetId: string, action: "prepare" | "cancel") => {
    if (previewJobPending.current || previewJobUnconfirmedRef.current) return;
    previewJobPending.current = true;
    setPreviewJobBusy(true);
    setPreviewJobError(null);
    const owner = previewJobGeneration.current;
    const result = await updatePreviewJob(config, { assetId, action,
      expectedProject: { id: projectRef.current.id, folder } });
    if (owner !== previewJobGeneration.current) return;
    previewJobPending.current = false;
    setPreviewJobBusy(false);
    if (!result.ok) {
      previewJobUnconfirmedRef.current = true;
      setPreviewJobUnconfirmed(true);
      setPreviewJobError(previewProblem(result.code, `[${result.code}] ${result.message}`,
        action === "prepare" ? "preview-prepare" : "preview-cancel", "submit", result.diagnosticId));
    }
    const confirmed = await proxyStatus.refresh();
    if (owner !== previewJobGeneration.current) return;
    if (confirmed) {
      previewJobUnconfirmedRef.current = false;
      setPreviewJobUnconfirmed(false);
    }
    if (owner === previewJobGeneration.current) await refreshProject();
  }, [config, folder, proxyStatus.refresh, refreshProject]);
  const clock = useMemo(() => new PlayheadClock(), []);
  const [experimentalEndFrame, setExperimentalEndFrame] = useState(false);
  const [conservativeEndFrame, setConservativeEndFrame] = useState(false);
  const [experimentalSegments, setExperimentalSegments] = useState(false);
  const [previewTimings, setPreviewTimings] = useState(false);
  const [warmPlayback, setWarmPlayback] = useState(false);
  const previewExperiments = { endFrame: experimentalEndFrame, conservativeEndFrame, segments: experimentalSegments, timings: previewTimings, warmPlayback };
  const recording = recorder && {
    recorder,
    start: () => {
      const { width, height, fps } = project.settings;
      const session = recorder.start({ width, height, fps, experiments: previewExperiments });
      if (import.meta.env.DEV && session) {
        disconnectRecorder.current = observeTransport(clock, session);
        if (selectedClipId) session.emit(clock.frame, { kind: "select", initial: true, clip: session.clip(selectedClipId) });
      }
      updateRecorder(n => n + 1);
    },
    mark: () => {
      recorder.current?.emit(clock.frame, { kind: "marker" });
      updateRecorder(n => n + 1);
    },
    stop: stopRecording,
  };
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  useEffect(() => {
    const session = recorder?.current;
    if (session && selectedClipId) session.emit(clock.frame, { kind: "select", clip: session.clip(selectedClipId) });
  }, [clock, recorder, selectedClipId]);
  const [regionalPreview, setRegionalPreview] = useState<RegionalPreview | null>(null);
  const [selectedZoomRangeId, setSelectedZoomRangeId] = useState<string | null>(null);
  const [focusEditRangeId, setFocusEditRangeId] = useState<string | null>(null);
  const [copiedClip, setCopiedClip] = useState<CopiedClip | null>(null);
  const [copiedText, setCopiedText] = useState<CopiedTextClip | null>(null);
  const captionEditor = useRef<CaptionEdit>(null);
  const [textInspector, setTextInspector] = useState<HTMLDivElement | null>(null);
  const [textBrowser, setTextBrowser] = useState<HTMLDivElement | null>(null);
  const [browseText, setBrowseText] = useState(false);
  const [cueSelected, setCueSelected] = useState(false);
  const [canDeleteCue, setCanDeleteCue] = useState(false);
  const updateCueSelection = useCallback((active: boolean, canDelete: boolean) => {
    setCueSelected(active);
    setCanDeleteCue(canDelete);
  }, []);
  const [captionDraft, setCaptionDraft] = useState<CaptionDraft | null>(null);
  const captionPreview = captionDraft?.problem ? null : captionDraft?.cue;
  const propertyEditor = useRef<PropertyEditHandle>(null);
  const [directStatus, setDirectStatus] = useState<PropertyDraftStatus>(null);
  const [textDraft, setTextDraft] = useState<TextClip | null>(null);
  const [canvasTextEditing, setCanvasTextEditing] = useState(false);
  const [pasteConflict, setPasteConflict] = useState<{ copied: CopiedClip | CopiedTextClip; frame: number; targetId: string } | null>(null);
  useEffect(() => {
    setCopiedClip(null);
    setCopiedText(null);
    setTextDraft(null);
    setPasteConflict(null);
    setRegionalPreview(null);
  }, [config.url, config.token, folder, initialProject.id]);
  const [appearanceDraft, setAppearanceDraft] = useState<{ clipId: string; transform: Transform } | null>(null);
  // True while a canvas drag owns the appearance draft, so Properties can mirror it live.
  const [canvasLive, setCanvasLive] = useState(false);
  const [cropActive, setCropActive] = useState(false);
  const [cropMode, setCropMode] = useState<CropMode>("free");
  const [cropDraft, setCropDraft] = useState<{ clipId: string; crop: ClipCrop } | null>(null);
  useEffect(() => { setCropDraft(null); setCropActive(false); }, [selectedClipId]);
  useEffect(() => { setCropDraft(null); }, [project]);
  // Unsaved zoom ranges are visible in Preview; null previews the clip without its ranges.
  const [zoomDraft, setZoomDraft] = useState<{ clipId: string; zoomRanges: ClipZoom[] | null } | null>(null);
  const [motionDraft, setMotionDraft] = useState<{ clipId: string; animation: RegionalAnimation } | null>(null);
  const previewMotion = useCallback((clipId: string, animation?: RegionalAnimation, frame?: number) => {
    if (!animation) {
      setMotionDraft(current => current?.clipId === clipId ? null : current);
      return;
    }
    setRegionalPreview(null);
    setMotionDraft({ clipId, animation });
    if (frame !== undefined) {
      clock.pause();
      clock.seek(frame);
    }
  }, [clock]);
  const motion = motionDraft?.clipId === selectedClipId ? motionDraft : null;
  // Only Preview sees the unsaved slider value; the saved project, history and export stay unchanged until commit.
  const previewProject = useMemo(() => !motion && !appearanceDraft && !zoomDraft && !cropDraft && !textDraft && !captionPreview ? project : {
    ...project,
    ...(captionPreview && "dialogueTracks" in project ? { dialogueTracks: project.dialogueTracks.map(row => ({
      ...row, cues: row.cues.map(cue => cue.id === captionPreview.id ? {
        ...cue, ...captionPreview, startOffset: cue.start === captionPreview.start ? cue.startOffset : undefined,
        endOffset: cue.end === captionPreview.end ? cue.endOffset : undefined,
      } : cue),
    })) } : {}),
    ...(captionPreview && "captionCues" in project ? { captionCues: project.captionCues.map(cue => cue.id === captionPreview.id ? captionPreview : cue) } : {}),
    textTracks: textDraft ? project.textTracks.map((track) => ({ ...track, clips: track.clips.map((clip) => clip.id === textDraft.id ? textDraft : clip) })) : project.textTracks,
    tracks: !motion && !appearanceDraft && !zoomDraft && !cropDraft ? project.tracks : project.tracks.map((track) => track.clips.some((clip) => clip.id === motion?.clipId || clip.id === appearanceDraft?.clipId || clip.id === zoomDraft?.clipId || clip.id === cropDraft?.clipId) ? {
      ...track, clips: track.clips.map((clip) => {
        let next = clip.id === appearanceDraft?.clipId ? { ...clip, transform: appearanceDraft.transform } : clip;
        if (clip.id === cropDraft?.clipId) next = { ...next, crop: cropDraft.crop };
        if (clip.id === zoomDraft?.clipId) {
          next = { ...next };
          delete next.zoomRanges;
          if (zoomDraft.zoomRanges) next.zoomRanges = zoomDraft.zoomRanges;
        }
        if (motion && clip.id === motion.clipId) {
          next = { ...next, regionalAnimation: motion.animation };
          delete next.animations;
        }
        return next;
      }),
    } : track),
  }, [motion, appearanceDraft, zoomDraft, cropDraft, textDraft, captionPreview, project]);
  const selectedText = findTextClip(project, selectedClipId);
  useEffect(() => {
    if (regionalPreview && "kind" in regionalPreview.design && regionalPreview.clipId !== selectedClipId) {
      setRegionalPreview(null);
    }
  }, [regionalPreview, selectedClipId]);
  const regionalClip = regionalPreview ? findClip(project, regionalPreview.clipId) : undefined;
  const regionalAsset = regionalClip && project.assets.find((asset) => asset.id === regionalClip.clip.assetId);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const selectSavedClip = useCallback((clipId: string | null) => {
    setSelectedClipId(clipId);
    setSelectedZoomRangeId(null);
    setFocusEditRangeId(null);
    captionEditor.current?.clearSelection();
    if (clipId) {
      const current = projectRef.current;
      const track = [...current.tracks, ...current.textTracks].find((track) => track.clips.some((clip) => clip.id === clipId));
      setSelectedTrackId(track?.id ?? null);
    }
  }, []);
  const afterDirectEdit = useCallback((proceed: () => void) => {
    const editor = captionEditor.current?.dirty() ? captionEditor.current : propertyEditor.current;
    if (!editor?.dirty()) { proceed(); return; }
    // Timeline pointer capture can prevent blur. Finish before changing selection.
    void editor.finish().then(ok => {
      // finish resolves only after confirmation. React may still be rendering the cleared draft.
      if (ok) proceed();
    });
  }, []);
  const selectClip = useCallback((id: string | null) => afterDirectEdit(() => selectSavedClip(id)), [afterDirectEdit, selectSavedClip]);
  const [editMessage, setEditMessage] = useState<string | null>(null);
  const [editProblem, setEditProblem] = useState<{ context: ErrorContext; detail: string } | null>(null);
  const [commandWarnings, setCommandWarnings] = useState<NonNullable<CommandsResponse["warnings"]>>([]);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const operation = useRef<EditOperation>("edit");
  const showEditProblem = useCallback((code: string, detail: string, stage: ErrorContext["stage"],
    outcome: ErrorContext["outcome"], diagnosticId?: string) => {
    const context = safeErrorContext(code, stage, outcome, operation.current, diagnosticId);
    setEditMessage(null);
    setEditProblem({ context, detail });
    if (!findErrorDefinition(context)) {
      void recordUnknownEditError(config, context).then((result) => {
        if (!result.ok) setInboxError("This unknown error could not be recorded for development. Editing safety is unchanged. Check the engine connection, inbox capacity and local diagnostic storage.");
      });
    }
  }, [config]);
  const [propertyDraft, setPropertyDraft] = useState<PropertyDraftStatus>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(recoveredFromBackup ? "recovered" : "saved");
  const [backupNeedsSave, setBackupNeedsSave] = useState(recoveredFromBackup);
  const [importSaveStatus, setImportSaveStatus] = useState<"saving" | "unknown" | null>(null);
  const [failedSave, setFailedSave] = useState<{ plan: Plan; action: HistoryAction; project: Project } | null>(null);
  const pendingEdit = useRef<{ report: ReturnType<typeof animationAttempt>; plan: Plan; action: HistoryAction; project: Project; previousStatus: SaveStatus; directSave: boolean } | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [creatorMode, setCreatorMode] = useState<"design" | "experiment" | null>(null);
  const animationCreatorOpen = creatorMode !== null;
  const [creatorSelection, setCreatorSelection] = useState<CreatorClipSelection | undefined>();
  const [commandPhase, setCommandPhase] = useState<"idle" | "pending" | "checking" | "refreshing" | "unknown" | "reconciled">("idle");
  const commandAttempt = useRef<string | null>(null);
  const commandHistory = useRef(new CommandHistory());
  const historyAction = useRef<HistoryAction | null>(null);
  const [, setHistoryRevision] = useState(0);

  const completeCommand = useCallback((nextProject: Project, inverse: Command[]) => {
    pendingEdit.current?.report?.("applied");
    const plan = pendingEdit.current?.plan;
    if (plan?.ok && plan.selectClipId) {
      const track = [...nextProject.tracks, ...nextProject.textTracks].find((track) => track.clips.some((clip) => clip.id === plan.selectClipId));
      if (track) {
        captionEditor.current?.clearSelection();
        setSelectedClipId(plan.selectClipId);
        setSelectedTrackId(track.id);
      }
    }
    pendingEdit.current = null;
    setFailedSave(null);
    setBackupNeedsSave(false);
    if (historyAction.current) {
      const discarded = commandHistory.current.complete(historyAction.current, inverse);
      if (discarded.length) void forgetDialogueHistory(config, discarded);
    }
    historyAction.current = null;
    setHistoryRevision((revision) => revision + 1);
    setSelectedTrackId((trackId) => trackId && [...nextProject.tracks, ...nextProject.textTracks].some((track) => track.id === trackId) ? trackId : null);
    setSelectedClipId(id => id && [...nextProject.tracks, ...nextProject.textTracks]
      .some(track => track.clips.some(clip => clip.id === id)) ? id : null);
    setProject(nextProject);
  }, [config]);

  const failCommand = useCallback((code: string, message: string, stage: ErrorContext["stage"] = "status", diagnosticId?: string) => {
    const pending = pendingEdit.current;
    pending?.report?.("rejected");
    commandAttempt.current = null;
    historyAction.current = null;
    pendingEdit.current = null;
    setCommandPhase("idle");
    if (code === "SAVE_FAILED" || code === "SAVE_CLEANUP_FAILED") {
      setSaveStatus("error");
      // The active editor keeps the latest editable draft and owns its retry.
      setFailedSave(pending?.directSave ? null : pending);
    } else {
      setSaveStatus(pending?.previousStatus ?? "unknown");
    }
    showEditProblem(code, message, stage, "not-applied", diagnosticId);
  }, [showEditProblem]);

  useEffect(() => () => {
    clock.dispose();
    projectRequestId.current++;
  }, [clock]);

  // Re-check for missing source files when assets change and when the window regains focus.
  const mediaAssetsKey = JSON.stringify(project.assets.map((asset) =>
    [asset.id, asset.mediaMode, asset.sourcePath, asset.contentHash]));
  const refreshOffline = useCallback(async () => {
    const requestId = ++mediaRequestId.current;
    const projectId = projectRef.current.id;
    setRefreshingMedia(true);
    const result = await getMediaStatus(config);
    if (requestId !== mediaRequestId.current) return;
    setRefreshingMedia(false);
    if (!result.ok) {
      setMediaStatusError(previewProblem(result.code, `[${result.code}] ${result.message}`, "preview-status", "refresh", result.diagnosticId));
      return;
    }
    if (result.data.projectId !== projectId || projectRef.current.id !== projectId) {
      setMediaStatusError(previewProblem("PROJECT_CHANGED",
        "Media status belongs to a different project. Refresh after confirming the active project.", "preview-status", "refresh"));
      return;
    }
    setOffline(new Set(result.data.offline.map((o) => o.assetId)));
    setMediaStatusError(null);
  }, [config]);
  const refreshMediaAndProxies = useCallback(() => {
    void refreshOffline();
    const owner = previewJobGeneration.current;
    void proxyStatus.refresh().then((confirmed) => {
      if (confirmed && owner === previewJobGeneration.current) {
        previewJobUnconfirmedRef.current = false;
        setPreviewJobUnconfirmed(false);
      }
    });
  }, [proxyStatus.refresh, refreshOffline]);
  useEffect(() => {
    void refreshOffline();
    window.addEventListener("focus", refreshOffline);
    return () => {
      mediaRequestId.current++;
      window.removeEventListener("focus", refreshOffline);
    };
  }, [refreshOffline, mediaAssetsKey]);

  // The engine stays the single source of truth: send the batch, then adopt its project.
  const run = useCallback(
    async function execute(plan: Plan, action: HistoryAction = "record", options: { retryDuplicateOrder?: boolean; directSave?: boolean } = {}): Promise<boolean> {
      const { retryDuplicateOrder = true, directSave = false } = options;
      if (!directSave && (propertyEditor.current?.dirty() || captionEditor.current?.dirty())) {
        setEditMessage("Finish or correct the current edit before making another change.");
        return false;
      }
      if (!plan.ok) {
        setEditMessage(plan.message);
        return false;
      }
      if (commandAttempt.current) {
        setEditMessage("A previous edit is unresolved. Check its status before making another change.");
        return false;
      }
      clock.pause();
      operation.current = editOperation(plan.commands, action);
      setEditProblem(null);
      setEditMessage(null);
      setCommandWarnings([]);
      historyAction.current = action;
      const report = import.meta.env.DEV && action === "record" ? animationAttempt(clock, plan.commands[0]) : undefined;
      pendingEdit.current = { plan, action, project: projectRef.current, previousStatus: saveStatus, directSave, report };
      setFailedSave(null);
      const attemptId = crypto.randomUUID();
      commandAttempt.current = attemptId;
      setCommandPhase("pending");
      setSaveStatus("saving");
      const result = await sendCommands(config, plan.commands, undefined, attemptId);
      if (!result.ok) {
        if (result.outcome === "not-applied" && result.code !== "DUPLICATE_ORDER") {
          failCommand(result.code, result.message, "submit", result.diagnosticId);
          return false;
        }
        report?.("unconfirmed");
        setSaveStatus("unknown");
        showEditProblem(result.code, result.message, "submit", result.outcome ?? "unconfirmed", result.diagnosticId);
        const status = await getCommandOperation(config, attemptId);
        if (!status.ok) {
          setCommandPhase("unknown");
          showEditProblem(status.code, status.message, "status", "unconfirmed", status.diagnosticId);
          return false;
        }
        if (status.data.attemptId !== attemptId) {
          setCommandPhase("unknown");
          showEditProblem("OPERATION_UNKNOWN",
            "The engine returned status for a different edit attempt. This edit remains unconfirmed. Check status again or load the saved project for review.",
            "status", "unconfirmed");
          return false;
        }
        if (status.data.state === "failed") {
          if (retryDuplicateOrder && status.data.error.code === "DUPLICATE_ORDER" &&
            plan.commands.some((command) => command.type === "AddTrack")) {
            const refreshed = await getProject(config);
            if (!refreshed.ok) {
              failCommand("DUPLICATE_ORDER", `${diagnosticMessage(status.data.error)} Project refresh failed: [${refreshed.code}] ${refreshed.message}`);
              return false;
            }
            if (refreshed.data.project.id !== projectRef.current.id || refreshed.data.folder !== folder) {
              failCommand("DUPLICATE_ORDER", "The project changed while adding a track. Open or refresh the active project, then retry.");
              return false;
            }
            let nextOrder = refreshed.data.project.tracks.reduce((max, track) => Math.max(max, track.order + 1), 0);
            const commands = plan.commands.map((command) => {
              if (command.type !== "AddTrack") return command;
              return { ...command, track: { ...command.track, order: nextOrder++ } };
            });
            projectRef.current = refreshed.data.project;
            setProject(refreshed.data.project);
            commandAttempt.current = null;
            historyAction.current = null;
            setCommandPhase("idle");
            return execute({ ...plan, commands }, action, { retryDuplicateOrder: false });
          }
          failCommand(status.data.error.code, diagnosticMessage(status.data.error), "status", status.data.error.diagnosticId);
        } else if (status.data.state === "done") {
          if (status.data.response.project.id !== projectRef.current.id) {
            setCommandPhase("unknown");
            showEditProblem("PROJECT_CHANGED", "The completed edit belongs to a different project.", "status", "unconfirmed");
            return false;
          }
          commandAttempt.current = null;
          setCommandPhase("idle");
          setSaveStatus("saved");
          setEditMessage(null);
          setEditProblem(null);
          setCommandWarnings(status.data.response.warnings ?? []);
          completeCommand(status.data.response.project, status.data.response.inverse);
          return true;
        } else if (status.data.state === "pending") {
          setSaveStatus("saving");
          setCommandPhase("pending");
          setEditProblem(null);
          setEditMessage(null);
        } else {
          setCommandPhase("unknown");
          showEditProblem(status.data.error.code, diagnosticMessage(status.data.error), "status", "unconfirmed", status.data.error.diagnosticId);
        }
        return false;
      }
      commandAttempt.current = null;
      setCommandPhase("idle");
      setSaveStatus("saved");
      setEditMessage(null);
      setEditProblem(null);
      setCommandWarnings(result.data.warnings ?? []);
      completeCommand(result.data.project, result.data.inverse);
      return true;
    },
    [clock, completeCommand, config, failCommand, folder, saveStatus, showEditProblem],
  );

  const checkCommandStatus = useCallback(async () => {
    const attemptId = commandAttempt.current;
    if (!attemptId || commandPhase === "checking") return;
    const previousPhase = commandPhase;
    setCommandPhase("checking");
    const result = await getCommandOperation(config, attemptId);
    if (commandAttempt.current !== attemptId) return;
    if (!result.ok) {
      setSaveStatus("unknown");
      if (result.code === "OPERATION_UNKNOWN" || result.code === "PROJECT_CHANGED" || result.code === "NO_PROJECT") {
        setCommandPhase("unknown");
      } else {
        setCommandPhase(previousPhase === "pending" ? "unknown" : previousPhase);
      }
      showEditProblem(result.code, result.message, "status", "unconfirmed", result.diagnosticId);
      return;
    }
    if (result.data.attemptId !== attemptId) {
      setSaveStatus("unknown");
      setCommandPhase("unknown");
      showEditProblem("OPERATION_UNKNOWN",
        "The engine returned status for a different edit attempt. This edit remains unconfirmed. Check status again or load the saved project for review.",
        "status", "unconfirmed");
      return;
    }
    if (result.data.state === "pending") {
      setSaveStatus("saving");
      setCommandPhase("pending");
      setEditProblem(null);
      setEditMessage(null);
    } else if (result.data.state === "done") {
      if (result.data.response.project.id !== projectRef.current.id) {
        setSaveStatus("unknown");
        setCommandPhase("unknown");
        showEditProblem("PROJECT_CHANGED", "The completed edit belongs to a different project.", "status", "unconfirmed");
        return;
      }
      commandAttempt.current = null;
      setCommandPhase("idle");
      setSaveStatus("saved");
      setEditMessage(null);
      setEditProblem(null);
      setCommandWarnings(result.data.response.warnings ?? []);
      completeCommand(result.data.response.project, result.data.response.inverse);
    } else if (result.data.state === "failed") {
      failCommand(result.data.error.code, diagnosticMessage(result.data.error), "status", result.data.error.diagnosticId);
    } else {
      setSaveStatus("unknown");
      setCommandPhase("unknown");
      showEditProblem(result.data.error.code, diagnosticMessage(result.data.error), "status", "unconfirmed", result.data.error.diagnosticId);
    }
  }, [commandPhase, completeCommand, config, failCommand, showEditProblem]);

  const reconcileCommand = useCallback(async () => {
    if (commandPhase !== "unknown" || !commandAttempt.current) return;
    const attemptId = commandAttempt.current;
    setCommandPhase("refreshing");
    const result = await getProject(config);
    if (commandAttempt.current !== attemptId) return;
    if (!result.ok) {
      setCommandPhase("unknown");
      showEditProblem(result.code, result.message, "refresh", "unconfirmed", result.diagnosticId);
      return;
    }
    if (result.data.project.id !== projectRef.current.id || result.data.folder !== folder) {
      setCommandPhase("unknown");
      showEditProblem("PROJECT_CHANGED", "A different project is open. This editor was not replaced.", "refresh", "unconfirmed");
      return;
    }
    commandHistory.current.clear();
    historyAction.current = null;
    setHistoryRevision((revision) => revision + 1);
    setProject(result.data.project);
    setBackupNeedsSave(result.data.recoveredFromBackup);
    pendingEdit.current = null;
    setFailedSave(null);
    setCommandPhase("reconciled");
    setEditMessage(null);
    setEditProblem(null);
  }, [commandPhase, config, folder, showEditProblem]);

  const allowCommandsAfterReconciliation = useCallback(() => {
    if (commandPhase !== "reconciled") return;
    commandAttempt.current = null;
    historyAction.current = null;
    setCommandPhase("idle");
    setSaveStatus(backupNeedsSave ? "recovered" : "saved");
    setEditMessage(null);
    setEditProblem(null);
  }, [backupNeedsSave, commandPhase]);

  const placeAsset = useCallback((asset: Asset, timelineStart: number, trackId: string | null) => {
    const plan = planAddToTimeline(projectRef.current, asset, undefined, timelineStart, trackId);
    if (!plan.ok) {
      void run(plan);
      return;
    }
    const destinationTrackId = plan.commands.find((command) => command.type === "AddClip")?.trackId;
    void run(plan).then((ok) => {
      if (ok && destinationTrackId) setSelectedTrackId(destinationTrackId);
    });
  }, [run]);
  const addToTimeline = useCallback((asset: Asset) => {
    placeAsset(asset, clock.frame, selectedTrackId);
  }, [clock, placeAsset, selectedTrackId]);
  const dropAsset = useCallback((assetId: string, timelineStart: number, trackId: string | null) => {
    const asset = projectRef.current.assets.find((candidate) => candidate.id === assetId);
    if (!asset || offline.has(assetId)) {
      setEditMessage(asset ? "This asset is offline. Restore its source before adding it." : "The dragged asset is no longer in this project.");
      return;
    }
    placeAsset(asset, timelineStart, trackId);
  }, [offline, placeAsset]);
  const addVisualTrack = useCallback(() => void run(planAddVisualTrack(projectRef.current)), [run]);
  const addAudioTrack = useCallback(() => void run(planAddAudioTrack(projectRef.current)), [run]);
  const removeAsset = useCallback((assetId: string) => void run(planRemoveAsset(projectRef.current, assetId)), [run]);
  const relinkAsset = useCallback((assetId: string, sourcePath: string) => {
    void run({ ok: true, commands: [{ type: "RelinkAsset", assetId, sourcePath }] }).then((ok) => {
      if (ok) refreshMediaAndProxies();
    });
  }, [run, refreshMediaAndProxies]);
  const removeTrack = useCallback((trackId: string, confirmed?: Project) =>
    void run(planRemoveTrack(projectRef.current, trackId, confirmed)), [run]);
  const renameTrack = useCallback((trackId: string, name: string) =>
    void run({ ok: true, commands: [{ type: "SetTrackName", trackId, name }] }), [run]);
  const lockTrack = useCallback((trackId: string, locked: boolean) =>
    void run({ ok: true, commands: [{ type: "SetTrackLocked", trackId, locked }] }), [run]);
  const reorderVisualTrack = useCallback((trackId: string, direction: -1 | 1) =>
    void run(planReorderVisualTrack(projectRef.current, trackId, direction)), [run]);
  const toggleTrackMuted = useCallback((trackId: string, muted: boolean) =>
    void run(planSetTrackMuted(projectRef.current, trackId, muted)), [run]);
  const trimClip = useCallback((clipId: string, sourceIn: number, sourceOut: number) =>
    void run(planTrim(projectRef.current, clipId, sourceIn, sourceOut)), [run]);
  const transformClip = useCallback((clipId: string, transform?: Transform) =>
    void run({ ok: true, commands: [{ type: "SetClipTransform", clipId, ...(transform ? { transform } : {}) }] })
      .finally(() => setAppearanceDraft((draft) => draft?.clipId === clipId ? null : draft)), [run]);
  const previewAppearance = useCallback((clipId: string, transform: Transform | null) =>
    setAppearanceDraft(transform ? { clipId, transform } : (draft) => draft?.clipId === clipId ? null : draft), []);
  const canvasDraft = useCallback((clipId: string, transform: Transform | null) => {
    setCanvasLive(Boolean(transform));
    previewAppearance(clipId, transform);
  }, [previewAppearance]);
  const canvasCommit = useCallback((clipId: string, transform: Transform) =>
    void run({ ok: true, commands: [{ type: "SetClipTransform", clipId, transform }] }).finally(() => {
      setAppearanceDraft((draft) => draft?.clipId === clipId ? null : draft);
      setCanvasLive(false);
    }), [run]);
  const saveNumericCrop = (clipId: string, crop?: ClipCrop) =>
    run({ ok: true, commands: [{ type: "SetClipCrop", clipId, ...(crop ? { crop } : {}) }] },
      "record", { directSave: true });
  const cropControls = {
    active: cropActive, mode: cropMode, draft: cropDraft, offline,
    onActive: (active: boolean) => {
      clock.pause();
      if (active) { setAppearanceDraft(null); setCanvasLive(false); }
      setCropActive(active);
    },
    onMode: (mode: CropMode) => { clock.pause(); setCropMode(mode); },
    onDraft: (clipId: string, crop: ClipCrop | null) => {
      clock.pause();
      setCropDraft(crop ? { clipId, crop } : (draft) => draft?.clipId === clipId ? null : draft);
    },
    onCommit: (clipId: string, crop?: ClipCrop) => {
      const saved = projectRef.current.tracks.flatMap((track) => track.clips).find((clip) => clip.id === clipId)?.crop;
      const sides = ["left", "top", "right", "bottom"] as const;
      if (sides.every((side) => Math.abs((saved?.[side] ?? 0) - (crop?.[side] ?? 0)) < 1e-8) && Boolean(saved) === Boolean(crop)) {
        setCropDraft((draft) => draft?.clipId === clipId ? null : draft); return;
      }
      void run({ ok: true, commands: [{ type: "SetClipCrop", clipId, ...(crop ? { crop } : {}) }] })
        .finally(() => setCropDraft((draft) => draft?.clipId === clipId ? null : draft));
    },
  };
  const layerClip = useCallback((clipId: string, action: LayerAction) =>
    void run(planLayerClip(projectRef.current, clipId, action)), [run]);
  const speedClip = useCallback((clipId: string, speed: number) =>
    void run({ ok: true, commands: [{ type: "SetClipSpeed", clipId, speed }] }), [run]);
  const volumeClip = useCallback((clipId: string, volume?: number) =>
    void run({ ok: true, commands: [{ type: "SetClipVolume", clipId, ...(volume !== undefined ? { volume } : {}) }] }), [run]);
  const animateClip = useCallback((clipId: string, animations?: ClipAnimations, regionalAnimation?: RegionalAnimation) => {
    void run({ ok: true, commands: [{ type: "SetClipAnimations", clipId, ...(animations ? { animations } : {}),
      ...(regionalAnimation ? { regionalAnimation } : {}) }] }).then((ok) => {
      if (ok) setRegionalPreview((current) => current?.clipId === clipId ? null : current);
    });
  }, [run]);
  const zoomClip = useCallback((clipId: string, zoomRanges?: ClipZoom[]) =>
    void run({ ok: true, commands: [{ type: "SetClipZoomRanges", clipId, ...(zoomRanges ? { zoomRanges } : {}) }] })
      .finally(() => setZoomDraft((draft) => draft?.clipId === clipId ? null : draft)), [run]);
  const previewZoom = useCallback((clipId: string, zoomRanges: ClipZoom[] | null | undefined) =>
    setZoomDraft(zoomRanges !== undefined ? { clipId, zoomRanges } : (draft) => draft?.clipId === clipId ? null : draft), []);
  const selectZoomRange = useCallback((clipId: string, rangeId: string) => {
    if (selectedClipId !== clipId) selectClip(clipId);
    setSelectedZoomRangeId(rangeId);
    setFocusEditRangeId(null);
  }, [selectedClipId, selectClip]);
  const updateZoomFocus = useCallback((clipId: string, rangeId: string, focus: { x: number; y: number }) => {
    const clip = findClip(projectRef.current, clipId)?.clip;
    if (!clip) { setEditMessage("That clip is no longer available. Select it again and retry."); return; }
    const ranges = clip.zoomRanges?.map((range) => range.id === rangeId ? { ...range, focus } : range);
    if (!ranges?.some((range) => range.id === rangeId)) {
      setEditMessage("That zoom range is no longer available. Select it again and retry.");
      return;
    }
    zoomClip(clipId, ranges);
  }, [zoomClip]);
  const moveClip = useCallback((clipId: string, timelineStart: number, trackId: string) =>
    void run(planMove(projectRef.current, clipId, timelineStart, trackId)), [run]);
  const undo = useCallback(() => {
    const commands = commandHistory.current.peekUndo();
    if (commands) void run({ ok: true, commands }, "undo");
  }, [run]);
  const redo = useCallback(() => {
    const commands = commandHistory.current.peekRedo();
    if (commands) void run({ ok: true, commands }, "redo");
  }, [run]);
  const split = useCallback(
    () => void run(findTextClip(projectRef.current, selectedClipId) && selectedClipId
      ? planSplitText(projectRef.current, selectedClipId, clock.frame) : planSplit(projectRef.current, clock.frame, selectedClipId)),
    [run, clock, selectedClipId],
  );
  const remove = useCallback(() => {
    if (captionEditor.current?.deleteSelection()) return;
    const plan: Plan = findTextClip(projectRef.current, selectedClipId) && selectedClipId
      ? { ok: true, commands: [{ type: "RemoveTextClip", clipId: selectedClipId }] } : planDelete(projectRef.current, selectedClipId);
    void run(plan).then((ok) => ok && setSelectedClipId(null));
  }, [run, selectedClipId]);
  const splitAudio = useCallback(
    () => void run(planSplitAudio(projectRef.current, selectedClipId)),
    [run, selectedClipId],
  );

  const copyClip = useCallback((clipId: string | null) => {
    if (commandAttempt.current || !importEnabled) {
      setEditMessage("Resolve the pending operation before copying a clip.");
      return;
    }
    const text = copyTextClip(projectRef.current, clipId);
    if (text) {
      setCopiedText(text); setCopiedClip(null);
      setEditMessage("Text copied. Move the playhead, then paste.");
      return;
    }
    const result = copyTimelineClip(projectRef.current, clipId);
    if (!result.ok) { setEditMessage(result.message); return; }
    setCopiedClip(result.copied);
    setCopiedText(null);
    setEditMessage("Clip copied. Move the playhead, then paste.");
  }, [importEnabled]);

  const pasteClip = useCallback(() => {
    if (commandAttempt.current || !importEnabled) {
      setEditMessage("Resolve the pending operation before pasting a clip.");
      return;
    }
    clock.pause();
    const frame = clock.frame;
    const plan = copiedText ? planPasteText(projectRef.current, copiedText, frame, false, undefined, selectedTrackId)
      : planPasteClip(projectRef.current, copiedClip, frame, false, undefined, selectedTrackId);
    const copied = copiedText ?? copiedClip;
    if (!plan.ok && "conflict" in plan && copied) {
      setPasteConflict({ copied, frame, targetId: pasteDestinationId(selectedTrackId, copied.trackId) });
      return;
    }
    void run(plan);
  }, [clock, copiedClip, copiedText, importEnabled, run, selectedTrackId]);

  const pasteOnNewTrack = () => {
    if (!pasteConflict) return;
    const { copied, frame, targetId } = pasteConflict;
    setPasteConflict(null);
    if (!importEnabled) { setEditMessage("Resolve the pending operation before pasting a clip."); return; }
    void run("kind" in copied ? planPasteText(projectRef.current, copied, frame, true, undefined, targetId)
      : planPasteClip(projectRef.current, copied, frame, true, undefined, targetId));
  };
  const textCommands = useCallback((commands: Command[]) => {
    const added = commands.find((command) => command.type === "AddTextClip");
    return run({ ok: true, commands, ...(added ? { selectClipId: added.clip.id } : {}) });
  }, [run]);
  const applyText = useCallback((trackId: string, clip: TextClip) =>
    run({ ok: true, commands: [{ type: "SetTextClip", trackId, clip }] }, "record", { directSave: true }), [run]);

  const [upperWidth, setUpperWidth] = useState<number | null>(null);
  const [availableHeight, setAvailableHeight] = useState(0);
  const mode = workspaceMode(upperWidth, availableHeight);
  const standard = mode === "standard";
  const overlay = mode === "portrait";
  const [desktop, setDesktop] = useState({ Assets: true, Properties: true });
  type Panel = Side | "Assistant";
  const [panels, setPanels] = useState<Record<"compact" | "portrait", Panel | null>>({ compact: "Assets", portrait: null });
  const activePanel = mode === "standard" ? null : browseText ? "Assets" : panels[mode];
  function inspectEntry() {
    if (standard) setDesktop(prev => ({ ...prev, Properties: true }));
    else {
      setBrowseText(false);
      setPanels(prev => ({ ...prev, [mode]: "Properties" }));
    }
  }
  const [opacity, setOpacity] = useState(() => readOpacity(localStorage));
  useEffect(() => {
    try { localStorage.setItem(opacityKey, JSON.stringify(opacity)); } catch { /* Session only. */ }
  }, [opacity]);
  const togglePanel = useCallback((side: Panel) => {
    if (browseText && (side === "Assets" || mode !== "standard")) {
      setBrowseText(false);
      if (mode === "standard") setDesktop(prev => ({ ...prev, Assets: true }));
      else setPanels(prev => ({ ...prev, [mode]: side }));
      return;
    }
    if (mode === "standard") {
      if (side !== "Assistant") setDesktop(prev => ({ ...prev, [side]: !prev[side] }));
    } else setPanels(prev => ({ ...prev, [mode]: prev[mode] === side ? null : side }));
  }, [mode, browseText]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (exportOpen || pasteConflict || document.querySelector("dialog[open]") || e.defaultPrevented) return;
      if (e.target instanceof HTMLElement && e.target.isContentEditable) return;
      const action = resolveShortcut(e, (e.target as HTMLElement).tagName);
      if (action === "deselect" && overlay && activePanel && !cropActive && !canvasTextEditing &&
        !propertyEditor.current?.dirty() && !captionEditor.current?.dirty() && !document.querySelector('[role="menu"]')) {
        e.preventDefault();
        if (browseText) {
          setBrowseText(false);
          setPanels(prev => ({ ...prev, portrait: null }));
        } else togglePanel(activePanel);
        (document.getElementById(`toggle-${activePanel}`) ?? document.querySelector<HTMLButtonElement>(".shell-menu"))?.focus();
        return;
      }
      if (action === "copy" && window.getSelection()?.toString()) return;
      if (action === "copy" || action === "paste") {
        e.preventDefault();
        if (e.repeat) return;
        if (action === "copy") copyClip(selectedClipId);
        else pasteClip();
      } else if (action === "toggle-play") {
        e.preventDefault();
        clock.toggle();
      } else if (action === "previous-frame" || action === "next-frame") {
        e.preventDefault();
        clock.stepFrame(action === "previous-frame" ? -1 : 1);
      } else if (action === "undo") {
        e.preventDefault();
        undo();
      } else if (action === "redo") {
        e.preventDefault();
        redo();
      } else if (action === "split") split();
      else if (action === "delete") remove();
      else if (action === "deselect") selectClip(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clock, split, remove, undo, redo, exportOpen, pasteConflict, copyClip, pasteClip, selectedClipId, selectClip,
    overlay, activePanel, cropActive, canvasTextEditing, togglePanel, browseText]);

  const [sizes, setSizes] = useState<PaneSizes>(() => loadSizes(localStorage));
  // Only explicit splitter changes belong in the saved layout.

  const workspace = useRef<HTMLDivElement>(null);
  const timelineHeight = fitTimelineHeight(sizes.timelineHeight, availableHeight, false);
  useEffect(() => {
    if (!workspace.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) {
        setUpperWidth(entry.contentRect.width);
        setAvailableHeight(entry.contentRect.height);
      }
    });
    observer.observe(workspace.current);
    return () => observer.disconnect();
  }, []);
  const fitted = upperWidth === null ? sizes : fitPaneWidths(sizes, upperWidth);
  const dragStart = useRef<PaneSizes>(sizes);
  const timelineDragMoved = useRef(false);

  useEffect(() => saveSizes(localStorage, sizes), [sizes]);

  const beginDrag = useCallback(() => {
    dragStart.current = { ...sizes, ...fitted, timelineHeight };
  }, [sizes, fitted, timelineHeight]);

  const setNumeric = (key: "assetsWidth" | "assistantWidth" | "propertiesWidth" | "timelineHeight", value: number) => {

    setSizes((s) => ({ ...s, [key]: clampSize(key, value) }));
  };

  const { assetsWidth, assistantWidth, propertiesWidth } = fitted;
  const assistantOpen = standard ? sizes.assistantOpen : activePanel === "Assistant";
  const assetsOpen = standard ? desktop.Assets || browseText : activePanel === "Assets";
  const propertiesOpen = standard ? desktop.Properties : activePanel === "Properties";
  const columns = standard ? [
    assetsOpen && `${assetsWidth}px 6px`, "minmax(200px, 1fr)",
    propertiesOpen && `6px ${propertiesWidth}px`, assistantOpen && `6px ${assistantWidth}px`,
  ].filter(Boolean).join(" ") : !overlay && activePanel ? "minmax(0, 1fr) clamp(260px, 33%, 360px)" : "minmax(0, 1fr)";
  const panelButton = (side: Side, open: boolean) =>
    <button id={`toggle-${side}`} aria-expanded={open} aria-controls={`workspace-${side}`}
      data-hint={`${open ? "Hide" : "Show"} ${side}`} onClick={() => togglePanel(side)}>{side}</button>;
  const canUndo = commandHistory.current.canUndo;
  const canRedo = commandHistory.current.canRedo;
  const captionStatus = !captionDraft ? null : captionDraft.problem || captionDraft.failed ? "invalid" : "editing";
  const activeStatus = captionStatus ?? directStatus;
  const exportReason = activeStatus === "invalid" ? "Finish or correct the current edit before exporting." : exportDisabledReason(project, offline);
  const commandLocked = commandPhase !== "idle";
  function reviewSubtitle(id: string | File, trackId?: string) {
    const source = typeof id === "string" ? project.subtitleSources?.find(item => item.id === id) : id;
    if (trackId !== undefined && !project.textTracks.some(track => track.id === trackId && !track.locked)) {
      setEditMessage("Drop the SRT on an unlocked Text track or the ruler for new tracks.");
      return;
    }
    clock.pause();
    if (!source || propertyEditor.current?.dirty() || !captionEditor.current?.openSubtitle(source, trackId)) {
      setEditMessage("Finish the current edit before reviewing this subtitle.");
    } else setEditMessage(null);
  }
  const projectStatus = importSaveStatus ?? saveStatus;
  // Keep a valid draft focused until click so blur cannot disable the requested action mid-click.
  const keepEditFocus = (event: React.MouseEvent) => { if (activeStatus === "editing") event.preventDefault(); };
  const draftStatus = activeStatus ?? propertyDraft;
  const draftLabel = draftStatus === "invalid" ? "Change not applied"
    : captionStatus ? "Editing caption"
    : !directStatus ? "Editing properties"
    : selectedText ? "Editing text" : "Editing crop";

  return (
    <ErrorHelpProvider health={health}><div className="editor">
      <ApplicationHeader health={health}
        navigation={<button onMouseDown={keepEditFocus} onClick={() => afterDirectEdit(leaveProject)} disabled={commandLocked || activeStatus === "invalid"} title={activeStatus === "invalid" ? "Finish or correct the current edit first" : commandLocked ? "Resolve the pending edit before leaving this project" : undefined}>← Projects</button>}
        identity={<>
          <strong title={project.name}>{project.name}</strong>
        <span className={projectStatus === "error" || (projectStatus === "saved" && draftStatus === "invalid") ? "error" : "muted"}
          title={folder} role="status">{projectStatus === "saved" && draftStatus ? draftLabel : saveLabel(projectStatus)}</span>
        </>}
        primary={<div className="history-buttons">
        <button aria-label="Undo" onClick={undo} disabled={!canUndo || commandLocked} data-hint={commandLocked ? "Resolve the pending edit before using Undo" : !canUndo ? "No confirmed edit to undo" : "Undo the last timeline edit (Ctrl+Z)"}><Undo2 size={17} aria-hidden="true" /></button>
        <button aria-label="Redo" onClick={redo} disabled={!canRedo || commandLocked} data-hint={commandLocked ? "Resolve the pending edit before using Redo" : !canRedo ? "No undone edit to redo" : "Redo the last undone edit (Ctrl+Y)"}><Redo2 size={17} aria-hidden="true" /></button>
        </div>}
        output={
        <TooltipButton label="Export" description="Export the timeline to MP4. Audio-only timelines use a black picture."
          onMouseDown={keepEditFocus} onClick={() => afterDirectEdit(() => setExportOpen(true))} disabled={exportReason !== null || commandLocked}
          disabledReason={commandLocked ? "Resolve the pending edit before exporting" : exportReason ?? ""}>
          Export
        </TooltipButton>
        }
        commands={[
          { id: "refresh", group: "Tools", title: "Refresh offline media and proxy status from the engine",
            label: refreshingMedia || proxyStatus.refreshing ? "Refreshing status..." : "Refresh status",
            disabled: refreshingMedia || proxyStatus.refreshing, run: refreshMediaAndProxies },
          { id: "animation", group: "Tools", label: "Motion Lab", run: () => {
              const found = import.meta.env.DEV && developerTools.enabled && selectedClipId
                ? findClip(projectRef.current, selectedClipId) : undefined;
              const asset = found && projectRef.current.assets.find((item) => item.id === found.clip.assetId);
              setCreatorSelection(found && found.track.kind !== "audio" && asset && asset.kind !== "audio"
                ? { config, project: projectRef.current, clip: found.clip, asset, frame: clock.frame, offline: offline.has(asset.id) }
                : undefined);
              setCreatorMode("design");
          } },
          { id: "text-browser", group: "View", label: "Text & Subtitles", run: () => setBrowseText(true) },
          { id: "Assistant", group: "View", label: assistantOpen ? "Hide assistant" : "Show assistant",
            run: () => standard ? setSizes(s => ({ ...s, assistantOpen: !s.assistantOpen })) : togglePanel("Assistant") },
          { id: "reset", group: "View", label: "Reset layout", run: () => {
              setSizes({ ...DEFAULT_SIZES, assistantOpen: sizes.assistantOpen });
              setDesktop({ Assets: true, Properties: true });
              setPanels({ compact: "Assets", portrait: null });
              setOpacity(defaultOpacity);
              setBrowseText(false);
          } },
        ]}
      />
      {warnings?.map((warning) => warning.code === "PROJECT_MIGRATED"
        ? !migrationDismissed && (
          <div key={warning.code} role="status" className="recovery-notice">
            <strong>Project format information: {project.name}</strong>
            <p>{warning.message}</p>
            <button onClick={() => setMigrationDismissed(true)}>Dismiss migration notice</button>
          </div>
        )
        : <p key={warning.code} role="status" className="error">[{warning.code}] {warning.message}</p>)}
      {commandWarnings.map((warning, index) => (
        <div key={`${warning.code}-${index}`} role="status" className="recovery-notice">
          <strong>Background task warning</strong>
          <p>[{warning.code}] {warning.message}</p>
        </div>
      ))}
      {recoveredFromBackup && (
        <div className="recovery-notice" role="status">
          <strong>Recovered from backup</strong>
          <p>The main project file was missing or invalid. The last usable backup was loaded; some recent edits may be absent. Review the timeline before continuing.</p>
          <p>{backupNeedsSave
            ? "The recovered project has not been saved to the main file yet. Your next successful edit or import will autosave it; closing now leaves the existing files unchanged."
            : "The recovered project has now been autosaved to the main file."}</p>
        </div>
      )}
      {failedSave && failedSave.project === project && !directStatus && (
        <div className="recovery-notice">
          <button disabled={commandLocked || !importEnabled || importSaveStatus !== null} onClick={() => void run(failedSave.plan, failedSave.action)}>Retry edit</button>
          <p>Retry submits the same edit once more. It is only available after the engine confirms that the save failed without applying it.</p>
        </div>
      )}
      {editProblem && <EditErrorNotice {...editProblem} />}
      {commandLocked && (
        <div role="status" className={commandPhase === "pending" ? "muted" : "error"}>
          <p>{commandPhase === "reconciled"
            ? "The saved project is now displayed. Check whether your last edit appears as expected. Undo/Redo history was cleared because the original edit result could not be confirmed."
            : commandPhase === "pending"
              ? "Saving your edit. Please wait; editing is briefly paused to avoid sending it twice."
              : "Editing is paused while we verify your last edit. Do not apply it again."}</p>
          {(commandPhase === "pending" || commandPhase === "unknown" || commandPhase === "checking") && (
            <button onClick={() => void checkCommandStatus()} disabled={commandPhase === "checking"}>
              {commandPhase === "checking" ? "Checking whether edit saved..." : "Check whether edit saved"}
            </button>
          )}
          {commandPhase === "refreshing" && <p>Loading the saved project for you to review. No edit is being sent again.</p>}
          {commandPhase === "unknown" && (
            <>
              <p>If the receipt cannot be recovered, load the saved project and inspect the timeline. This clears Undo/Redo and requires your review before editing can resume.</p>
              <button onClick={() => void reconcileCommand()}>Load saved project for review</button>
            </>
          )}
          {commandPhase === "reconciled" && (
            <button onClick={allowCommandsAfterReconciliation}>I reviewed my last edit - continue editing</button>
          )}
        </div>
      )}
      {inboxError && <p role="alert" className="error">{inboxError}</p>}
      {developerTools.error && <p role="alert" className="error">{developerTools.error}</p>}
      {proxyStatus.error && (
        <div>
          <RecoveryErrorNotice config={config} problem={proxyStatus.problem ??
            previewProblem("PREVIEW_STATUS_FAILED", proxyStatus.error, "preview-status", "status")} />
          <button onClick={() => void proxyStatus.refresh()} disabled={proxyStatus.refreshing}>
            {proxyStatus.refreshing ? "Refreshing proxy status..." : "Refresh proxy status"}
          </button>
        </div>
      )}
      {previewJobError && <div>
        <RecoveryErrorNotice config={config} problem={previewJobError} />
        <button onClick={refreshMediaAndProxies} disabled={refreshingMedia || proxyStatus.refreshing}>Refresh preview status</button>
      </div>}
      {previewJobBusy && <p role="status">Updating preview preparation... Original-source editing remains available.</p>}
      {previewJobUnconfirmed && <p role="status">New preview preparation and cancellation requests are paused until preview status can be refreshed. Timeline editing is not paused by this check.</p>}
      {projectRefreshError && (
        <p role="alert" className="error">
          Project refresh: {projectRefreshError}{" "}
          <button onClick={() => void refreshProject()} disabled={refreshingProject}>
            {refreshingProject ? "Refreshing project..." : "Refresh project"}
          </button>
        </p>
      )}
      {mediaStatusError && (
        <div>
          <RecoveryErrorNotice config={config} problem={mediaStatusError} />
          <button onClick={() => void refreshOffline()} disabled={refreshingMedia}>
            {refreshingMedia ? "Refreshing media status..." : "Refresh media status"}
          </button>
        </div>
      )}

      <div ref={workspace} className={`workspace${developerTools.enabled && developerToolsOpen ? " developer-tools-open" : ""}`}>
        <div className={`upper workspace-${mode}`} style={{ gridTemplateColumns: columns }}>
          <WorkspacePanel side="Assets" open={assetsOpen} overlay={overlay} opacity={opacity.Assets}
            change={Assets => setOpacity(prev => ({ ...prev, Assets }))}>
          <div className="text-browser" ref={setTextBrowser} hidden={!browseText} />
          <div className="asset-browser" hidden={browseText}>
          <AssetsPane
            subtitleTools={blocked => <SubtitleAssets key={project.id} config={config} project={project}
              disabled={blocked || !!activeStatus || !!importSaveStatus} review={reviewSubtitle}
              apply={commands => run({ ok: true, commands })} />}
            config={config}
            project={project}
            projectFolder={folder}
            proxyStates={proxyStates}
            offline={offline}
            onProject={setProject}
            onImportSaved={() => {
              setBackupNeedsSave(false);
              setFailedSave(null);
              if (!commandAttempt.current) setSaveStatus("saved");
            }}
            onSaveStatusChange={setImportSaveStatus}
            onPreviewJob={(assetId, action) => void previewJob(assetId, action)}
            previewJobBusy={previewJobBusy || previewJobUnconfirmed}
            onAddToTimeline={addToTimeline}
            onRemoveAsset={removeAsset}
            onRelinkAsset={relinkAsset}
            onAssetDragStart={() => clock.pause()}
            enabled={importEnabled && !commandLocked}
            mutationsDisabled={commandLocked}
            disabledReason={commandLocked ? "Resolve the pending edit using the recovery controls before importing or changing assets."
              : !importEnabled ? "Asset changes are paused while this project is closing." : undefined}
          />
          </div>
          </WorkspacePanel>
          {standard && assetsOpen && <Splitter
            orientation="vertical"
            label="Resize assets pane"
            onDragStart={beginDrag}
            onDrag={(d) => setNumeric("assetsWidth", dragStart.current.assetsWidth + d)}
            onNudge={(d) => setNumeric("assetsWidth", assetsWidth + d)}
          />}
          <section className="pane preview-pane" aria-label="Preview">
            <div className="panel-switches">
              {mode !== "compact" && panelButton("Assets", assetsOpen && !browseText)}
              <h2>Preview</h2>
              {mode !== "compact" && panelButton("Properties", propertiesOpen)}
              {mode === "compact" && !activePanel && <div className="compact-switches">
                {panelButton("Assets", false)}{panelButton("Properties", false)}
              </div>}
            </div>
            <label className="canvas-aspect">Canvas aspect ratio
              <select aria-label="Canvas aspect ratio" disabled={commandLocked || !importEnabled || canvasLive}
                data-hint="Changes the project canvas and export shape. Existing clips refit without changing their saved edits."
                value={CANVAS_ASPECT_PRESETS.find((preset) =>
                  project.settings.width * preset.height === project.settings.height * preset.width)?.label ?? "custom"}
                onChange={(event) => {
                  const preset = CANVAS_ASPECT_PRESETS.find((item) => item.label === event.target.value);
                  if (!preset) return;
                  const size = canvasSizeForAspect(project.settings, preset);
                  if (size.width === project.settings.width && size.height === project.settings.height) return;
                  void run({ ok: true, commands: [{ type: "SetProjectCanvas", ...size }] });
                }}>
                <option value="custom" disabled>Custom</option>
                {CANVAS_ASPECT_PRESETS.map((preset) => <option key={preset.label} value={preset.label}>{preset.label}</option>)}
              </select>
              <span>{project.settings.width} x {project.settings.height}</span>
            </label>
            {regionalPreview && <div role="status">
              Temporary regional preview: {regionalPreview.design.name}
              {regionalAsset ? ` on ${regionalAsset.name}` : " (clip no longer exists)"}.
              The project and export are unchanged.
              {!("kind" in regionalPreview.design) && regionalClip && Math.round(clipDuration(regionalClip.clip) / 6) < 2 &&
                " The clip is too short to show one-sixth animations."}
              <button type="button" onClick={() => setRegionalPreview(null)}>Clear regional preview</button>
            </div>}
            <Preview config={config} project={previewProject} folder={folder} clock={clock} experiments={previewExperiments}
              regionalPreview={regionalPreview} diagnosticsTarget={diagnosticsTarget} proxyStates={proxyStates} offline={offline}
              textControls={{ selectedClipId, onSelect: selectClip, disabled: commandLocked || !importEnabled || Boolean(directStatus),
                onEditingChange: setCanvasTextEditing,
                onCommit: (clip) => {
                  const item = findTextClip(projectRef.current, clip.id);
                  if (!item) { setEditMessage("That text clip is no longer available. Select an existing text clip and retry."); return; }
                  void run({ ok: true, commands: [{ type: "SetTextClip", trackId: item.track.id, clip }] });
                } }}
              onRefreshStatus={refreshMediaAndProxies} refreshingStatus={refreshingMedia || proxyStatus.refreshing}
              onPreviewJob={(assetId, action) => void previewJob(assetId, action)} previewJobBusy={previewJobBusy || previewJobUnconfirmed || commandLocked}
              canvas={{
                cropControls,
                focusEditRangeId,
                onFocusPoint: updateZoomFocus,
                selectedClipId, onSelect: selectClip, onDraft: canvasDraft, onCommit: canvasCommit, onLayer: layerClip,
                disabledReason: commandLocked ? "Resolve the pending edit before changing the canvas."
                  : !selectedText && directStatus ? "Finish or cancel the numeric crop before using the canvas."
                  : !importEnabled ? "Canvas editing is disabled while this project is closing." : undefined,
              }} />
          </section>
          {mode === "compact" && activePanel && <div className="compact-switches panel-switches">
            {panelButton("Assets", assetsOpen && !browseText)}{panelButton("Properties", propertiesOpen)}
            <button aria-label="Collapse side panel" data-hint="Collapse side panel" onClick={() => {
              setBrowseText(false);
              setPanels(prev => ({ ...prev, compact: null }));
            }}>×</button>
          </div>}
          {standard && propertiesOpen && <Splitter
            orientation="vertical" label="Resize properties pane" onDragStart={beginDrag}
            onDrag={(d) => setNumeric("propertiesWidth", dragStart.current.propertiesWidth - d)}
            onNudge={(d) => setNumeric("propertiesWidth", propertiesWidth - d)}
          />}
          <WorkspacePanel side="Properties" open={propertiesOpen} overlay={overlay} opacity={opacity.Properties}
            change={Properties => setOpacity(prev => ({ ...prev, Properties }))}>
          <aside aria-label="Properties" className="properties-host">
            <div ref={setTextInspector} className="text-inspector" />
          {cueSelected ? null : selectedText ? <TextProperties ref={propertyEditor} onStatus={setDirectStatus} key={selectedText.clip.id} project={project} track={selectedText.track} clip={selectedText.clip}
            disabled={(commandLocked && !(commandPhase === "pending" && directStatus)) || !importEnabled || canvasTextEditing || Boolean(captionDraft)} onDraft={setTextDraft} onApply={applyText} /> : <ClipProperties health={health} onDraftStatus={setPropertyDraft} creatorOpen={animationCreatorOpen} config={config} project={project} selectedClipId={selectedClipId}
            disabledReason={commandLocked ? "Resolve the pending edit before changing clip properties."
              : captionDraft ? "Finish the caption before changing clip properties."
              : !importEnabled ? "Clip properties are disabled while this project is closing." : undefined}
            onTransform={transformClip} onAppearancePreview={previewAppearance} onSpeed={speedClip} onVolume={volumeClip} onAnimations={animateClip}
            onMotionPreview={previewMotion} motionPreviewActive={Boolean(motion)}
            onZoom={zoomClip} onZoomPreview={previewZoom} selectedZoomRangeId={selectedZoomRangeId}
            onSelectZoomRange={(rangeId) => { if (selectedClipId) selectZoomRange(selectedClipId, rangeId); }}
            focusEditRangeId={focusEditRangeId}
            onFocusEdit={(clipId, rangeId) => { setSelectedZoomRangeId(rangeId); setFocusEditRangeId(rangeId); }}
            playheadFrame={() => clock.frame}
            cropControls={{ ...cropControls, onCommit: saveNumericCrop }} cropEditor={propertyEditor} onCropStatus={setDirectStatus}
            liveTransform={canvasLive && appearanceDraft?.clipId === selectedClipId ? appearanceDraft.transform : null} />}
          </aside>
          </WorkspacePanel>
          {assistantOpen && (
            <>
              {standard && <Splitter
                orientation="vertical"
                label="Resize assistant pane"
                onDragStart={beginDrag}
                onDrag={(d) => setNumeric("assistantWidth", dragStart.current.assistantWidth - d)}
                onNudge={(d) => setNumeric("assistantWidth", assistantWidth - d)}
              />}
              <section className="pane assistant-panel" aria-label="AI Assistant">
                <h2>AI Assistant</h2>
                <p className="placeholder">Chat and quick actions arrive in M4-M6.</p>
              </section>
            </>
          )}
        </div>

        <Splitter
          orientation="horizontal"
          label="Resize timeline"
          onDragStart={() => { timelineDragMoved.current = false; beginDrag(); }}
          onDrag={(d) => {
            if (!d && !timelineDragMoved.current) return;
            timelineDragMoved.current = true;
            setNumeric("timelineHeight", dragStart.current.timelineHeight - d);
          }}
          onNudge={(d) => setNumeric("timelineHeight", timelineHeight - d)}
        />
        <section className={`pane timeline${timelineHeight < 500 ? " compact-timeline" : ""}`} style={{ height: timelineHeight }} aria-label="Timeline">
          <Timeline
            project={project}
            clock={clock}
            selectedClipId={selectedClipId}
            selectedZoomRangeId={selectedZoomRangeId}
            selectedTrackId={selectedTrackId}
            offline={offline}
            message={editMessage}
            onSelect={selectClip}
            onSelectZoomRange={selectZoomRange}
            onZoom={zoomClip}
            onZoomPreview={previewZoom}
            onSelectTrack={id => { if (!propertyEditor.current?.dirty() && !captionEditor.current?.dirty()) setSelectedTrackId(id); }}
            zoomDraft={zoomDraft}
            onDropAsset={dropAsset}
            onDropSubtitle={reviewSubtitle}
            onSplit={split}
            onDelete={remove}
            onSplitAudio={splitAudio}
            onCopyClip={copyClip}
            onPasteClip={pasteClip}
            hasCopiedClip={copiedClip !== null || copiedText !== null}
            onTextCommands={textCommands}
            onAddTextTrack={() => void run({ ok: true, commands: [{ type: "AddTextTrack", track: newTextTrack(projectRef.current) }] })}
            onTrim={trimClip}
            onMoveClip={moveClip}
            onAddVisualTrack={addVisualTrack}
            onAddAudioTrack={addAudioTrack}
            onRemoveTrack={removeTrack}
            onRenameTrack={renameTrack}
            onLockTrack={lockTrack}
            onReorderVisualTrack={reorderVisualTrack}
            onToggleTrackMuted={toggleTrackMuted}
            mutationsDisabled={commandLocked || !importEnabled || Boolean(directStatus)}
            captionEditor={captionEditor} onCaptionDraft={setCaptionDraft}
            textInspector={textInspector} onCueSelection={updateCueSelection} canDeleteCue={canDeleteCue}
            textTools={{ host: textBrowser, open: browseText, setOpen: setBrowseText, inspect: inspectEntry }}
            onTitle={(trackId, id) => afterDirectEdit(() => {
              const target = findTextClip(projectRef.current, id);
              if (!target || target.track.id !== trackId) return;
              clock.pause();
              clock.seek(target.clip.timelineStart);
              selectSavedClip(id);
              inspectEntry();
            })}
            fromTitle={selectedClipId && !commandLocked && importEnabled && !canvasTextEditing ? select =>
              afterDirectEdit(() => { selectSavedClip(null); setSelectedTrackId(null); select(); }) : undefined}
            dialogueConfig={config}
            onCaptionCommands={(commands, direct = false) => run({ ok: true, commands }, "record", { directSave: direct })}

          />
        </section>
        {developerTools.enabled && <DeveloperTools recording={recording} open={developerToolsOpen}
          onOpenExperiment={() => setCreatorMode("experiment")} onClose={() => {
          setDeveloperToolsOpen(false);
          developerToolsButton.current?.focus();
        }} config={config} clock={clock} folder={folder} experiments={previewExperiments}
          project={project} selectedClipId={selectedClipId} regionalPreview={regionalPreview}
          onRegionalPreview={(clipId, design) => {
            setMotionDraft(null);
            setExperimentalEndFrame(false);
            setConservativeEndFrame(false);
            setExperimentalSegments(false);
            setWarmPlayback(false);
            setRegionalPreview({ clipId, design });
          }} onClearRegionalPreview={() => setRegionalPreview(null)}
          onTarget={setDiagnosticsTarget} onEndFrameChange={setExperimentalEndFrame}
          onConservativeEndFrameChange={setConservativeEndFrame} onWarmPlaybackChange={setWarmPlayback}
          onSegmentsChange={setExperimentalSegments} onTimingsChange={setPreviewTimings} />}
      </div>

      {exportOpen && <ExportDialog config={config} project={project} folder={folder}
        projectSettings={project.settings} videoReason={videoDisabledReason(project, offline)} captionCount={dialogueRows(project).reduce((sum, row) => sum + row.cues.length, 0)} onClose={() => setExportOpen(false)} />}
      {animationCreatorOpen && <AnimationCreator config={config} clipPreview={creatorSelection}
        experiment={import.meta.env.DEV && creatorMode === "experiment"}
        showTransparencyPrototype={import.meta.env.DEV && developerTools.enabled} onClose={() => {
        setCreatorMode(null);
        setCreatorSelection(undefined);
      }} />}
      {pasteConflict && <Modal label="Paste conflict" dismissible onClose={() => setPasteConflict(null)}>
        <h2>{"kind" in pasteConflict.copied ? "Choose where to paste text" : "There is not enough room on the destination track"}</h2>
        <p>The copied clip would overlap another clip at {formatTimecode(pasteConflict.frame, project.settings.fps)}.</p>
        <p>{"kind" in pasteConflict.copied ? "Keep both clips on this track or create a new Text track." : "Paste on a new compatible track at the same position instead?"} Existing clips will not move or be overwritten.
          A visual or text copy may cover other pictures{"kind" in pasteConflict.copied ? "." : ", and its sound may play alongside existing sound."}</p>
        <p>The new track keeps the destination track's {"kind" in pasteConflict.copied ? "visibility" : "mute"} setting. You can undo the paste and new track together.</p>
        <div className="dialog-actions">
          <button data-modal-initial-focus onClick={() => setPasteConflict(null)}>Cancel</button>
          {"kind" in pasteConflict.copied && <button disabled={commandLocked || !importEnabled} onClick={() => {
            const { copied, frame, targetId } = pasteConflict;
            if (!("kind" in copied)) return;
            setPasteConflict(null);
            void run(planPasteText(projectRef.current, copied, frame, false, undefined, targetId, true));
          }}>Paste on this track</button>}
          <button className="primary" disabled={commandLocked || !importEnabled} onClick={pasteOnNewTrack}>Paste on a new track</button>
        </div>
      </Modal>}

      {import.meta.env.DEV && recorder && reviewExit && <RecorderExit recorder={recorder}
        stay={() => setReviewExit(false)} leave={() => { recorder.clear(); setReviewExit(false); onClose(); }} />}
      <footer className={`statusbar${developerTools.enabled ? " developer-statusbar" : ""}`}>
        <StatusArea result={health} />
        {import.meta.env.DEV && developerTools.enabled && recording?.recorder.current && <RecordingStatus {...recording} />}
        {developerTools.enabled && <button ref={developerToolsButton} aria-expanded={developerToolsOpen} aria-controls="developer-tools"
          onClick={() => setDeveloperToolsOpen((open) => !open)}>Developer tools</button>}
      </footer>
    </div></ErrorHelpProvider>
  );
}
