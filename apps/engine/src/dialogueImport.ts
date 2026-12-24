import { randomUUID } from "node:crypto";
import type { SubtitleSource } from "@ve/schema";
import { describeSubtitle, readSubtitle, storeSubtitle } from "./subtitleSources.js";
import { isDeepStrictEqual } from "node:util";
import {
  dialogueRows, toEditorProject, toStoredProject, type Command, type Project, type StoredProject,
} from "@ve/schema";
import { allocateTimedTextRows, defaultTitle, MAX_SRT_BYTES, parseDialogueSrt, previewDialogueImport, validateProject, type PreviewDestination } from "@ve/timeline-core";

export const COMMAND_BODY_LIMIT = 8 * 1024 * 1024;
type ImportCommand = Extract<Command, { type: "ApplyDialogueImport" }>;
type DialogueState = Pick<StoredProject, "dialogueTracks" | "speakers" | "subtitleSources"> & Partial<Pick<StoredProject, "textTracks">>;
type Change = { from: DialogueState; to: DialogueState; fps: Project["settings"]["fps"] };
export type ImportChoices = {
  fileName: string;
  target?: string;
  title?: boolean;
  bySpeaker?: boolean;
  createSpeakers?: boolean;
  /** Zero-based source positions, independent of timeline ordering. */
  destinations?: ReadonlyMap<number, PreviewDestination>;
};

const command = (): ImportCommand => ({ type: "ApplyDialogueImport", token: randomUUID() });

function titleRowName(base: string, index: number, count: number) {
  if (count === 1) return base;
  const suffix = " " + (index + 1);
  // Leave room for numbering without splitting a surrogate pair at the limit.
  return base.slice(0, 80 - suffix.length).replace(/[\uD800-\uDBFF]$/, "").trimEnd() + suffix;
}
const state = (project: Project): DialogueState => ({
  subtitleSources: project.subtitleSources,
  dialogueTracks: dialogueRows(project), speakers: "speakers" in project ? project.speakers : [],
});

