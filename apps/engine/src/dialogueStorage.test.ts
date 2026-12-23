import { randomUUID } from "node:crypto";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { ProjectResponseSchema, ProjectOperationSchema, CommandsResponseSchema, CommandOperationSchema } from "@ve/schema";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyCommands, applyDialogueText, buildTranscript, createEmptyProject } from "@ve/timeline-core";
import { CommandsRequestSchema, StoredProjectSchema, toStoredProject } from "@ve/schema";
import { BACKUP_FILE, PROJECT_FILE, readProject, writeProject } from "./projectStore.js";

const base = createEmptyProject({
  id: "fixture", name: "Dialogue", width: 640, height: 360,
  fps: { num: 30000, den: 1001 }, now: "2026-12-17T00:00:00.000Z",
});
const { captionCues: emptyCues, textTracks: emptyTitles, ...common } = base;
const cue = { id: "a", start: 0, end: 30, text: "Jo: Hello" };
const proposed = {
  ...common, schemaVersion: 9, textTracks: emptyTitles, speakers: [{ id: "jo", name: "Jo" }],
  dialogueTracks: [{
    id: "d1", name: "Dialogue", order: 0, locked: false, burn: true, srt: true,
    cues: [{ ...cue, speakerId: "jo", endOffset: 30000 },
      { id: "b", start: 30, end: 30, endOffset: 30000, text: "Hi" }],
  }],
};

async function inFolder(run: (folder: string) => Promise<void>) {
  const folder = await mkdtemp(path.join(os.tmpdir(), "ve-dialogue-"));
  try { await run(folder); }
  finally { await rm(folder, { recursive: true, force: true }); }
}

