import { describe, expect, it } from "vitest";
import { ProjectSchema, type Asset, type Clip, type Project } from "@ve/schema";
import { applyCommands, createEmptyProject } from "@ve/timeline-core";
import { PlayheadClock, type Scheduler } from "./clock.js";
import { activeAudioClipsAt, activeClipAt, audioSourceSeconds, clampToProxy, needsSeek, proxyUrl, sourceSeconds, timelineDuration } from "./playback.js";
import {
  planAddAudioTrack, planAddToTimeline, planAddVisualTrack, planDelete, planReorderAudioTrack, planSplitAudio,
  planRemoveAsset, planRemoveTrack, planReorderVisualTrack, planSetTrackMuted, planSplit, planTrim,
  copyTimelineClip, planPasteClip, fitMediaDrop, planMove,
} from "./timelineOps.js";
import { MIN_ZOOM, clampZoom, framesToPx, pxToFrame, rulerTicks, snapClipFrame } from "./timelineMath.js";

const fps = { num: 30, den: 1 };
describe("saved clip speed mapping", () => {
  it("maps fractional playhead positions through speed and wraps extended audio in source time", () => {
    const clip = { id: "c", assetId: "a1", timelineStart: 30, sourceIn: 15, sourceOut: 75, speed: 2, audioLinked: true };
    expect(sourceSeconds(clip, 37.5, fps)).toBe(1);
    expect(sourceSeconds(clip, 100, fps)).toBe(74 / 30);
    const active = { clip, asset, track: { id: "t", kind: "audio" as const, order: 0, locked: false, muted: false, clips: [clip] } };
    expect(audioSourceSeconds(active, 75, fps)).toBe(0.5);
  });
});
const asset: Asset = {
  id: "a1",
  kind: "video",
  name: "a.mp4",
  mediaMode: "reference",
  sourcePath: "C:/a.mp4",
  contentHash: "h",
  durationFrames: 90,
  fps,
  width: 1280,
  height: 720,
  hasAudio: true,
  proxyPath: "proxies/a1.mp4",
};
const image: Asset = {
  ...asset,
  id: "image1",
  kind: "image",
  name: "still.png",
  durationFrames: 150,
  fps: null,
  hasAudio: false,
  proxyPath: null,
};
const audio: Asset = {
  ...asset,
  id: "audio1",
  kind: "audio",
  name: "music.mp3",
  durationFrames: 5000,
  fps: { num: 1000, den: 1 },
  width: null,
  height: null,
  hasAudio: true,
  proxyPath: null,
};
const ids = () => {
  let n = 0;
  return (prefix: string) => `${prefix}${++n}`;
};
const base = (): Project => ({
  ...createEmptyProject({ id: "p", name: "P", fps, width: 1280, height: 720 }),
  assets: [asset],
});
const apply = (project: Project, commands: Parameters<typeof applyCommands>[1]): Project => {
  const result = applyCommands(project, commands);
  if (!result.ok) throw new Error(result.error.message);
  return result.project;
};

