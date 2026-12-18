import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  dialogueRows, toEditorProject, toStoredProject, type Command, type Project, type StoredProject,
} from "@ve/schema";
import { MAX_SRT_BYTES, parseDialogueSrt, previewDialogueImport, validateProject, type PreviewDestination } from "@ve/timeline-core";

export const COMMAND_BODY_LIMIT = 8 * 1024 * 1024;
type ImportCommand = Extract<Command, { type: "ApplyDialogueImport" }>;
type DialogueState = Pick<StoredProject, "dialogueTracks" | "speakers">;
type Change = { from: DialogueState; to: DialogueState; fps: Project["settings"]["fps"] };
export type ImportChoices = {
  fileName: string;
  bySpeaker?: boolean;
  createSpeakers?: boolean;
  /** Zero-based source positions, independent of timeline ordering. */
  destinations?: ReadonlyMap<number, PreviewDestination>;
};

const command = (): ImportCommand => ({ type: "ApplyDialogueImport", token: randomUUID() });
const state = (project: Project): DialogueState => ({
  dialogueTracks: dialogueRows(project), speakers: "speakers" in project ? project.speakers : [],
});

function restore(project: Project, rows: DialogueState): Project {
  const stored = { ...toStoredProject(project), ...rows };
  return toEditorProject(stored) ?? stored;
}

const fits = (value: unknown) => Buffer.byteLength(JSON.stringify(value)) <= COMMAND_BODY_LIMIT;

// Every direction uses the same fixed-size command and receipt envelope.
function fitsHistory(before: Project, after: Project, handle: ImportCommand) {
  const attemptId = randomUUID();
  return fits({ attemptId, commands: [handle] }) && [before, after].every(project =>
    fits({ state: "done", attemptId, response: { project, inverse: [handle] } }));
}

/** One pending review per open project. The client can only request an exact, engine-owned change. */
export class DialogueImports {
  private pending?: { token: string; project: Project; change: Change };
  private history = new Map<string, Change>();

  cancel(token?: string) {
    if (!token || token === this.pending?.token) this.pending = undefined;
  }

  review(project: Project, text: string, options: ImportChoices) {
    this.cancel();
    if (Buffer.byteLength(text) > MAX_SRT_BYTES) throw new Error("Choose an SRT file no larger than 2 MiB.");
    const parsed = parseDialogueSrt(text, project.settings.fps, randomUUID);
    if (!parsed.ok) throw new Error(parsed.message);
    const overrides = new Map<string, PreviewDestination>();
    for (const [index, destination] of options.destinations ?? []) {
      const cue = parsed.cues[index];
      if (!cue) throw new Error("A mapped source line is missing.");
      overrides.set(cue.id, destination);
    }
    const preview = previewDialogueImport(parsed, project, { ...options, overrides });
    const from = state(project);
    const speakers = options.createSpeakers
      ? preview.analysis.suggestions.map(group => ({ id: randomUUID(), name: group.label })) : [];
    if (preview.blocked) {
      if (!fits({ preview, speakers, approval: null })) throw new Error("The review exceeds the command transfer limit.");
      return { preview, speakers, approval: null };
    }
    const speakerIds = new Map<string, string>();
    speakers.forEach((speaker, index) => {
      for (const id of preview.analysis.suggestions[index]!.cueIds) speakerIds.set(id, speaker.id);
    });
    const tracks = [...from.dialogueTracks];
    let order = tracks.reduce((max, row) => Math.max(max, row.order), -1);
    for (const row of preview.rows) {
      const cues = row.cues.map(cue => {
        const speakerId = speakerIds.get(cue.id);
        return speakerId ? { ...cue, speakerId } : { ...cue };
      });
      if (row.destination.kind === "new") {
        tracks.push({ id: randomUUID(), name: row.name, order: ++order, locked: false, burn: true, srt: true, cues });
      } else {
        const index = tracks.findIndex(track => track.id === row.destination.id);
        const target = tracks[index];
        if (!target || target.locked) throw new Error("The destination is missing or locked.");
        tracks[index] = { ...target, cues: [...target.cues, ...cues] };
      }
    }
    const to = { dialogueTracks: tracks, speakers: [...from.speakers, ...speakers] };
    const next = restore(project, to);
    const problem = validateProject(next);
    if (problem) throw new Error(problem.message);
    const approval = command();
    if (!fits({ preview, speakers, approval }) || !fitsHistory(project, next, approval)) {
      throw new Error("The import or its history exceeds the command transfer limit.");
    }
    this.pending = { token: approval.token, project, change: { from, to, fps: parsed.fps } };
    return { preview, speakers: structuredClone(speakers), approval };
  }

  plan(project: Project, token: string) {
    const pending = this.pending;
    const change = pending?.token === token && pending.project === project
      ? pending.change : this.history.get(token);
    if (!change || !isDeepStrictEqual(project.settings.fps, change.fps) ||
      !isDeepStrictEqual(state(project), change.from)) return null;
    const next = { ...restore(project, change.to), updatedAt: new Date().toISOString() };
    const inverse = command();
    if (!fitsHistory(project, next, inverse)) return { error: "The import or its history exceeds the command transfer limit." };
    return {
      next, inverse,
      confirmed: () => {
        this.cancel();
        this.history.delete(token);
        this.history.set(inverse.token, { from: change.to, to: change.from, fps: change.fps });
      },
    };
  }
}
