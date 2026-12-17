import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyDialogueText, buildTranscript, createEmptyProject } from "@ve/timeline-core";
import { CommandsRequestSchema, StoredProjectSchema, toStoredProject } from "@ve/schema";
import { BACKUP_FILE, PROJECT_FILE, readProject, writeProject } from "./projectStore.js";

// The editor can only adopt the lossless single-lane subset for now.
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
    expect(opened.project.captionCues).toEqual(version === 1 ? emptyCues : [cue]);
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
    proposed, { ...proposed, schemaVersion: 10 }, { ...proposed, captionCues: [] },
    { ...base, dialogueTracks: [] }, { ...base, captionCues: [{ ...cue, endOffset: 30000 }] },
    { ...toStoredProject({ ...base, captionCues: [cue] }), speakers: [{ id: "s", name: "Host" }] },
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
