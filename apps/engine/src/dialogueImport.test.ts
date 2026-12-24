import { randomUUID } from "node:crypto";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { readSubtitle } from "./subtitleSources.js";
import os from "node:os";
import path from "node:path";
import Fastify from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CommandOperationSchema, CommandsResponseSchema, type Command } from "@ve/schema";
import { MAX_SRT_BYTES } from "@ve/timeline-core";
import { ProjectSession } from "./session.js";
import { COMMAND_BODY_LIMIT, DialogueImports } from "./dialogueImport.js";
import { RecentProjects } from "./recent.js";
import { registerProjectRoutes } from "./projectRoutes.js";
import { BACKUP_FILE, PROJECT_FILE, readProject } from "./projectStore.js";

const text = [
  "00:00:00,000 --> 00:00:02,000\nJo: Ready?",
  "00:00:01,001 --> 00:00:01,002\nJo: Yes.",
  "00:00:02,000 --> 00:00:03,000\nHello",
].join("\n\n");
const options = { fileName: "Talk.srt", bySpeaker: true, createSpeakers: true };
const old = { id: "old", start: 0, end: 30, text: "Manual" };
let root: string, folder: string, session: ProjectSession;
let app: ReturnType<typeof Fastify>;
const main = () => readFile(path.join(folder, PROJECT_FILE), "utf8");
const post = (commands: Command[], attemptId = randomUUID()) =>
  app.inject({ method: "POST", url: "/project/commands", payload: { commands, attemptId } });

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "ve-import-"));
  folder = path.join(root, "test");
  const recent = new RecentProjects(path.join(root, "recent.json"));
  session = new ProjectSession(recent);
  app = Fastify();
  registerProjectRoutes(app, session, recent, { onOpened: async () => {}, onClosed: async () => {} }, root);
  await session.create({ folder, name: "Test", width: 640, height: 360, fps: { num: 30, den: 1 } });
  expect(await session.apply([{ type: "AddCaptionCue", cue: old }])).toMatchObject({ ok: true });
});
afterEach(async () => {
  await app.close();
  await rm(root, { recursive: true, force: true });
});