describe("single-clip clipboard", () => {
  const original: Clip = {
    id: "original", assetId: asset.id, timelineStart: 0, sourceIn: 10, sourceOut: 70, speed: 2,
    audioLinked: false, volume: 0.4,
    transform: { x: 0.4, y: 0.6, scale: 1.5, opacity: 0.8 },
    crop: { left: 0.1, right: 0.2, top: 0, bottom: 0.1 },
    animations: { entrance: { id: "entrance.fade", version: 1, durationPercent: 20 } },
    zoomRanges: [{ id: "zoom-1", version: 1, startPercent: 10, endPercent: 90, startScale: 1, endScale: 2,
      easing: "smoothstep", focus: { x: 0.5, y: 0.5 } }],
  };
  const fixture = (): Project => ({ ...base(), tracks: [{
    id: "source", kind: "video", order: 0, muted: true, locked: false, clips: [structuredClone(original)],
  }] });
  const copy = (project: Project) => {
    const result = copyTimelineClip(project, "original");
    if (!result.ok) throw new Error(result.message);
    return result.copied;
  };

  it("preserves independent zoom after split, delete, move, paste, edit and reload", () => {
    const split = apply(fixture(), [{ type: "SplitClip", clipId: "original", newClipId: "right", frame: 12 }]);
    const ranges = structuredClone(split.tracks[0]!.clips[1]!.zoomRanges!);
    const moved = apply(split, [
      { type: "RemoveClip", clipId: "original" },
      { type: "MoveClip", clipId: "right", timelineStart: 40 },
      { type: "AddTrack", track: { id: "overlay", kind: "overlay", order: 1, muted: false, locked: false, clips: [] } },
    ]);
    const copied = copyTimelineClip(moved, "right");
    if (!copied.ok) throw new Error(copied.message);
    const plan = planPasteClip(moved, copied.copied, 20, false, ids(), "overlay");
    if (!plan.ok) throw new Error(plan.message);
    const pasted = apply(moved, plan.commands);
    const edited = [{ ...ranges[0]!, endScale: 2.5 }];
    const result = apply(pasted, [{ type: "SetClipZoomRanges", clipId: plan.selectClipId!, zoomRanges: edited }]);
    const reopened = ProjectSchema.parse(JSON.parse(JSON.stringify(result)));
    expect(reopened.tracks[0]!.clips).toMatchObject([{ id: "right", timelineStart: 40, zoomRanges: ranges }]);
    expect(reopened.tracks[1]!.clips).toMatchObject([{ timelineStart: 20, zoomRanges: edited }]);
  });

  it("snapshots saved settings and pastes independent IDs at the exact frame without ripple", () => {
    const project = fixture();
    const copied = copy(project);
    project.tracks[0]!.clips[0]!.transform!.scale = 2;
    expect(copied.clip.transform?.scale).toBe(1.5);
    copied.clip.linkedClipId = "an-old-link";
    const newId = ids();
    const plan = planPasteClip(project, copied, 30, false, newId);
    if (!plan.ok) throw new Error(plan.message);
    expect(plan.commands).toEqual([{ type: "AddClip", trackId: "source", ripple: false,
      clip: { ...original, id: plan.clipId, timelineStart: 30 } }]);
    const pasted = apply(project, plan.commands);
    expect(pasted.tracks[0]!.clips[0]).toEqual(project.tracks[0]!.clips[0]);
    expect(pasted.assets).toEqual(project.assets);
    const again = planPasteClip(pasted, copied, 60, false, newId);
    if (!again.ok) throw new Error(again.message);
    expect(again.clipId).not.toBe(plan.clipId);
    expect(apply(pasted, again.commands).tracks[0]!.clips).toHaveLength(3);
  });

  it("copies a regional-animation snapshot independently of subsequent clip edits", () => {
    const project = fixture();
    const originalClip = project.tracks[0]!.clips[0]!;
    delete originalClip.animations;
    originalClip.regionalAnimation = { version: 1, name: "Original", layout: "vertical",
      regions: [{ entrance: { id: "entrance.fade", version: 1, durationPercent: 20 } }, {}] };
    const copied = copy(project);
    originalClip.regionalAnimation.name = "Changed";
    const plan = planPasteClip(project, copied, 30, false, ids());
    if (!plan.ok) throw new Error(plan.message);
    const pasted = apply(project, plan.commands);
    expect(pasted.tracks[0]!.clips[1]!.regionalAnimation?.name).toBe("Original");
  });

  it.each(["video", "image", "audio"] as const)("offers a conflict without edits, then atomically pastes %s on a new compatible track", (kind) => {
    const project = fixture();
    project.assets = [{ ...asset, kind, ...(kind === "image" ? { fps: null, hasAudio: false } : {}) }];
    project.tracks[0]!.kind = kind === "audio" ? "audio" : "video";
    project.tracks[0]!.clips = [{ id: "original", assetId: asset.id, timelineStart: 0,
      sourceIn: 0, sourceOut: 60, speed: 1, audioLinked: true }];
    const before = structuredClone(project);
    const copied = copy(project);
    expect(planPasteClip(project, copied, 15)).toMatchObject({ ok: false, conflict: true });
    expect(project).toEqual(before);
    const plan = planPasteClip(project, copied, 15, true, ids());
    if (!plan.ok) throw new Error(plan.message);
    expect(plan.commands[0]).toMatchObject({ type: "AddTrack", track: {
      kind: kind === "audio" ? "audio" : "overlay", muted: true, locked: false,
    } });
    const applied = applyCommands(project, plan.commands);
    if (!applied.ok) throw new Error(applied.error.message);
    expect(applied.project.tracks[0]).toEqual(project.tracks[0]);
    expect(applied.project.tracks[1]!.clips[0]!.timelineStart).toBe(15);
    const undone = applyCommands(applied.project, applied.inverse);
    if (!undone.ok) throw new Error(undone.error.message);
    expect(undone.project.tracks).toEqual(before.tracks);
    expect(apply(undone.project, undone.inverse).tracks).toEqual(applied.project.tracks);
  });

  it("refuses a removed conflict destination instead of falling back to the media source", () => {
    const project = fixture();
    const copied = copy(project);
    const occupied: Project = { ...project, tracks: [...project.tracks, {
      id: "target", kind: "overlay", order: 1, muted: false, locked: false, clips: [{ ...original, id: "other" }],
    }] };
    expect(planPasteClip(occupied, copied, 0, false, ids(), "target")).toMatchObject({ conflict: true });
    const result = planPasteClip(project, copied, 0, true, ids(), "target");
    expect(result.ok).toBe(false);
    expect(result).not.toHaveProperty("commands");
    expect(result).not.toHaveProperty("conflict");
  });

  it("checks the paste destination for locks, compatibility, overlap and mute", () => {
    const project = fixture();
    project.tracks[0]!.locked = true;
    const copied = copy(project);
    const target: Project["tracks"][number] = { id: "target", kind: "overlay", order: 1, muted: false, locked: false, clips: [] };
    project.tracks.push(target);
    const paste = (newTrack = false) => planPasteClip(project, copied, 0, newTrack, ids(), target.id);
    expect(paste()).toMatchObject({ ok: true, commands: [{ type: "AddClip", trackId: target.id }] });
    target.clips.push({ ...original, id: "other" });
    expect(paste()).toMatchObject({ conflict: true });
    expect(paste(true)).toMatchObject({ commands: [
      { type: "AddTrack", track: { muted: false } }, { type: "AddClip" },
    ] });
    project.tracks[0]!.locked = false;
    target.locked = true;
    expect(paste(true)).toMatchObject({ ok: false, message: expect.stringContaining("Unlock") });
    target.locked = false;
    target.kind = "audio";
    expect(paste()).toMatchObject({ ok: false, message: expect.stringContaining("video") });
    // Unlocking an audio row would still leave it incompatible with video.
    target.locked = true;
    expect(paste(true)).toMatchObject({ ok: false, message: expect.stringContaining("video") });
  });

  it("rejects stale project/media/track/frame-rate context, locks and invalid frame bounds", () => {
    const project = fixture();
    const copied = copy(project);
    expect(planPasteClip({ ...project, id: "other" }, copied, 60)).toMatchObject({ ok: false });
    expect(planPasteClip({ ...project, assets: [] }, copied, 60)).toMatchObject({ ok: false });
    expect(planPasteClip({ ...project, tracks: [] }, copied, 60)).toMatchObject({ ok: false });
    expect(planPasteClip({ ...project, settings: { ...project.settings, fps: { num: 60, den: 1 } } }, copied, 60))
      .toMatchObject({ ok: false });
    project.tracks[0]!.locked = true;
    expect(planPasteClip(project, copied, 60, true)).toMatchObject({ ok: false, message: "Unlock the destination track or select another compatible track." });
    project.tracks[0]!.locked = false;
    for (const frame of [-1, 0.5, Number.MAX_SAFE_INTEGER]) {
      expect(planPasteClip(project, copied, frame)).toMatchObject({ ok: false });
    }
    expect(planPasteClip(project, null, 60)).toMatchObject({ ok: false });
  });
});

