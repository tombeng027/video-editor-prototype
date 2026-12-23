import { dialogueRows, type Project } from "@ve/schema";
import { buildMediaPlan, planAssetIds, timelineHasClips } from "@ve/timeline-core";
export { timelineHasClips };

export type SaveStatus = "saved" | "saving" | "error" | "unknown" | "recovered";

export function saveLabel(status: SaveStatus): string {
  if (status === "saving") return "Saving…";
  if (status === "error") return "Save failed";
  if (status === "unknown") return "Save unconfirmed";
  if (status === "recovered") return "Backup loaded";
  return "Autosaved";
}

export function exportDisabledReason(project: Project, offline: ReadonlySet<string>): string | null {
  if (dialogueRows(project).some(row => row.cues.length) || project.textTracks.some(row => row.clips.length)) return null;
  return videoDisabledReason(project, offline);
}

export function videoDisabledReason(project: Project, offline: ReadonlySet<string>): string | null {
  if (!timelineHasClips(project)) {
    if (project.tracks.some((track) => track.kind === "audio" && track.clips.length > 0)) {
      return "All audio tracks with clips are muted. Select Unmute on an audio track in the timeline to export.";
    }
    return "Add a clip to the timeline first";
  }
  if (planAssetIds(buildMediaPlan(project)).some((id) => offline.has(id))) {
    return "Media used by the export is offline; relink or restore the files first";
  }
  return null;
}
