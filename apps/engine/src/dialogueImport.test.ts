import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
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