describe("planAddToTimeline", () => {
  it("creates a track and places the clip at the playhead", () => {
    const plan = planAddToTimeline(base(), asset, ids());
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    const project = apply(base(), plan.commands);
    expect(project.tracks).toHaveLength(1);
    expect(project.tracks[0]!.clips[0]).toMatchObject({ timelineStart: 0, sourceIn: 0, sourceOut: 90 });
  });

  it("places media at the playhead on a selected compatible track", () => {
    const project = {
      ...base(),
      tracks: [
        { id: "visual-1", kind: "video" as const, order: 0, muted: false, locked: false, clips: [
          { id: "existing", assetId: asset.id, timelineStart: 0, sourceIn: 0, sourceOut: 30, speed: 1 as const, audioLinked: true },
        ] },
        { id: "visual-2", kind: "overlay" as const, order: 1, muted: false, locked: false, clips: [] },
      ],
    };
    const plan = planAddToTimeline(project, asset, ids(), 45, "visual-2");
    if (!plan.ok) throw new Error(plan.message);
    expect(plan.commands).toHaveLength(1);
    expect(plan.commands[0]).toMatchObject({
      type: "AddClip", trackId: "visual-2", clip: { timelineStart: 45, sourceOut: 90 },
    });
    const insertion = planAddToTimeline(project, asset, ids(), 20, "visual-1");
    if (!insertion.ok) throw new Error(insertion.message);
    expect(apply(project, insertion.commands).tracks[0]!.clips.map((clip) => clip.timelineStart)).toEqual([20, 110]);
    expect(planAddToTimeline(project, audio, ids(), 45, "visual-2")).toMatchObject({ ok: false });
  });

  it("uses a separate visual track when the playhead overlaps all existing rows", () => {
    const first = planAddToTimeline(base(), asset, ids());
    if (!first.ok) throw new Error("plan");
    const once = apply(base(), first.commands);
    const second = planAddToTimeline(once, asset);
    if (!second.ok) throw new Error("plan");
    expect(second.commands[0]).toMatchObject({ type: "AddTrack", track: { kind: "overlay" } });
    const twice = apply(once, second.commands);
    expect(twice.tracks.flatMap((track) => track.clips).map((clip) => clip.timelineStart)).toEqual([0, 0]);
  });

  it("places audio at the playhead on a dedicated row", () => {
    const project = { ...base(), assets: [audio] };
    const plan = planAddToTimeline(project, audio, ids(), 45);
    if (!plan.ok) throw new Error(plan.message);
    expect(plan.commands).toHaveLength(2);
    expect(plan.commands[0]).toMatchObject({ type: "AddTrack", track: { kind: "audio" } });
    const updated = apply(project, plan.commands);
    expect(updated.tracks[0]).toMatchObject({ kind: "audio", clips: [{ timelineStart: 45, sourceOut: 150 }] });
  });

  it("uses a separate audio row when the playhead placement would overlap", () => {
    const source = { ...base(), assets: [audio] };
    const newId = ids();
    const first = planAddToTimeline(source, audio, newId, 0);
    if (!first.ok) throw new Error(first.message);
    const once = apply(source, first.commands);
    const second = planAddToTimeline(once, audio, newId, 0);
    if (!second.ok) throw new Error(second.message);
    expect(second.commands[0]).toMatchObject({ type: "AddTrack", track: { kind: "audio" } });
    expect(apply(once, second.commands).tracks.filter((track) => track.kind === "audio")).toHaveLength(2);
  });

  it("places audio at a selected audio row and ripples collisions", () => {
    const source = { ...base(), assets: [audio], tracks: [{
      id: "audio-track", kind: "audio" as const, order: 0, muted: false, locked: false, clips: [
        { id: "sound", assetId: audio.id, timelineStart: 0, sourceIn: 0, sourceOut: 30, speed: 1 as const, audioLinked: true },
      ],
    }] };
    const plan = planAddToTimeline(source, audio, ids(), 60, "audio-track");
    if (!plan.ok) throw new Error(plan.message);
    expect(plan.commands[0]).toMatchObject({
      type: "AddClip", trackId: "audio-track", clip: { timelineStart: 60 },
    });
    const insertion = planAddToTimeline(source, audio, ids(), 15, "audio-track");
    if (!insertion.ok) throw new Error(insertion.message);
    expect(apply(source, insertion.commands).tracks[0]!.clips.map((clip) => clip.timelineStart)).toEqual([15, 165]);
  });

  it("adds a still image using its project-frame duration", () => {
    const plan = planAddToTimeline({ ...base(), assets: [image] }, image, ids());
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(apply({ ...base(), assets: [image] }, plan.commands).tracks[0]!.clips[0])
      .toMatchObject({ assetId: "image1", timelineStart: 0, sourceIn: 0, sourceOut: 150 });
  });

  it("plans visual track creation, adjacent layer reordering, and clip trimming", () => {
    const project = {
      ...base(),
      tracks: [
        { id: "v", kind: "video" as const, order: 0, muted: false, locked: false, clips: [] },
        { id: "a", kind: "audio" as const, order: 1, muted: false, locked: false, clips: [] },
        { id: "o", kind: "overlay" as const, order: 2, muted: false, locked: false, clips: [] },
      ],
    };
    const addTrack = planAddVisualTrack(project, ids());
    if (!addTrack.ok) throw new Error(addTrack.message);
    expect(addTrack.commands[0]).toMatchObject({ type: "AddTrack", track: { kind: "overlay", order: 3 } });
    const reorder = planReorderVisualTrack(project, "v", 1);
    if (!reorder.ok) throw new Error(reorder.message);
    expect(reorder.commands[0])
      .toEqual({ type: "SwapTrackOrder", firstTrackId: "v", secondTrackId: "o" });
    const trim = planTrim({ ...project, tracks: [{ ...project.tracks[0]!, clips: [{
      id: "c", assetId: "a1", timelineStart: 0, sourceIn: 0, sourceOut: 90, speed: 1 as const, audioLinked: true,
    }] }] }, "c", 5, 80);
    if (!trim.ok) throw new Error(trim.message);
    expect(trim.commands[0]).toEqual({ type: "TrimClip", clipId: "c", sourceIn: 5, sourceOut: 80 });
  });

  it("plans audio track management and looping source-time mapping", () => {
    const project = { ...base(), assets: [audio] };
    const add = planAddAudioTrack(project, ids());
    if (!add.ok) throw new Error(add.message);
    const withTrack = apply(project, add.commands);
    expect(withTrack.tracks[0]).toMatchObject({ kind: "audio", muted: false });
    const move = planReorderAudioTrack({ ...withTrack, tracks: [
      { ...withTrack.tracks[0]!, order: 0 },
      { id: "audio2", kind: "audio", order: 1, muted: false, locked: false, clips: [] },
    ] }, withTrack.tracks[0]!.id, 1);
    if (!move.ok) throw new Error(move.message);
    expect(move.commands[0]).toMatchObject({ type: "SwapTrackOrder" });
    const mute = planSetTrackMuted(withTrack, withTrack.tracks[0]!.id, true);
    if (!mute.ok) throw new Error(mute.message);
    expect(mute.commands[0]).toMatchObject({ type: "SetTrackMuted", muted: true });

    const clip = { id: "sound", assetId: audio.id, timelineStart: 30, sourceIn: 120, sourceOut: 420, speed: 1 as const, audioLinked: true };
    const active = { clip, track: { ...withTrack.tracks[0]!, clips: [clip] }, asset: audio };
    expect(audioSourceSeconds(active, 330, fps)).toBe(4);
    expect(activeAudioClipsAt({
      ...withTrack,
      tracks: [{ ...withTrack.tracks[0]!, clips: [clip] }],
    }, 60)).toHaveLength(1);
  });
});

