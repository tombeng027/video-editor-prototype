import type { Project } from "@ve/schema";
import { buildRenderPlan, planAssetIds } from "@ve/timeline-core";

export type SaveStatus = "saved" | "saving" | "error" | "unknown" | "recovered";

export function saveLabel(status: SaveStatus): string {
  if (status === "saving") return "Saving…";
  if (status === "error") return "Save failed";
  if (status === "unknown") return "Save unconfirmed";
  if (status === "recovered") return "Backup loaded";
  return "Autosaved";
}

export function timelineHasClips(project: Project): boolean {
  return project.tracks.some((t) => t.clips.length > 0 && (t.kind !== "audio" || !t.muted)) ||
    project.textTracks.some((track) => track.visible && track.clips.length > 0);
}

export function exportDisabledReason(project: Project, offline: ReadonlySet<string>): string | null {
  if ("dialogueTracks" in project) return "Export is unavailable for projects with advanced text or dialogue data.";
  if (!timelineHasClips(project)) {
    if (project.tracks.some((track) => track.kind === "audio" && track.clips.length > 0)) {
      return "All audio tracks with clips are muted. Select Unmute on an audio track in the timeline to export.";
    }
    return "Add a clip to the timeline first";
  }
  if (planAssetIds(buildRenderPlan(project)).some((id) => offline.has(id))) {
    return "Media used by the export is offline; relink or restore the files first";
  }
  return null;
}