describe("pre-upgrade project compatibility", () => {
  it("round-trips a foreground edit and its inverse without touching timing or speakers", async () => inFolder(async folder => {
    const original = StoredProjectSchema.parse(proposed);
    const edit = { type: "SetDialogueColor", trackId: "d1", cueId: "a", color: "#00ff00" } as const;
    expect(CommandsRequestSchema.safeParse({ commands: [{ ...edit, color: "bad" }], attemptId: randomUUID() }).success).toBe(false);
    const result = applyCommands(original, [edit]);
    if (!result.ok) throw new Error(result.error.message);
    await writeProject(folder, result.project);
    const reopened = (await readProject(folder)).project;
    const expected = structuredClone(original.dialogueTracks);
    expected[0]!.cues[0]!.style = { color: edit.color };
    expect(reopened).toMatchObject({ dialogueTracks: expected });
    const undone = applyCommands(reopened, result.inverse);
    if (!undone.ok) throw new Error(undone.error.message);
    expect(undone.project).toMatchObject({ dialogueTracks: original.dialogueTracks });
    expect(applyCommands(undone.project, undone.inverse)).toMatchObject({ ok: true, project: { dialogueTracks: expected } });
    original.dialogueTracks[0]!.locked = true;
    expect(applyCommands(original, [edit])).toMatchObject({ ok: false, error: { code: "TRACK_LOCKED" } });
  }));
  it("preserves complete multi-row data through a wording edit, inverse, redo and JSON reload", async () => inFolder(async folder => {
    const original = StoredProjectSchema.parse({ ...proposed, dialogueTracks: [
      { id: "other", name: "Dialogue", order: 1, locked: true, burn: false, srt: true,
        cues: [{ ...cue, id: "locked" }] },
      { ...proposed.dialogueTracks[0], style: { bold: true }, cues: [
        { ...proposed.dialogueTracks[0]!.cues[0], style: { color: "#aaccee" } },
        proposed.dialogueTracks[0]!.cues[1],
      ] },
    ] });
    const entries = buildTranscript(original);
    expect(entries.map(item => [item.trackId, item.id, item.locked])).toEqual([
      ["d1", "a", false], ["other", "locked", true], ["d1", "b", false],
    ]);
    const edit = { type: "SetDialogueText", trackId: entries[0]!.trackId, cueId: entries[0]!.id, text: "Jo: Updated" } as const;
    const rows = original.dialogueTracks;
    expect(applyDialogueText(rows, { ...edit, trackId: "other", cueId: "locked" }))
      .toMatchObject({ ok: false, error: { code: "TRACK_LOCKED" } });
    expect(applyDialogueText(rows, { ...edit, cueId: "locked" }))
      .toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });
    expect(applyDialogueText(rows, { ...edit, text: " " }))
      .toMatchObject({ ok: false, error: { code: "INVALID_CAPTION" } });
    const expected = structuredClone(original);
    expected.dialogueTracks[1]!.cues[0]!.text = edit.text;
    const result = applyDialogueText(rows, edit);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.rows[0]).toBe(rows[0]);
    expect(result.rows[1]!.cues[1]).toBe(rows[1]!.cues[1]);
    const file = path.join(folder, "fixture.json");
    await writeFile(file, JSON.stringify({ ...original, dialogueTracks: result.rows }));
    const restored = StoredProjectSchema.parse(JSON.parse(await readFile(file, "utf8")));
    expect(restored).toEqual(expected);
    const undoCommand = CommandsRequestSchema.parse({ commands: result.inverse }).commands[0]!;
    if (undoCommand.type !== "SetDialogueText") throw new Error("Wrong inverse");
    const undone = applyDialogueText(restored.dialogueTracks, undoCommand);
    if (!undone.ok) throw new Error(undone.error.message);
    expect(undone.rows).toEqual(rows);
    expect(applyDialogueText(undone.rows, undone.inverse[0]!)).toEqual(result);
    expect(rows[1]!.cues[0]!.text).toBe(cue.text);
  }));

  it("keeps complete Dialogue through live receipts, undo, redo, reopen and backup recovery", () => inFolder(async folder => {
    const original = StoredProjectSchema.parse({ ...proposed, textTracks: [{ id: "titles", name: "Titles", order: 0,
        visible: true, locked: false, clips: [], srt: false, style: { bold: true } }], dialogueTracks: [
      { ...proposed.dialogueTracks[0], style: { bold: true } },
      { ...proposed.dialogueTracks[0], id: "other", order: 1, locked: true, burn: false,
        cues: [{ ...cue, id: "locked", style: { color: "#aaccee" } }] },
    ] });
    await writeProject(folder, original);
    await expect(writeProject(folder, base)).rejects.toMatchObject({ code: "SAVE_FAILED" });
    const app = await buildApp(loadConfig({ ENGINE_DATA_DIR: path.join(folder, "engine"), ENGINE_TOKEN: "secret" }));
    const headers = { "x-engine-token": "secret" };
    const post = (url: string, payload: object) => app.inject({ method: "POST", url, headers, payload });
    const get = async (url: string) => (await app.inject({ method: "GET", url, headers })).json();
    const open = async () => {
      const attemptId = randomUUID();
      const response = ProjectResponseSchema.parse((await post("/project/open", { folder, attemptId })).json());
      expect(ProjectOperationSchema.parse(await get("/project/operations/" + attemptId))).toEqual({ state: "done", attemptId, response });
      return response;
    };
    const send = async (commands: unknown[]) => {
      const attemptId = randomUUID();
      const response = CommandsResponseSchema.parse((await post("/project/commands", { commands, attemptId })).json());
      expect(CommandOperationSchema.parse(await get("/project/command-operations/" + attemptId))).toEqual({ state: "done", attemptId, response });
      expect((await readProject(folder)).project).toEqual(response.project);
      return response;
    };
    try {
      expect((await open()).project).toEqual(original);
      expect(ProjectResponseSchema.parse(await get("/project")).project).toEqual(original);
      const blocked = await app.inject({ method: "POST", url: "/project/export", headers });
      expect(blocked.json().error.code).toBe("INVALID_EXPORT_SETTINGS");
      const edit = { type: "SetDialogueText", trackId: "d1", cueId: "a", text: "Updated" };
      for (const command of [
        { ...edit, trackId: "other", cueId: "locked" }, { ...edit, cueId: "missing" },
        { type: "RemoveTextTrack", trackId: "titles" },
        { type: "RemoveCaptionCue", cueId: "a" }, { type: "SetProjectFps", fps: { num: 24, den: 1 } },
      ]) {
        const rejected = await post("/project/commands", { commands: [edit, command] });
        expect(rejected.statusCode).toBeGreaterThanOrEqual(400);
        expect(rejected.statusCode).toBeLessThan(500);
        expect((await readProject(folder)).project).toEqual(original);
      }
      const result = await send([edit]);
      const expected = structuredClone(original);
      expected.dialogueTracks[0]!.cues[0]!.text = edit.text;
      expect({ ...result.project, updatedAt: original.updatedAt }).toEqual(expected);
      const undo = await send(result.inverse);
      expect({ ...undo.project, updatedAt: original.updatedAt }).toEqual(original);
      const redo = await send(undo.inverse);
      expect({ ...redo.project, updatedAt: original.updatedAt }).toEqual(expected);
      await post("/project/close", {});
      expect((await open()).project).toEqual(redo.project);
      await post("/project/close", {});
      await writeFile(path.join(folder, PROJECT_FILE), "broken");
      expect(await open()).toMatchObject({ recoveredFromBackup: true, project: undo.project });
    } finally { await app.close(); }
  }));

  it.each([1, 2, 3, 4, 5, 6, 7, 8])("opens v%s without rewriting the source", version => inFolder(async folder => {
    const original = JSON.stringify({
      ...common, schemaVersion: version,
      ...(version >= 2 && { captionCues: [cue] }),
      ...(version >= 3 && { textTracks: emptyTitles }),
    });
    const file = path.join(folder, PROJECT_FILE);
    await writeFile(file, original);
    const opened = await readProject(folder);
    expect(opened.migratedFromVersion).toBe(version);
    expect(opened.project).toMatchObject({ captionCues: version === 1 ? emptyCues : [cue] });
    expect(await readFile(file, "utf8")).toBe(original);
    await writeProject(folder, opened.project);
    const saved = JSON.parse(await readFile(file, "utf8"));
    expect(saved.schemaVersion).toBe(9);
    expect(saved).not.toHaveProperty("captionCues");
    expect(saved.dialogueTracks).toEqual(version === 1 ? [] : [{
      id: "legacy-dialogue", name: "Dialogue", order: 0, locked: false, burn: true, srt: true, cues: [cue],
    }]);
    expect(await readProject(folder)).toEqual({ project: opened.project, recoveredFromBackup: false });
    expect(await readFile(path.join(folder, BACKUP_FILE), "utf8")).toBe(original);
  }));

  it("round-trips concurrent and SRT-only data and rejects invalid dialogue", () => {
    expect(StoredProjectSchema.parse(JSON.parse(JSON.stringify(proposed)))).toEqual(proposed);
    const row = proposed.dialogueTracks[0]!;
    for (const cues of [
      [cue, cue], [{ ...cue, speakerId: "unknown" }], [{ ...cue, start: 30 }],
      [{ ...cue, endOffset: 500500 }], [{ ...cue, startOffset: -1 }],
      [{ ...cue, start: 30, endOffset: 1 }], [{ ...cue, endOffset: 1.5 }],
    ]) {
      expect(StoredProjectSchema.safeParse({ ...proposed, dialogueTracks: [{ ...row, cues }] }).success).toBe(false);
    }
    expect(StoredProjectSchema.safeParse({ ...proposed, captionCues: [] }).success).toBe(false);
  });

  it.each([
    { ...proposed, schemaVersion: 10 }, { ...proposed, captionCues: [] },
    { ...base, dialogueTracks: [] }, { ...base, captionCues: [{ ...cue, endOffset: 30000 }] },
  ])("protects unsupported main data from older backup fallback", data => inFolder(async folder => {
    const main = path.join(folder, PROJECT_FILE), backup = path.join(folder, BACKUP_FILE);
    await writeFile(main, JSON.stringify(data));
    await writeFile(backup, JSON.stringify(base));
    await expect(readProject(folder)).rejects.toMatchObject({ code: "UNSUPPORTED_PROJECT_VERSION" });
    await expect(writeProject(folder, base)).rejects.toMatchObject({ code: "SAVE_FAILED" });
    expect(await readFile(main, "utf8")).toBe(JSON.stringify(data));
    expect(await readFile(backup, "utf8")).toBe(JSON.stringify(base));
  }));

  it("demonstrates why the rolling backup cannot protect the original after two saves", () => inFolder(async folder => {
    const original = JSON.stringify({ ...base, schemaVersion: 7, captionCues: [cue] });
    await writeFile(path.join(folder, PROJECT_FILE), original);
    const { project } = await readProject(folder);
    await writeProject(folder, project);
    const backup = path.join(folder, BACKUP_FILE);
    expect(await readFile(backup, "utf8")).toBe(original);
    await writeProject(folder, { ...project, name: "Second save" });
    expect(JSON.parse(await readFile(backup, "utf8"))).toEqual(toStoredProject(project));
  }));
});