describe("media track safeguards", () => {
  const clip = (id: string, timelineStart: number, duration = 30): Clip =>
    ({ id, assetId: asset.id, timelineStart, sourceIn: 0, sourceOut: duration, speed: 1, audioLinked: true });
  const row = { id: "visual", kind: "video" as const, order: 0, muted: false, locked: false,
    clips: [clip("one", 30), clip("two", 60), clip("three", 90)] };
  it("previews gaps, ties, unequal durations and blocked drops without trimming", () => {
    expect(fitMediaDrop(row.clips, "three", 0, 30)).toBe(0);
    expect(fitMediaDrop(row.clips, "three", 30, 30)).toBe(0);
    expect(fitMediaDrop(row.clips, "three", 55, 30)).toBe(90);
    expect(fitMediaDrop(row.clips, "other", 60, 20)).toBeNull();
    expect(fitMediaDrop([clip("a", 0)], "other", 1, 40)).toBe(30);
    expect(fitMediaDrop([clip("a", 30)], "other", 30, 30)).toBe(0);
    const p = { ...base(), tracks: [row] };
    expect(planMove(p, "three", 35, row.id).ok).toBe(false);
    const plan = planMove(p, "three", 0, row.id);
    if (!plan.ok) throw Error(plan.message);
    const moved = applyCommands(p, plan.commands);
    if (!moved.ok) throw Error(moved.error.message);
    expect(moved.project.tracks[0]!.clips).toEqual(expect.arrayContaining(row.clips.slice(0, 2)));
    expect(apply(moved.project, moved.inverse).tracks).toEqual(p.tracks);
  });
  it("rejects stale or locked deletion and restores linked clips in one undo", () => {
    const linked = { ...row, id: "other", order: 1, clips: [{ ...clip("keep", 12), linkedClipId: "two" }] };
    const p = { ...base(), tracks: [linked, row] };
    expect(planRemoveTrack(p, row.id, { ...p }).ok).toBe(false);
    const locked = { ...p, tracks: [{ ...linked, locked: true }, row] };
    expect(planRemoveTrack(locked, row.id, locked).ok).toBe(false);
    const plan = planRemoveTrack(p, row.id, p);
    if (!plan.ok) throw Error(plan.message);
    const deleted = applyCommands(p, plan.commands);
    if (!deleted.ok) throw Error(deleted.error.message);
    expect(deleted.project.tracks).toEqual([{ ...linked, clips: [clip("keep", 12)] }]);
    const undo = applyCommands(deleted.project, deleted.inverse);
    if (!undo.ok) throw Error(undo.error.message);
    expect(undo.project.tracks).toEqual(p.tracks);
    expect(apply(undo.project, undo.inverse).tracks).toEqual(deleted.project.tracks);
  });
});

