import { CaptionCueSchema, type Command, type CommandError, type StoredProject } from "@ve/schema";

type DialogueEdit = Extract<Command, { type: "SetDialogueText" }>;
type Rows = StoredProject["dialogueTracks"];

/** Replace words in one confirmed cue. Timing, speaker, styling and row order survive. */
export function applyDialogueText(rows: Rows, command: DialogueEdit):
  | { ok: true; rows: Rows; inverse: DialogueEdit[] }
  | { ok: false; error: CommandError } {
  const row = rows.find(item => item.id === command.trackId);
  const cue = row?.cues.find(item => item.id === command.cueId);
  if (!row || !cue) return { ok: false, error: { code: "NOT_FOUND", message: "Dialogue cue not found on this track." } };
  if (row.locked) return { ok: false, error: { code: "TRACK_LOCKED", message: "Unlock the dialogue track first." } };
  if (!CaptionCueSchema.shape.text.safeParse(command.text).success) {
    return { ok: false, error: { code: "INVALID_CAPTION", message: "Enter nonblank caption text up to 2,000 characters." } };
  }
  const cues = row.cues.map(item => item === cue ? { ...item, text: command.text } : item);
  return {
    ok: true,
    rows: rows.map(item => item === row ? { ...item, cues } : item),
    inverse: [{ ...command, text: cue.text }],
  };
}
