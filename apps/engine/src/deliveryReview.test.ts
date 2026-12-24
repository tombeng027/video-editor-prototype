import { describe, expect, it, vi } from "vitest";
import { DeliveryReviewRequests } from "../../client/src/deliveryReviewRequests.js";
import { DEFAULT_EXPORT_SETTINGS, toStoredProject } from "@ve/schema";
import { createEmptyProject, serializePlannedSrt } from "@ve/timeline-core";
import { DeliveryReview } from "./deliveryReview.js";

function fixture() {
  const original = createEmptyProject({ id: "p", name: "Review", width: 640, height: 360, fps: { num: 60, den: 1 } });
  original.captionCues = [{ id: "a", text: "One", start: 1, end: 2 }];
  const project = toStoredProject(original);
  const row = project.dialogueTracks[0]!;
  project.dialogueTracks.push({ ...row, id: "second", order: 1, cues: [{ id: "b", text: "Two", start: 1, end: 3 }] });
  const session = { version: 1, open: { folder: "test", project, recoveredFromBackup: false } };
  const choices = { video: false, srt: "combined" as const, settings: { ...DEFAULT_EXPORT_SETTINGS } };
  return { session, choices, guard: new DeliveryReview(session) };
}

describe("delivery review lifetime", () => {
  it("isolates repeated revision 1 across reopen with delayed messages in both directions", async () => {
    const { guard, choices } = fixture();
    const publish = vi.fn();
    const old = new DeliveryReviewRequests(guard.dialogId, publish);
    let release!: () => void;
    const delayed = new Promise<void>(resolve => { release = resolve; });
    const previous = guard.review(old.dialogId, 1, choices);
    const lateReply = old.refresh(async () => {
      await delayed;
      return structuredClone(previous);
    });
    const lateRequest = old.refresh(async (id, revision) => {
      await delayed;
      return guard.review(id, revision, choices);
    });
    old.close();
    const current = new DeliveryReviewRequests(guard.reopen(), publish);
    expect(current.dialogId).not.toBe(old.dialogId);
    expect(() => guard.consume(previous.token, choices, "accept-warnings")).toThrow(/expired/);
    const safe = { ...choices, srt: "per-track" as const };
    await current.refresh(async (id, revision) => structuredClone(guard.review(id, revision, safe)));
    const ready = publish.mock.lastCall![0];
    expect(ready).toMatchObject({ status: "ready", review: { revision: 1, dialogId: current.dialogId, plan: { issues: [] } } });
    publish.mockClear();
    release();
    await Promise.all([lateReply, lateRequest]);
    guard.close(old.dialogId);
    expect(publish).not.toHaveBeenCalled();
    expect(() => guard.consume(previous.token, choices, "accept-warnings")).toThrow(/expired/);
    expect(guard.consume(ready.review.token, safe, "start").plan.subtitles).toHaveLength(2);
  });

  it("rejects a misrouted reply even when both dialogs are at revision 1", async () => {
    const { guard, choices } = fixture();
    const previous = guard.review(guard.dialogId, 1, choices);
    guard.close(guard.dialogId);
    const publish = vi.fn();
    const current = new DeliveryReviewRequests(guard.reopen(), publish);
    await current.refresh(async () => previous);
    expect(publish).toHaveBeenLastCalledWith({ status: "failed", error: expect.any(Error) });
    await current.refresh(async (id, revision) => guard.review(id, revision, choices));
    expect(publish).toHaveBeenLastCalledWith({ status: "ready", review: expect.objectContaining({ revision: 2 }) });
  });

  it("ignores late and duplicate requests without retiring the latest token", () => {
    const { guard, choices } = fixture();
    const latest = guard.review(guard.dialogId, 2, { ...choices, srt: "per-track" });
    expect(latest.revision).toBe(2);
    for (const revision of [1, 2, 2.5, NaN, Infinity]) {
      expect(() => guard.review(guard.dialogId, revision, choices)).toThrow(/expired/);
    }
    guard.consume(latest.token, { ...choices, srt: "per-track" }, "start");
    expect(() => guard.review(guard.dialogId, 1, choices)).toThrow(/expired/);
  });

  it("keeps the newest revision after a failed rebuild and rejects work after close", () => {
    const { guard, choices } = fixture();
    expect(() => guard.review(guard.dialogId, 3, { ...choices, overrides: [{ kind: "dialogue", trackId: "missing" }] })).toThrow(/stale/);
    expect(() => guard.review(guard.dialogId, 2, choices)).toThrow(/expired/);
    guard.close(guard.dialogId);
    expect(() => guard.review(guard.dialogId, 4, choices)).toThrow(/expired/);
  });

  it("requires a fresh burn-in decision after rate or track changes", () => {
    const { guard, session } = fixture();
    const project = session.open.project;
    project.tracks = [{ id: "audio", kind: "audio", order: 0, locked: false, muted: false, clips: [{
      id: "clip", assetId: "synthetic", timelineStart: 0, sourceIn: 0, sourceOut: 8, speed: 1, audioLinked: false,
    }] }];
    const draft = { video: true, srt: "off" as const,
      settings: { ...DEFAULT_EXPORT_SETTINGS, frameRate: "30" as const, burnCaptions: true },
      overrides: [{ kind: "dialogue" as const, trackId: project.dialogueTracks[0]!.id, burn: true }] };
    const risk = guard.review(guard.dialogId, 1, draft);
    expect(risk.plan.issues).toMatchObject([{ code: "FRAME_RATE_LOSS", entries: [{ id: "a" }] }]);
    const restored = { ...draft, settings: { ...draft.settings, frameRate: "project" as const } };
    expect(() => guard.consume(risk.token, restored, "accept-warnings")).toThrow(/expired/);
    const safe = guard.review(guard.dialogId, 2, restored);
    expect(guard.consume(safe.token, restored, "start").plan.issues).toEqual([]);
    const again = guard.review(guard.dialogId, 3, draft);
    draft.overrides[0]!.burn = false;
    expect(guard.isCurrent(again.token, draft)).toBe(false);
    expect(guard.review(guard.dialogId, 4, draft).plan.issues).toEqual([]);
  });

  it("accepts only the latest review even with identical counts and timestamps", () => {
    const { guard, choices, session } = fixture();
    const old = guard.review(guard.dialogId, 1, choices);
    session.open.project = structuredClone(session.open.project);
    session.open.project.dialogueTracks[1]!.cues[0]!.id = "replacement";
    expect(guard.isCurrent(old.token, choices)).toBe(false);
    const current = guard.review(guard.dialogId, 2, choices);
    expect(current.plan.issues).toHaveLength(1);
    expect(old.plan.issues).toHaveLength(1);
    expect(() => guard.consume(old.token, choices, "accept-warnings")).toThrow(/expired/);
    expect(guard.isCurrent(current.token, choices)).toBe(true);
    const result = guard.consume(current.token, choices, "accept-warnings");
    expect(result.plan.subtitles[0]!.entries.map(entry => entry.id)).toContain("replacement");
    expect(serializePlannedSrt(result.plan, result)).toHaveLength(1);
    expect(() => guard.consume(current.token, choices, "accept-warnings")).toThrow(/expired/);
  });

  it("discards altered choices, failed rebuilds and dismissed reviews", () => {
    const { guard, choices } = fixture();
    const first = guard.review(guard.dialogId, 1, choices);
    choices.settings.frameRate = "30";
    expect(() => guard.consume(first.token, choices, "accept-warnings")).toThrow(/expired/);
    choices.settings.frameRate = "project";
    expect(guard.isCurrent(first.token, choices)).toBe(false);
    const second = guard.review(guard.dialogId, 2, choices);
    expect(() => guard.review(guard.dialogId, 3, { ...choices, overrides: [{ kind: "dialogue", trackId: "missing" }] })).toThrow(/stale/);
    expect(guard.isCurrent(second.token, choices)).toBe(false);
    const third = guard.review(guard.dialogId, 4, choices);
    guard.close(guard.dialogId);
    expect(guard.isCurrent(third.token, choices)).toBe(false);
  });

  it("rejects a reopened session and a superseded response even for the same draft", () => {
    const { guard, choices, session } = fixture();
    const old = guard.review(guard.dialogId, 1, choices);
    const latest = guard.review(guard.dialogId, 2, choices);
    expect(guard.isCurrent(old.token, choices)).toBe(false);
    expect(guard.isCurrent(latest.token, choices)).toBe(true);
    session.version++;
    expect(guard.isCurrent(latest.token, choices)).toBe(false);
  });

  it("keeps the private plan intact and never accepts errors or reuses a rejected start", () => {
    const { guard, choices } = fixture();
    const review = guard.review(guard.dialogId, 1, choices);
    review.plan.issues.length = 0;
    expect(() => guard.consume(review.token, choices, "start")).toThrow(/accept/);
    expect(() => guard.consume(review.token, choices, "accept-warnings")).toThrow(/expired/);
    const invalid = { ...choices, video: true };
    const blocked = guard.review(guard.dialogId, 2, invalid);
    expect(() => guard.consume(blocked.token, invalid, "accept-warnings")).toThrow(/EMPTY_VIDEO/);
    const safe = { ...choices, srt: "per-track" as const };
    const ready = guard.review(guard.dialogId, 3, safe);
    expect(guard.consume(ready.token, safe, "start").acceptWarnings).toBe(false);
  });
});