describe("planRemoveAsset and planRemoveTrack", () => {
  it("plans removal of an unused asset and rejects an asset with clips", () => {
    const project = base();
    expect(planRemoveAsset(project, asset.id)).toEqual({
      ok: true, commands: [{ type: "RemoveAsset", assetId: asset.id }],
    });
    const add = planAddToTimeline(project, asset, ids());
    if (!add.ok) throw new Error(add.message);
    const withClip = apply(project, add.commands);
    expect(planRemoveAsset(withClip, asset.id)).toMatchObject({ ok: false });
  });

  it("plans removal only for empty tracks", () => {
    const project = {
      ...base(),
      tracks: [{ id: "empty", kind: "video" as const, order: 0, muted: false, locked: false, clips: [] }],
    };
    const plan = planRemoveTrack(project, "empty");
    expect(plan).toEqual({ ok: true, commands: [{ type: "RemoveTrack", trackId: "empty" }] });
    expect(apply(project, plan.ok ? plan.commands : []).tracks).toHaveLength(0);
    expect(planRemoveTrack({ ...project, tracks: [{ ...project.tracks[0]!, clips: [{
      id: "clip", assetId: asset.id, timelineStart: 0, sourceIn: 0, sourceOut: 30, speed: 1 as const, audioLinked: true,
    }] }] }, "empty")).toMatchObject({ ok: false });
  });
});