function restore(project: Project, rows: DialogueState): Project {
  const stored = { ...toStoredProject(project), ...rows };
  if (!stored.subtitleSources) delete stored.subtitleSources;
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
  private pending?: { token: string; project: Project; change: Change; source?: SubtitleSource; text?: string };
  private history = new Map<string, Change>();

  forget(tokens: readonly string[]) {
    for (const token of tokens) this.history.delete(token);
  }

  cancel(token?: string) {
    if (!token || token === this.pending?.token) this.pending = undefined;
  }

  prepareSource(project: Project, input: { name: string; text: string } | { remove: string }) {
    this.cancel();
    const from = state(project);
    const sources = from.subtitleSources ?? [];
    if ("remove" in input) {
      const remaining = sources.filter(item => item.id !== input.remove);
      if (remaining.length === sources.length) throw new Error("Subtitle source no longer exists.");
      return this.prepare(project, from, { ...from, subtitleSources: remaining.length ? remaining : undefined }, {}, []);
    }
    const source = describeSubtitle(project, input.name, input.text);
    if (sources.some(item => item.hash === source.hash)) throw new Error("This SRT is already in Assets.");
    const approval = this.prepare(project, from, { ...from, subtitleSources: [...sources, source] }, {}, []);
    Object.assign(this.pending!, { source, text: input.text });
    return approval;
  }

  async verifySource(folder: string, token: string) {
    const pending = this.pending;
    if (pending?.token !== token || !pending.source) return;
    if (pending.text !== undefined) await storeSubtitle(folder, pending.source, pending.text);
    else await readSubtitle(folder, pending.source);
  }

  review(project: Project, text: string, options: ImportChoices, source?: SubtitleSource) {
    this.cancel();
    if (Buffer.byteLength(text) > MAX_SRT_BYTES) throw new Error("Choose an SRT file no larger than 2 MiB.");
    const parsed = parseDialogueSrt(text, project.settings.fps, randomUUID);
    if (!parsed.ok) throw new Error(parsed.message);
    const overrides = new Map<string, PreviewDestination>();
    if (options.target && !options.title) for (const cue of parsed.cues) overrides.set(cue.id, { kind: "existing", id: options.target });
    for (const [index, destination] of options.destinations ?? []) {
      const cue = parsed.cues[index];
      if (!cue) throw new Error("A mapped source line is missing.");
      overrides.set(cue.id, destination);
    }
    const preview = previewDialogueImport(parsed, project, { ...options, overrides });
    const from = state(project);
    if (options.title) {
      if (options.bySpeaker || options.createSpeakers || overrides.size) throw new Error("Speaker options require Dialogue.");
      const target = project.textTracks.find(track => track.id === options.target);
      if (options.target && (!target || target.locked)) throw new Error("Choose an unlocked Text track.");
      if (preview.srtOnlyCount || parsed.cues.some(cue => cue.startOffset || cue.endOffset)) {
        throw new Error("Choose Subtitles (optional burn-in) to preserve these timings. Text clips require positive whole-frame intervals.");
      }
      // An explicit destination keeps its identity. Display lanes handle simultaneous clips.
      const groups = target ? [parsed.cues] : allocateTimedTextRows(parsed.cues);
      const base = preview.rows[0]!.name;
      preview.rows = groups.map((cues, index) => {
        const name = target?.name ?? titleRowName(base, index, groups.length);
        const destination: PreviewDestination = target ? { kind: "existing", id: target.id }
          : { kind: "new", id: randomUUID(), name };
        return { destination, name, cues, locked: false, conflicts: [] };
      });
      preview.impact.newRows = target ? 0 : groups.length;
      preview.impact.existingRowsReceivingCues = target ? 1 : 0;

      // Build the approved snapshot from the reviewed rows. Higher orders appear first.
      const first = project.textTracks.reduce((order, item) => Math.max(order, item.order + 1), 0);
      const planned = preview.rows.map(({ destination, name, cues }, index) => {
        const track = target ?? { id: destination.id, name, locked: false, visible: true, clips: [],
          order: first + groups.length - 1 - index };
        const clips = cues.map(cue => ({ ...defaultTitle(project, cue.start, cue.id), text: cue.text, durationFrames: cue.end - cue.start }));
        return { ...track, clips: [...track.clips, ...clips] };
      });
      const textTracks = target ? project.textTracks.map(t => t === target ? planned[0]! : t) : [...project.textTracks, ...planned];
      const prior = { ...from, textTracks: project.textTracks };
      const approval = this.prepare(project, prior, { ...from, textTracks }, preview, []);
      if (source) this.pending!.source = source;
      const style = planned[0]!.clips.at(-1)!.style;
      const titleSummary = `${planned[0]!.visible ? "Visible in video" : "Hidden from video"} · centered white ${style.fontFamily} ${style.fontSize} px. Existing styles are preserved.`;
      return { preview, speakers: [], approval, titleSummary };
    }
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
    const to = { ...from, dialogueTracks: tracks, speakers: [...from.speakers, ...speakers] };
    const approval = this.prepare(project, from, to, preview, speakers);
    if (source) this.pending!.source = source;
    return { preview, speakers: structuredClone(speakers), approval };
  }

  private prepare(project: Project, from: DialogueState, to: DialogueState, preview: unknown, speakers: StoredProject["speakers"]) {
    const next = restore(project, to);
    const problem = validateProject(next);
    if (problem) throw new Error(problem.message);
    const approval = command();
    if (!fits({ preview, speakers, approval }) || !fitsHistory(project, next, approval)) {
      throw new Error("The import or its history exceeds the command transfer limit.");
    }
    this.pending = { token: approval.token, project, change: { from, to, fps: project.settings.fps } };
    return approval;
  }

  planDelete(project: Project, request: Extract<Command, { type: "DeleteTimedTextTrack" }>) {
    const { projectId, updatedAt, kind, trackId, count } = request;
    const stale = { error: "The track changed. Review its contents before deleting it." };
    if (project.id !== projectId || project.updatedAt !== updatedAt || count < 1) return stale;
    const from = state(project);
    if (kind === "text") from.textTracks = project.textTracks;
    const rows = from.textTracks ?? from.dialogueTracks;
    const matches = rows.filter(row => row.id === trackId);
    const row = matches[0];
    if (!row || matches.length !== 1 || ("clips" in row ? row.clips : row.cues).length !== count) return stale;
    if (row.locked) return { error: "Unlock this track before deleting it." };
    const to = from.textTracks
      ? { ...from, textTracks: from.textTracks.filter(item => item.id !== trackId) }
      : { ...from, dialogueTracks: from.dialogueTracks.filter(item => item.id !== trackId) };
    return this.transition(project, { from, to, fps: project.settings.fps });
  }

  planTrack(project: Project, request: Extract<Command, { type: "ChangeDialogueTrack" }>) {
    const from = state(project);
    const rows = [...from.dialogueTracks];
    const { trackId, change } = request;
    const index = rows.findIndex(row => row.id === trackId);
    const row = rows[index];
    if (change.action === "add") {
      if (row) return { error: "That Dialogue track already exists." };
      const order = rows.reduce((next, item) => Math.max(next, item.order + 1), 0);
      rows.push({ id: trackId, order, name: change.name, locked: false, burn: true, srt: true, cues: [] });
    } else {
      if (!row) return { error: "The selected Dialogue track no longer exists." };
      if (row.locked && change.action !== "lock") return { error: "Unlock the Dialogue track first." };
      if (change.action === "remove") {
        if (row.cues.length) return { error: "Only empty Dialogue tracks can be removed." };
        rows.splice(index, 1);
      } else rows[index] = change.action === "lock" ? { ...row, locked: change.locked } : { ...row, name: change.name };
    }
    return this.transition(project, { from, to: { ...from, dialogueTracks: rows }, fps: project.settings.fps });
  }

  plan(project: Project, token: string) {
    const pending = this.pending;
    const change = pending?.token === token && pending.project === project
      ? pending.change : this.history.get(token);
    if (!change || !isDeepStrictEqual(project.settings.fps, change.fps) ||
      !isDeepStrictEqual(change.from.textTracks ? { ...state(project), textTracks: project.textTracks } : state(project), change.from)) return null;
    return this.transition(project, change, token);
  }

  private transition(project: Project, change: Change, token?: string) {
    const next = { ...restore(project, change.to), updatedAt: new Date().toISOString() };
    const inverse = command();
    if (!fitsHistory(project, next, inverse)) return { error: "The import or its history exceeds the command transfer limit." };
    return {
      next, inverse,
      confirmed: () => {
        this.cancel();
        if (token) this.history.delete(token);
        this.history.set(inverse.token, { from: change.to, to: change.from, fps: change.fps });
      },
    };
  }
}
