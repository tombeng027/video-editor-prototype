import type { Project } from "@ve/schema";
import { clipEnd } from "@ve/timeline-core";
import type { ActiveClip } from "./playback.js";

const EXPERIMENTAL_PREVIEW_BUDGET = 6;

/** Only the owning layer may retire an element. Retained players keep their source. */
export function releasePreviewPlayer(player: HTMLMediaElement) {
  player.pause();
  player.removeAttribute("src");
  player.load();
}

export const activeKey = (layers: readonly ActiveClip[]) => layers.map(({ clip, asset, track }) =>
  `${track.id}:${clip.id}:${clip.timelineStart}:${clip.sourceIn}:${clip.sourceOut}:${clip.speed}:${track.muted}:${clip.audioLinked}:${clip.volume ?? 1}:${asset.id}:${asset.sourcePath}:${asset.contentHash}:${asset.proxyPath ?? asset.sourcePath}:${JSON.stringify([clip.transform, clip.crop, clip.animations, clip.regionalAnimation, clip.zoomRanges])}`).join("|");

export type VisualSlot = {
  active: ActiveClip;
  preloading: boolean;
  retained: boolean;
  group: string;
  key: string;
  endTarget: ActiveClip | null;
  fpsKey: string;
  projectId: string;
};

type SlotRequest = {
  previous: readonly VisualSlot[];
  project: Project;
  frame: number;
  groups: ReadonlyMap<string, string>;
  layers: readonly ActiveClip[];
  nextLayers: readonly ActiveClip[];
  endLayers: readonly ActiveClip[];
  nextEndLayers: readonly ActiveClip[];
  expandedPreparation: boolean;
  offline: ReadonlySet<string> | undefined;
};

/** Plan assignments from the last committed render. React owns the elements and teardown. */
export function assignVisualSlots({
  previous, project, frame, groups, layers, nextLayers, endLayers, nextEndLayers, expandedPreparation, offline,
}: SlotRequest) {
  const slots: VisualSlot[] = [];
  const usedKeys = new Set<string>();
  const nextGroups = new Set(expandedPreparation ? nextLayers.map(({ clip }) => groups.get(clip.id)) : []);
  const fpsKey = `${project.settings.fps.num}/${project.settings.fps.den}`;
  const retentionFrames = 5 * project.settings.fps.num / project.settings.fps.den;
  // Prefer the prepared group. A same-track fallback must leave reserved upcoming groups intact.
  const addSlot = (active: ActiveClip, preloading: boolean) => {
    const group = groups.get(active.clip.id) ?? `${active.track.id}:${active.clip.id}`;
    const available = (slot: VisualSlot) => !usedKeys.has(slot.key);
    const matching = previous.find((slot) => available(slot) && slot.group === group)
      ?? (!preloading ? previous.find((slot) =>
        available(slot) && !slot.preloading && !slot.retained && !nextGroups.has(slot.group) &&
        (!expandedPreparation || slot.projectId === project.id) &&
        slot.active.track.id === active.track.id) : undefined);
    let key = matching?.key ?? `video:${group}`;
    if (!matching) {
      while (previous.some((slot) => slot.key === key) || usedKeys.has(key)) key += ":new";
    }
    usedKeys.add(key);
    const target = (preloading ? nextEndLayers : endLayers).find((item) => groups.get(item.clip.id) === group) ?? null;
    const previousTarget = matching?.endTarget;
    const endTarget = target && previousTarget && matching.fpsKey === fpsKey && matching.projectId === project.id &&
      activeKey([target]) === activeKey([previousTarget]) ? previousTarget : target;
    slots.push({ active, preloading, retained: false, group, key, fpsKey, projectId: project.id, endTarget });
  };
  layers.filter(({ asset }) => !offline?.has(asset.id)).forEach((active) => addSlot(active, false));
  nextLayers.filter(({ asset }) => !offline?.has(asset.id)).forEach((active) => addSlot(active, true));
  if (expandedPreparation) {
    const retained = previous.filter((slot) => {
      if (usedKeys.has(slot.key) || slot.preloading || slot.active.asset.kind !== "video" ||
        slot.projectId !== project.id || slot.fpsKey !== fpsKey ||
        offline?.has(slot.active.asset.id) || frame < clipEnd(slot.active.clip) ||
        frame - clipEnd(slot.active.clip) > retentionFrames) return false;
      const track = project.tracks.find((item) => item.id === slot.active.track.id);
      const clip = track?.clips.find((item) => item.id === slot.active.clip.id);
      const asset = project.assets.find((item) => item.id === clip?.assetId);
      return Boolean(track && clip && asset && clip.assetId === slot.active.clip.assetId &&
        activeKey([{ track, clip, asset }]) === activeKey([slot.active]));
    }).sort((a, b) => clipEnd(b.active.clip) - clipEnd(a.active.clip))[0];
    if (retained) {
      const usedBudget = slots.filter((slot) => slot.preloading).length +
        slots.filter((slot) => slot.endTarget).length + 1;
      slots.push({ ...retained, preloading: false, retained: true,
        endTarget: usedBudget < EXPERIMENTAL_PREVIEW_BUDGET ? retained.endTarget : null });
    }
  }
  slots.sort((a, b) => a.active.track.order - b.active.track.order);
  const retained = slots.find(slot => slot.retained);
  const start = retained ? clipEnd(retained.active.clip) : null;
  return { slots, retentionWindow: start === null ? null : { start, end: start + retentionFrames } };
}