describe("planSplit and planDelete", () => {
  const withClip = () => {
    const plan = planAddToTimeline(base(), asset, ids());
    if (!plan.ok) throw new Error("plan");
    return apply(base(), plan.commands);
  };

  it("splits the clip under the playhead", () => {
    const project = withClip();
    const plan = planSplit(project, 30, null);
    if (!plan.ok) throw new Error(plan.message);
    const result = apply(project, plan.commands);
    expect(result.tracks[0]!.clips.map((c) => [c.timelineStart, c.sourceIn, c.sourceOut])).toEqual([
      [0, 0, 30],
      [30, 30, 90],
    ]);
  });

  it("refuses at a clip edge or over empty space", () => {
    const project = withClip();
    expect(planSplit(project, 0, null).ok).toBe(false);
    expect(planSplit(project, 200, null).ok).toBe(false);
  });

  it("prefers the selected clip when the playhead is inside it", () => {
    let project = withClip();
    const first = planSplit(project, 30, null);
    if (!first.ok) throw new Error("plan");
    project = apply(project, first.commands);
    const clips = project.tracks[0]!.clips;
    const plan = planSplit(project, 60, clips[1]!.id);
    if (!plan.ok) throw new Error("plan");
    expect(plan.commands[0]).toMatchObject({ clipId: clips[1]!.id, frame: 60 });
  });

  it("deletes only an existing selection", () => {
    const project = withClip();
    expect(planDelete(project, null).ok).toBe(false);
    expect(planDelete(project, "missing").ok).toBe(false);
    expect(planDelete(project, project.tracks[0]!.clips[0]!.id).ok).toBe(true);
  });

  it("splits audio onto a free audio track, or adds one in the same undoable batch", () => {
    const project = withClip();
    const clipId = project.tracks[0]!.clips[0]!.id;
    const fresh = planSplitAudio(project, clipId, (prefix) => `${prefix}-split`);
    if (!fresh.ok) throw new Error(fresh.message);
    expect(fresh.commands.map((command) => command.type)).toEqual(["AddTrack", "SplitAudio"]);
    const split = apply(project, fresh.commands);
    const audioTrack = split.tracks.find((track) => track.kind === "audio")!;
    expect(audioTrack.clips).toMatchObject([{ assetId: asset.id, timelineStart: 0, sourceIn: 0, sourceOut: 90 }]);
    expect(split.tracks[0]!.clips[0]!.audioLinked).toBe(false);
    expect(planSplitAudio(split, clipId)).toMatchObject({ ok: false, message: "This clip's audio is already on an audio track." });
    expect(planSplitAudio(split, audioTrack.clips[0]!.id).ok).toBe(false);
    expect(planSplitAudio(project, null).ok).toBe(false);

    const addTrack = planAddAudioTrack(project, (prefix) => `${prefix}-free`);
    if (!addTrack.ok) throw new Error(addTrack.message);
    const withFreeTrack = apply(project, addTrack.commands);
    const reuse = planSplitAudio(withFreeTrack, clipId, (prefix) => `${prefix}-split`);
    if (!reuse.ok) throw new Error(reuse.message);
    expect(reuse.commands.map((command) => command.type)).toEqual(["SplitAudio"]);
  });
});

describe("playback helpers", () => {
  const project = (() => {
    const plan = planAddToTimeline(base(), asset, ids());
    if (!plan.ok) throw new Error("plan");
    return apply(base(), plan.commands);
  })();

  it("measures the timeline and finds the active clip", () => {
    expect(timelineDuration(project)).toBe(90);
    expect(activeClipAt(project, 0)?.asset.id).toBe("a1");
    expect(activeClipAt(project, 89)).not.toBeNull();
    expect(activeClipAt(project, 90)).toBeNull();
    expect(timelineDuration(base())).toBe(0);
  });

  it("maps timeline frames to source seconds", () => {
    const clip = { ...project.tracks[0]!.clips[0]!, timelineStart: 60, sourceIn: 30 };
    expect(sourceSeconds(clip, 90, fps)).toBe(2);
  });

  it("clamps to the proxy's real end (K6)", () => {
    expect(clampToProxy(3, 2.9667, fps)).toBeCloseTo(2.9333, 3);
    expect(clampToProxy(1, 2.9667, fps)).toBe(1);
    expect(clampToProxy(-1, 3, fps)).toBe(0);
    expect(clampToProxy(5, NaN, fps)).toBe(5);
  });

  it("only seeks when the player has drifted", () => {
    expect(needsSeek(1.0, 1.1, true, fps)).toBe(false);
    expect(needsSeek(1.0, 1.4, true, fps)).toBe(true);
    expect(needsSeek(1.0, 1.0, false, fps)).toBe(false);
    expect(needsSeek(1.0, 1.05, false, fps)).toBe(true);
  });

  it("builds an authenticated proxy URL", () => {
    expect(proxyUrl({ url: "http://h:1", token: "t k" }, "a/1")).toBe("http://h:1/media/a%2F1/proxy?token=t%20k");
  });
});

