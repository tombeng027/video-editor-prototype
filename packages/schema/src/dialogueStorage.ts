import { z } from "zod";
import { CaptionCueSchema, captionCuesError } from "./captions.js";
import {
  ProjectSchema, SCHEMA_VERSION, TextStyleSchema, TextTrackSchema, TrackNameSchema,
  type Project, type SingleLaneProject,
} from "./project.js";

/** Native row snapshots use the same version on disk and over the API. */
export const STORAGE_VERSION = 9 as const;
const id = z.string().min(1);
const frame = z.number().int().nonnegative();
const offset = z.number().int().refine(value => value !== 0).optional();
const style = TextStyleSchema.partial().extend({
  outline: TextStyleSchema.shape.outline.nullable(),
  shadow: TextStyleSchema.shape.shadow.nullable(),
  background: TextStyleSchema.shape.background.nullable(),
}).strict().optional();
export const DialogueCueSchema = z.strictObject({
  id, start: frame, end: frame, text: CaptionCueSchema.shape.text,
  startOffset: offset, endOffset: offset, speakerId: id.optional(), style,
});
const row = z.strictObject({
  id, name: TrackNameSchema, order: frame, locked: z.boolean(), burn: z.boolean(),
  srt: z.boolean(), style, cues: z.array(DialogueCueSchema),
});

export const StoredProjectSchema = ProjectSchema.omit({ captionCues: true }).extend({
  schemaVersion: z.literal(STORAGE_VERSION),
  textTracks: z.array(TextTrackSchema.extend({ srt: z.boolean().optional(), style }).strict()),
  speakers: z.array(z.strictObject({ id, name: TrackNameSchema })),
  dialogueTracks: z.array(row),
}).strict().superRefine((project, ctx) => {
  const problem = (message: string) => ctx.addIssue({ code: "custom", message });
  const speakers = new Set(project.speakers.map(speaker => speaker.id));
  if (speakers.size !== project.speakers.length) problem("Duplicate speaker ID.");
  const trackIds = new Set<string>(), orders = new Set<number>(), cues = new Set<string>();
  const { num, den } = project.settings.fps;
  if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den) || num <= 0 || den <= 0) return;
  const rate = BigInt(num);
  const unit = 1000n * BigInt(project.settings.fps.den);
  function ticks(value: number, residual = 0) {
    if (!Number.isSafeInteger(value) || !Number.isSafeInteger(residual)) return 0n;
    const delta = BigInt(residual);
    if (2n * delta < -unit || 2n * delta >= unit) problem("Offset outside nearest-frame bounds.");
    return BigInt(value) * unit + delta;
  }
  const milliseconds = (value: bigint) => (value + rate / 2n) / rate;
  for (const track of project.dialogueTracks) {
    if (trackIds.has(track.id) || orders.has(track.order)) problem("Duplicate dialogue row ID or order.");
    trackIds.add(track.id);
    orders.add(track.order);
    for (const item of track.cues) {
      if (cues.has(item.id)) problem("Duplicate dialogue cue ID.");
      cues.add(item.id);
      if (item.speakerId !== undefined && !speakers.has(item.speakerId)) problem("Unknown speaker.");
      const start = ticks(item.start, item.startOffset), end = ticks(item.end, item.endOffset);
      if (start < 0n || end <= start || milliseconds(end) <= milliseconds(start)) {
        problem("Dialogue needs a positive SRT interval starting at or after zero.");
      }
    }
  }
});
export type StoredProject = z.infer<typeof StoredProjectSchema>;
export const LiveProjectSchema = z.discriminatedUnion("schemaVersion", [ProjectSchema.strict(), StoredProjectSchema]);

export const LEGACY_DIALOGUE_ID = "legacy-dialogue";

function defaultRow(cues: SingleLaneProject["captionCues"]) {
  return { id: LEGACY_DIALOGUE_ID, name: "Dialogue", order: 0, locked: false, burn: true, srt: true, cues };
}

export function dialogueRows(project: Pick<SingleLaneProject, "captionCues"> | Pick<StoredProject, "dialogueTracks">): StoredProject["dialogueTracks"] {
  if ("dialogueTracks" in project) return project.dialogueTracks;
  return project.captionCues.length ? [defaultRow(project.captionCues)] : [];
}

export function toStoredProject(project: Project): StoredProject {
  if (project.schemaVersion === STORAGE_VERSION) return StoredProjectSchema.parse(project);
  const { captionCues, ...rest } = project;
  return StoredProjectSchema.parse({
    ...rest, schemaVersion: STORAGE_VERSION, speakers: [],
    dialogueTracks: dialogueRows({ captionCues }),
  });
}

/** Refuse any conversion that would discard row metadata or unsupported timing. */
export function toEditorProject(stored: StoredProject): SingleLaneProject | null {
  const { dialogueTracks, speakers, ...rest } = stored;
  if (speakers.length || dialogueTracks.length > 1 ||
    rest.textTracks.some(track => track.srt !== undefined || track.style !== undefined)) return null;
  const track = dialogueTracks[0];
  const captionCues = track?.cues ?? [];
  if (track) {
    const defaults = defaultRow([]);
    if (!captionCues.length || track.id !== defaults.id || track.name !== defaults.name ||
      track.order !== defaults.order || track.locked || !track.burn || !track.srt || track.style !== undefined ||
      captionCues.some(item => item.speakerId !== undefined || item.style !== undefined ||
        item.startOffset !== undefined || item.endOffset !== undefined) || captionCuesError(captionCues)) return null;
  }
  return { ...rest, schemaVersion: SCHEMA_VERSION, captionCues };
}
