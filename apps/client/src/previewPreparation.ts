import type { Project } from "@ve/schema";
import { clipEnd } from "@ve/timeline-core";
import type { ActiveClip } from "./playback.js";

const EXPERIMENTAL_UPCOMING_LIMIT = 2;

type PreparationMode = {
  experimentalEndFrame: boolean;
  conservativeEndFrame: boolean;
  experimentalSegments: boolean;
};

export function usesExpandedPreparation({ experimentalEndFrame, experimentalSegments, conservativeEndFrame }: PreparationMode) {
  return experimentalEndFrame || (experimentalSegments && !conservativeEndFrame);
}

/** Source-contiguous splits share a player and a single final-frame deadline. */
export function indexPreviewMedia(project: Project, offline?: ReadonlySet<string>) {
  const groups = new Map<string, string>();
  const groupEnds = new Map<string, ActiveClip>();
  const upcoming: ActiveClip[] = [];
  for (const track of project.tracks) {
    if (track.kind === "audio") continue;
    const clips = [...track.clips].sort((a, b) => a.timelineStart - b.timelineStart);
    let previous: typeof clips[number] | undefined;
    for (const clip of clips) {
      const asset = project.assets.find((item) => item.id === clip.assetId);
      const contiguous = previous && clipEnd(previous) === clip.timelineStart &&
        previous.assetId === clip.assetId && previous.sourceOut === clip.sourceIn && previous.speed === clip.speed;
      const group = contiguous && previous ? groups.get(previous.id) : undefined;
      const groupId = group ?? `${project.id}:${track.id}:${clip.id}`;
      groups.set(clip.id, groupId);
      if (asset?.kind === "video" && !offline?.has(asset.id)) {
        const layer = { clip, track, asset };
        groupEnds.set(groupId, layer);
        if (!contiguous) upcoming.push(layer);
      }
      previous = clip;
    }
  }
  upcoming.sort((a, b) => a.clip.timelineStart - b.clip.timelineStart);
  return { groups, groupEnds, upcoming };
}

type PreparationRequest = PreparationMode & {
  frame: number;
  fps: Project["settings"]["fps"];
  playing: boolean;
  rate: number;
};

/** Select work for this position only. Preview owns the players and their readiness. */
export function selectPreviewMedia(
  { groups, groupEnds, upcoming }: ReturnType<typeof indexPreviewMedia>,
  active: readonly ActiveClip[],
  request: PreparationRequest,
) {
  const { frame, fps, playing, rate, experimentalEndFrame, conservativeEndFrame, experimentalSegments } = request;
  const expandedPreparation = usesExpandedPreparation(request);
  const horizon = frame + 5 * fps.num / fps.den *
    (playing ? (experimentalEndFrame ? Math.max(1, rate) : rate) : 1);
  const candidates: ActiveClip[] = [];
  if (playing || conservativeEndFrame || experimentalEndFrame || experimentalSegments) {
    for (const candidate of upcoming) {
      if (candidate.clip.timelineStart <= frame) continue;
      if (candidate.clip.timelineStart > horizon) break;
      candidates.push(candidate);
      if (candidates.length === (expandedPreparation ? EXPERIMENTAL_UPCOMING_LIMIT : 1)) break;
    }
  }
  const endingInRange = ({ clip }: ActiveClip) => {
    const target = groupEnds.get(groups.get(clip.id) ?? "");
    return target && clipEnd(target.clip) <= horizon ? [target] : [];
  };
  const candidateEnds = experimentalEndFrame ? candidates.flatMap(endingInRange) : [];
  const endings = experimentalEndFrame || conservativeEndFrame ? active.flatMap(endingInRange)
    .sort((a, b) => clipEnd(a.clip) - clipEnd(b.clip) ||
    a.track.order - b.track.order || a.track.id.localeCompare(b.track.id) || a.clip.id.localeCompare(b.clip.id)) : [];
  // Only the standalone conservative experiment may spend a second slot on a tie.
  const paired = conservativeEndFrame && !experimentalSegments && endings[0] && endings[1] &&
    clipEnd(endings[0].clip) === clipEnd(endings[1].clip);
  const targets = endings.slice(0, paired ? 2 : 1);
  return { candidates, candidateEnds, targets };
}