describe("reviewed SRT transaction", () => {
  it("adds an empty track, respects its lock and releases an abandoned redo", async () => {
    const request = { type: "ChangeDialogueTrack", trackId: "new" } as const;
    const added = await session.apply([{ ...request, change: { action: "add", name: "Guests" } }]);
    if (!added.ok) throw new Error(added.error.message);
    const locked = await session.apply([{ ...request, change: { action: "lock", locked: true } }]);
    if (!locked.ok) throw new Error(locked.error.message);
    expect(await session.apply([{ ...request, change: { action: "remove" } }])).toMatchObject({ ok: false });
    expect(await session.apply(locked.inverse)).toMatchObject({ ok: true });
    const undone = await session.apply(added.inverse);
    if (!undone.ok) throw new Error(undone.error.message);
    expect(undone.project).toMatchObject({ captionCues: [old] });
    const redo = undone.inverse[0]!;
    if (redo.type !== "ApplyDialogueImport") throw new Error("Expected transaction");
    session.forgetDialogueHistory([redo.token]);
    expect(await session.apply([redo])).toMatchObject({ ok: false });
  });
  it("reviews frame rounding, allows occupied rows and rejects sub-frame titles", async () => {
    const { id: projectId, updatedAt } = session.open!.project;
    const payload = { projectId, updatedAt, text: "00:00:00,111 --> 00:00:01,000\nTitle",
      fileName: "Intro.srt", title: true, bySpeaker: false, createSpeakers: false };
    const url = "/project/dialogue/review";
    const review = await app.inject({ method: "POST", url, payload });
    expect(review.json()).toMatchObject({ maxShiftMs: 11, titleSummary: expect.stringContaining("Visible in video") });
    const added = await session.apply([review.json().approval]);
    if (!added.ok) throw new Error(added.error.message);
    expect(added.project).toMatchObject({ captionCues: [old], textTracks: [{ name: "Intro",
      clips: [{ timelineStart: 3, durationFrames: 27, text: "Title" }] }] });
    const target = added.project.textTracks[0]!.id;
    const same = await session.reviewDialogueImport(payload.text, { ...payload, target });
    expect(same.preview.impact.newRows).toBe(0);
    await expect(session.reviewDialogueImport(text, payload)).rejects.toThrow(/Subtitles/);
    expect(await session.apply(added.inverse)).toMatchObject({ ok: true, project: { captionCues: [old], textTracks: [] } });
  });
  const overlappingTitles = [
    "00:00:09,000 --> 00:00:12,000\nD",
    "00:00:03,000 --> 00:00:06,000\nB",
    "00:00:05,000 --> 00:00:08,000\nC",
    "00:00:01,000 --> 00:00:04,000\nA",
  ].join("\n\n");
  const titleOptions = { fileName: "Interview.srt", title: true, bySpeaker: false, createSpeakers: false };
  it.each(["text", "subtitle"] as const)("guards populated %s deletion and restores the full row on Undo", async kind => {
    const review = await session.reviewDialogueImport(kind === "text" ? overlappingTitles : text,
      kind === "text" ? titleOptions : options);
    const initial = await session.apply([review.approval!]);
    if (!initial.ok) throw new Error(initial.error.message);
    const project = initial.project;
    if (!("dialogueTracks" in project) && kind === "subtitle") throw new Error("Expected subtitle rows");
    const row = kind === "subtitle" && "dialogueTracks" in project ? project.dialogueTracks.at(-1)! : project.textTracks[0]!;
    const count = "clips" in row ? row.clips.length : row.cues.length;
    const request = { type: "DeleteTimedTextTrack", kind, trackId: row.id, count,
      projectId: project.id, updatedAt: project.updatedAt } as const;
    const before = await main();
    expect((await session.apply([{ ...request, count: count + 1 }])).ok).toBe(false);
    expect((await session.apply([{ ...request, updatedAt: "stale" }])).ok).toBe(false);
    expect(await main()).toEqual(before);
    const deleted = await session.apply([request]);
    if (!deleted.ok) throw new Error(deleted.error.message);
    const saved = JSON.parse(await main());
    const key = kind === "text" ? "textTracks" : "dialogueTracks";
    expect(saved[key]).toEqual(JSON.parse(before)[key].filter((item: { id: string }) => item.id !== row.id));
    const undone = await session.apply(deleted.inverse);
    if (!undone.ok) throw new Error(undone.error.message);
    expect(JSON.parse(await main())[key]).toEqual(JSON.parse(before)[key]);
    const redone = await session.apply(undone.inverse);
    if (!redone.ok) throw new Error(redone.error.message);
    expect(JSON.parse(await main())[key]).toEqual(saved[key]);
    const restored = await session.apply(redone.inverse);
    if (!restored.ok) throw new Error(restored.error.message);
    const locked = await session.apply([kind === "text" ? { type: "UpdateTextTrack", trackId: row.id, locked: true }
      : { type: "ChangeDialogueTrack", trackId: row.id, change: { action: "lock", locked: true } }]);
    if (!locked.ok) throw new Error(locked.error.message);
    expect((await session.apply([{ ...request, updatedAt: locked.project.updatedAt }])).ok).toBe(false);
  });

  it("keeps managed SRTs portable and independent of reviewed placements and undo", async () => {
    const snapshot = () => ({ projectId: session.open!.project.id, updatedAt: session.open!.project.updatedAt });
    const before = await main();
    const action = { name: "Talk.srt", text: overlappingTitles };
    const request = await app.inject({ method: "POST", url: "/project/subtitle-source", payload: { ...snapshot(), action } });
    expect(await main()).toBe(before);
    const added = await session.apply([request.json()]);
    if (!added.ok) throw new Error(added.error.message);
    const source = added.project.subtitleSources![0]!;
    expect(added.project.textTracks).toHaveLength(0);
    await expect(session.prepareSubtitleSource(action, snapshot())).rejects.toThrow();
    const moved = path.join(root, "moved");
    await cp(folder, moved, { recursive: true });
    expect(await readSubtitle(moved, source)).toBe(overlappingTitles);
    expect(await readProject(moved)).toMatchObject({ project: { subtitleSources: [source] } });
    const review = () => session.reviewDialogueImport("", titleOptions, undefined, source.id);
    const placed = await session.apply([(await review()).approval!]);
    if (!placed.ok) throw new Error(placed.error.message);
    expect(placed.project.textTracks).toHaveLength(2);
    const removed = await session.apply([await session.prepareSubtitleSource({ remove: source.id }, snapshot())]);
    if (!removed.ok) throw new Error(removed.error.message);
    expect(removed.project.subtitleSources?.length ?? 0).toBe(0);
    expect(removed.project.textTracks).toEqual(placed.project.textTracks);
    const recovery = path.join(root, "recovery");
    await cp(folder, recovery, { recursive: true });
    await writeFile(path.join(recovery, PROJECT_FILE), "{");
    const recovered = await readProject(recovery);
    expect(recovered).toMatchObject({ recoveredFromBackup: true, project: { subtitleSources: [source] } });
    expect(await readSubtitle(recovery, recovered.project.subtitleSources![0]!)).toBe(overlappingTitles);
    expect((await session.apply(removed.inverse)).ok).toBe(true);
    const multi = await session.reviewDialogueImport(text, options);
    expect((await session.apply([multi.approval!])).ok).toBe(true);
    expect((await readProject(folder)).project.subtitleSources).toEqual([source]);
    const pending = await review();
    const unchanged = await main();
    await writeFile(path.join(folder, "subtitles", source.hash + ".srt"), "changed");
    expect((await session.apply([pending.approval!])).ok).toBe(false);
    await expect(review()).rejects.toThrow();
    expect(await main()).toBe(unchanged);
  });

  it("reviews fresh Title rows in timeline order, preserves locked work and restores all rows in one Undo/Redo", async () => {
    const seed = await session.reviewDialogueImport("00:00:00,000 --> 00:00:05,000\nManual", titleOptions);
    const initial = await session.apply([seed.approval!]);
    if (!initial.ok) throw new Error(initial.error.message);
    const trackId = initial.project.textTracks[0]!.id;
    const targeted = await session.reviewDialogueImport(overlappingTitles, { ...titleOptions, target: trackId });
    expect(targeted.preview.impact).toMatchObject({ newRows: 0, existingRowsReceivingCues: 1 });
    const placed = await session.apply([targeted.approval!]);
    if (!placed.ok) throw new Error(placed.error.message);
    const reopened = (await readProject(folder)).project;
    expect(reopened.textTracks).toHaveLength(1);
    expect(reopened.textTracks[0]!.clips[0]).toEqual(initial.project.textTracks[0]!.clips[0]);
    expect(reopened.textTracks[0]!.clips.slice(1).map(c => c.timelineStart).sort((a,b) => a-b)).toEqual([30, 90, 150, 270]);
    expect((await session.apply(placed.inverse)).ok).toBe(true);
    expect((await session.apply([{ type: "UpdateTextTrack", trackId, locked: true }])).ok).toBe(true);
    const before = await main();
    const { id: projectId, updatedAt, textTracks } = session.open!.project;
    const payload = { projectId, updatedAt, text: overlappingTitles, ...titleOptions };
    const review = await app.inject({ method: "POST", url: "/project/dialogue/review", payload });
    expect(review.json()).toMatchObject({ count: 4, preservedTitles: 1, preservedDialogue: 1, maxShiftMs: 0,
      rows: [{ name: "Interview 1", count: 3, fresh: true }, { name: "Interview 2", count: 1, fresh: true }] });
    expect(await main()).toBe(before);
    const saved = CommandsResponseSchema.parse((await post([review.json().approval])).json());
    const ordered = [...saved.project.textTracks].sort((a, b) => b.order - a.order);
    expect(ordered.slice(2)).toEqual(textTracks);
    expect(ordered.slice(0, 2).map(t => [t.name, t.clips.map(c => [c.text, c.timelineStart, c.durationFrames])])).toEqual([
      ["Interview 1", [["A", 30, 90], ["C", 150, 90], ["D", 270, 90]]],
      ["Interview 2", [["B", 90, 90]]],
    ]);
    expect(saved.project).toMatchObject({ captionCues: [old] });
    expect((await readProject(folder)).project).toEqual(saved.project);
    expect(saved.inverse).toHaveLength(1);
    const undo = CommandsResponseSchema.parse((await post(saved.inverse)).json());
    expect(undo.project.textTracks).toEqual(textTracks);
    const redo = CommandsResponseSchema.parse((await post(undo.inverse)).json());
    expect(redo.project.textTracks).toEqual(saved.project.textTracks);
  });

  it("numbers simultaneous Titles within name limits and rejects canceled or stale approval", async () => {
    const source = Array(3).fill("00:00:00,000 --> 00:00:01,000\nSame").join("\n\n");
    const before = await main();
    const review = await session.reviewDialogueImport(source, { ...titleOptions, fileName: "x".repeat(77) + "🌱z.srt" });
    expect(review.preview.rows.map(row => row.name)).toEqual([1, 2, 3].map(i => "x".repeat(77) + " " + i));
    expect(review.preview.impact.newRows).toBe(3);
    session.cancelDialogueImport(review.approval!.token);
    expect((await session.apply([review.approval!])).ok).toBe(false);
    expect(await main()).toBe(before);
    const next = await session.reviewDialogueImport(source, titleOptions);
    expect((await session.apply([{ type: "SetDialogueText", trackId: "legacy-dialogue", cueId: old.id, text: "Changed" }])).ok).toBe(true);
    expect((await session.apply([next.approval!])).ok).toBe(false);
    expect((await readProject(folder)).project.textTracks).toEqual([]);
  });

  it("previews additive impact, rejects occupied destinations and cancels the exact approval", async () => {
    const before = await main();
    const { id: projectId, updatedAt } = session.open!.project;
    const payload = { projectId, updatedAt, text, ...options };
    const url = "/project/dialogue/review";
    const blocked = await app.inject({ method: "POST", url, payload: { ...payload, target: "legacy-dialogue" } });
    expect(blocked.json()).toMatchObject({ approval: null, rows: [{ conflicts: 1 }] });
    const review = await app.inject({ method: "POST", url, payload });
    expect(review.json()).toMatchObject({ count: 3, preservedDialogue: 1, timingChanges: 0,
      srtOnly: 1, speakers: ["Jo"], rows: [{ name: "Jo", count: 2 }, { name: "Unassigned", count: 1 }] });
    const { approval } = review.json();
    await app.inject({ method: "POST", url: "/project/dialogue/cancel", payload: { token: approval.token } });
    expect(await session.apply([approval])).toMatchObject({ ok: false });
    expect(await main()).toEqual(before);
  });
  it("applies the reviewed data once, recovers the receipt and reverses the format transition in one step", async () => {
    const before = await main();
    const review = await session.reviewDialogueImport(text, options);
    const approval = review.approval!;
    const ids = review.preview.rows.flatMap(row => row.cues.map(cue => cue.id));
    review.preview.rows[0]!.cues[0]!.text = "Changed after review";
    review.speakers[0]!.name = "Wrong";
    expect(await main()).toBe(before);
    const attemptId = randomUUID();
    const response = await post([approval], attemptId);
    const saved = CommandsResponseSchema.parse(response.json());
    expect(saved.inverse).toHaveLength(1);
    const receipt = await app.inject({ method: "GET", url: "/project/command-operations/" + attemptId });
    expect(CommandOperationSchema.parse(receipt.json())).toEqual({ state: "done", attemptId, response: saved });
    expect((await post([approval], attemptId)).statusCode).toBe(409);
    expect((await post([approval])).statusCode).toBe(422);
    expect(await readFile(path.join(folder, BACKUP_FILE), "utf8")).toBe(before);
    const project = saved.project;
    if (!("dialogueTracks" in project)) throw new Error("Expected native rows");
    expect(project.speakers).toMatchObject([{ name: "Jo" }]);
    expect(project.dialogueTracks).toMatchObject([
      { cues: [old] },
      { name: "Jo", cues: [{ id: ids[0], text: "Jo: Ready?", speakerId: project.speakers[0]!.id },
        { id: ids[1], startOffset: 30, endOffset: 60 }] },
      { name: "Unassigned", cues: [{ id: ids[2], text: "Hello" }] },
    ]);
    expect((await readProject(folder)).project).toEqual(project);
    const undo = CommandsResponseSchema.parse((await post(saved.inverse)).json());
    expect(undo.project).toMatchObject({ schemaVersion: 8, captionCues: [old] });
    expect((await readProject(folder)).project).toEqual(undo.project);
    expect((await post(saved.inverse)).statusCode).toBe(422);
    const redo = CommandsResponseSchema.parse((await post(undo.inverse)).json());
    expect({ ...redo.project, updatedAt: project.updatedAt }).toEqual(project);
    await session.openFolder(folder);
    expect(session.open?.project).toEqual(redo.project);
    expect((await post(redo.inverse)).statusCode).toBe(422);
  });

  it("rejects cancellation, superseded choices, extra commands and intervening edits", async () => {
    const original = await main();
    const first = (await session.reviewDialogueImport(text, options)).approval!;
    session.cancelDialogueImport(first.token);
    expect((await post([first])).statusCode).toBe(422);
    const second = (await session.reviewDialogueImport(text, options)).approval!;
    const latest = (await session.reviewDialogueImport(text, { fileName: "Talk.srt" })).approval!;
    expect((await post([second])).statusCode).toBe(422);
    expect((await post([latest, latest])).statusCode).toBe(422);
    expect(await main()).toBe(original);
    await session.apply([{ type: "SetCaptionCue", cue: { ...old, text: "Revised" } }]);
    const edited = await main();
    expect((await post([latest])).statusCode).toBe(422);
    expect(await main()).toBe(edited);
  });

  it("blocks conflicting destinations and rejects oversized input before saving", async () => {
    const original = await main();
    const review = await session.reviewDialogueImport(text, {
      ...options, destinations: new Map([[0, { kind: "existing", id: "legacy-dialogue" }]]),
    });
    expect(review.preview.blocked).toBe(true);
    expect(review.approval).toBeNull();
    await expect(session.reviewDialogueImport("x".repeat(MAX_SRT_BYTES + 1), options)).rejects.toThrow("2 MiB");
    const oversized = { ...session.open!.project, name: "x".repeat(COMMAND_BODY_LIMIT) };
    expect(() => new DialogueImports().review(oversized, text, options)).toThrow("transfer limit");
    expect(await main()).toBe(original);
  });

  it("appends to an explicit free row without creating speakers and respects later edits", async () => {
    const review = await session.reviewDialogueImport(text, {
      fileName: "Talk.srt", destinations: new Map([[2, { kind: "existing", id: "legacy-dialogue" }]]),
    });
    const saved = CommandsResponseSchema.parse((await post([review.approval!])).json());
    expect(saved.project).toMatchObject({ speakers: [], dialogueTracks: [
      { cues: [old, { text: "Hello" }] }, { name: "Talk", cues: [{ text: "Jo: Ready?" }, { text: "Jo: Yes." }] },
    ] });
    const edit = CommandsResponseSchema.parse((await post([{
      type: "SetDialogueText", trackId: "legacy-dialogue", cueId: old.id, text: "Later correction",
    }])).json());
    expect((await post(saved.inverse)).statusCode).toBe(422);
    expect((await post(edit.inverse)).statusCode).toBe(200);
    const undo = CommandsResponseSchema.parse((await post(saved.inverse)).json());
    expect(undo.project).toMatchObject({ schemaVersion: 8, captionCues: [old] });
  });

  it("does not adopt or consume an inverse when the saved main differs from the session", async () => {
    const review = await session.reviewDialogueImport(text, options);
    const saved = CommandsResponseSchema.parse((await post([review.approval!])).json());
    const file = path.join(folder, PROJECT_FILE);
    const expected = await main();
    const external = JSON.stringify({ ...JSON.parse(expected), name: "External edit" });
    await writeFile(file, external);
    const failed = await post(saved.inverse);
    expect(failed.json()).toMatchObject({ outcome: "not-applied", error: { code: "SAVE_FAILED" } });
    expect(await main()).toBe(external);
    expect(session.open?.project).toEqual(saved.project);
    await writeFile(file, expected);
    expect((await post(saved.inverse)).statusCode).toBe(200);
  });

  it("keeps locked Dialogue intact and restores existing speakers and offsets after a second import", async () => {
    const first = await session.reviewDialogueImport(text, options);
    const saved = CommandsResponseSchema.parse((await post([first.approval!])).json());
    const project = saved.project;
    if (!("dialogueTracks" in project)) throw new Error("Expected native rows");
    const row = project.dialogueTracks[1]!;
    row.locked = true;
    row.style = { italic: true };
    await writeFile(path.join(folder, PROJECT_FILE), JSON.stringify(project));
    await session.openFolder(folder);
    const later = "00:00:04,000 --> 00:00:05,000\nLater";
    const blocked = await session.reviewDialogueImport(later, {
      fileName: "Later.srt", destinations: new Map([[0, { kind: "existing", id: row.id }]]),
    });
    expect(blocked.approval).toBeNull();
    const fresh = await session.reviewDialogueImport(later, { fileName: "Later.srt" });
    const imported = CommandsResponseSchema.parse((await post([fresh.approval!])).json());
    const undo = CommandsResponseSchema.parse((await post(imported.inverse)).json());
    expect({ ...undo.project, updatedAt: project.updatedAt }).toEqual(project);
  });
});