describe("timeline math", () => {
  it("converts between frames and pixels", () => {
    expect(framesToPx(30, fps, 60)).toBe(60);
    expect(pxToFrame(60, fps, 60)).toBe(30);
    expect(pxToFrame(-10, fps, 60)).toBe(0);
    expect(pxToFrame(framesToPx(45, { num: 30000, den: 1001 }, 80), { num: 30000, den: 1001 }, 80)).toBe(45);
  });

  it("snaps either clip edge to a nearby frame within eight pixels", () => {
    expect(snapClipFrame(64, 30, [60], fps, 60)).toEqual({
      startFrame: 60, guideFrame: 60, distancePx: 8,
    });
    expect(snapClipFrame(61, 30, [90], fps, 60)).toEqual({
      startFrame: 60, guideFrame: 90, distancePx: 2,
    });
    expect(snapClipFrame(65, 30, [60], fps, 60)).toBeNull();
  });

  it("clamps zoom and widens tick steps when zoomed out", () => {
    expect(clampZoom(1)).toBe(1);
    expect(clampZoom(0)).toBe(MIN_ZOOM);
    expect(clampZoom(9999)).toBe(400);
    const near = rulerTicks(20, fps, 100);
    const far = rulerTicks(20, fps, 10);
    expect(near[1]!.seconds).toBe(1);
    expect(far[1]!.seconds).toBe(10);
    expect(near[0]!.label).toBe("00:00");
    expect(near[2]!.label).toBe("00:02");
  });

  it("supports three-hour overviews with distinct hour labels and bounded ruler density", () => {
    const longFps = { num: 30000, den: 1001 };
    const seconds = 10800;
    expect(framesToPx(seconds * 30, fps, MIN_ZOOM)).toBeLessThan(400);
    for (const zoom of [0.05, MIN_ZOOM]) {
      const ticks = rulerTicks(seconds, longFps, zoom);
      expect(ticks.length).toBeLessThanOrEqual(10);
      expect(new Set(ticks.map((tick) => tick.label)).size).toBe(ticks.length);
      expect(ticks.some((tick) => tick.label.startsWith("02:"))).toBe(true);
      for (let i = 1; i < ticks.length; i++) expect(ticks[i]!.px - ticks[i - 1]!.px).toBeGreaterThanOrEqual(70);
      expect(pxToFrame(framesToPx(123456, longFps, zoom), longFps, zoom)).toBe(123456);
    }
    const multiDay = rulerTicks(48 * 3600, fps, MIN_ZOOM);
    expect(multiDay[1]!.px).toBeGreaterThanOrEqual(70);
    expect(multiDay.length).toBeLessThan(30);
  });
});

class FakeScheduler implements Scheduler {
  time = 0;
  private callbacks = new Map<number, () => void>();
  private next = 1;
  now = () => this.time;
  request = (cb: () => void) => {
    this.callbacks.set(this.next, cb);
    return this.next++;
  };
  cancel = (h: number) => void this.callbacks.delete(h);
  advance(ms: number) {
    this.time += ms;
    const pending = [...this.callbacks.values()];
    this.callbacks.clear();
    pending.forEach((cb) => cb());
  }
}

describe("PlayheadClock", () => {
  const make = (duration = 90) => {
    const scheduler = new FakeScheduler();
    const clock = new PlayheadClock(scheduler);
    clock.configure(fps, duration);
    return { scheduler, clock };
  };

  it("advances with elapsed time and the rate", () => {
    const { scheduler, clock } = make();
    clock.play();
    scheduler.advance(1000);
    expect(clock.position).toBeCloseTo(30);
    clock.setRate(2);
    scheduler.advance(500);
    expect(clock.position).toBeCloseTo(60);
  });

  it("stops at the end and restarts from the beginning", () => {
    const { scheduler, clock } = make();
    clock.play();
    scheduler.advance(5000);
    expect(clock.position).toBe(90);
    expect(clock.playing).toBe(false);
    clock.play();
    expect(clock.position).toBe(0);
    expect(clock.playing).toBe(true);
  });

  it("does not play an empty timeline and clamps seeks", () => {
    const empty = make(0);
    empty.clock.play();
    expect(empty.clock.playing).toBe(false);
    const { clock } = make();
    clock.seek(500);
    expect(clock.position).toBe(90);
    clock.seek(-5);
    expect(clock.position).toBe(0);
  });

  it("clamps the position when the timeline shrinks and notifies listeners", () => {
    const { scheduler, clock } = make();
    let ticks = 0;
    let states = 0;
    clock.onTick(() => ticks++);
    clock.onState(() => states++);
    clock.seek(80);
    clock.configure(fps, 50);
    expect(clock.position).toBe(50);
    clock.play();
    scheduler.advance(100);
    expect(states).toBeGreaterThan(0);
    expect(ticks).toBeGreaterThan(2);
  });

  it("pauses without drifting", () => {
    const { scheduler, clock } = make();
    clock.play();
    scheduler.advance(500);
    clock.pause();
    const at = clock.position;
    scheduler.advance(1000);
    expect(clock.position).toBe(at);
  });

  it("waits for all media holds and starts without counting the wait as playback", () => {
    const { scheduler, clock } = make();
    const first = Symbol(), second = Symbol(), start = Symbol();
    clock.play();
    scheduler.advance(100);
    clock.hold(first);
    clock.hold(second);
    scheduler.advance(1000);
    expect(clock.position).toBeCloseTo(3);
    clock.release(first);
    clock.startPending(start);
    clock.release(second);
    scheduler.advance(1000);
    expect(clock.position).toBeCloseTo(3);
    clock.startFinished(start);
    scheduler.advance(100);
    expect(clock.position).toBeCloseTo(6);
  });

  it("does not resume after the user pauses during a hold", () => {
    const { scheduler, clock } = make();
    const owner = Symbol();
    clock.play();
    clock.hold(owner);
    clock.pause();
    clock.release(owner);
    scheduler.advance(1000);
    expect(clock.playing).toBe(false);
    expect(clock.position).toBe(0);
  });

  it.each([60, 120, 144])("keeps elapsed time across 167 ready cuts at %i Hz", hz => {
    const { scheduler, clock } = make(6000);
    const cuts = Array.from({ length: 21 }, (_, i) =>
      [0, 15, 30, 45, 75, 105, 135, 180].map(frame => i * 255 + frame)).flat().slice(1);
    const visited: number[] = [];
    clock.onAdvance((from, to) => {
      const next = cuts[visited.length];
      return next !== undefined && from < next && next <= to ? next : to;
    });
    clock.onTick(() => {
      if (clock.position === cuts[visited.length]) visited.push(clock.position);
    });
    clock.play();
    for (let i = 1; i <= 180 * hz; i++) scheduler.advance(i * 1000 / hz - scheduler.now());
    expect(visited).toEqual(cuts);
    expect(clock.position).toBeCloseTo(5400, 6);
  });

  it("visits adjacent cuts in order after a late tick without rescaling prior time", () => {
    const { scheduler, clock } = make();
    clock.configure({ num: 30000, den: 1001 }, 90);
    clock.onAdvance((from, to) => [5, 6].find(frame => from < frame && frame <= to) ?? to);
    clock.play();
    scheduler.advance(240);
    expect(clock.position).toBe(5);
    clock.setRate(2);
    scheduler.advance(10);
    expect(clock.position).toBe(6);
    scheduler.advance(10);
    expect(clock.position).toBeCloseTo(280 * 30 / 1001, 8);
  });

  it.each(["pause", "seek", "hold", "start", "configure"])("drops the remainder of a cut on %s", action => {
    const { scheduler, clock } = make();
    clock.onAdvance((from, to) => from < 5 && to >= 5 ? 5 : to);
    clock.play();
    scheduler.advance(180);
    expect(clock.position).toBe(5);
    const owner = Symbol();
    if (action === "seek") clock.seek(20);
    else if (action === "configure") clock.configure(fps, 120);
    else {
      if (action === "pause") clock.pause();
      if (action === "hold") clock.hold(owner);
      if (action === "start") clock.startPending(owner);
      scheduler.advance(1000);
      expect(clock.position).toBe(5);
      if (action === "pause") clock.play();
      if (action === "hold") clock.release(owner);
      if (action === "start") clock.startFinished(owner);
    }
    scheduler.advance(100);
    expect(clock.position).toBeCloseTo(action === "seek" ? 23 : 8);
  });

  it("allows an advance guard to stop exactly at a boundary", () => {
    const { scheduler, clock } = make();
    const owner = Symbol();
    clock.onAdvance((from, to) => {
      if (from < 5 && to >= 5) { clock.hold(owner); return 5; }
      return to;
    });
    clock.play();
    scheduler.advance(500);
    expect(clock.position).toBe(5);
    expect(clock.buffering).toBe(true);
    clock.release(owner);
    scheduler.advance(100);
    expect(clock.position).toBeCloseTo(8);
  });

  it.each([{ num: 30, den: 1 }, { num: 30000, den: 1001 }])(
    "steps exactly one project frame at $num/$den fps, ignoring playback rate",
    (projectFps) => {
      const { clock, scheduler } = make();
      clock.configure(projectFps, 90);
      clock.setRate(2);
      clock.seek(10.75);
      clock.play();
      clock.stepFrame(1);
      expect(clock.playing).toBe(false);
      expect(clock.position).toBe(11);
      scheduler.advance(1000);
      expect(clock.position).toBe(11);
      clock.stepFrame(-1);
      expect(clock.position).toBe(10);
      clock.seek(10.75);
      clock.stepFrame(-1);
      expect(clock.position).toBe(9);
    },
  );

  it("clamps frame stepping to included frames, including empty and one-frame timelines", () => {
    const { clock } = make();
    clock.stepFrame(-1);
    expect(clock.position).toBe(0);
    clock.seek(89);
    clock.stepFrame(1);
    expect(clock.position).toBe(89);
    clock.seek(90);
    clock.stepFrame(-1);
    expect(clock.position).toBe(89);
    clock.seek(90);
    clock.stepFrame(1);
    expect(clock.position).toBe(89);
    for (const duration of [0, 1]) {
      clock.configure(fps, duration);
      clock.stepFrame(1);
      expect(clock.position).toBe(0);
      clock.stepFrame(-1);
      expect(clock.position).toBe(0);
    }
  });
});
