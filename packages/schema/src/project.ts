import { z } from "zod";
import { ClipAnimationsSchema } from "./animations.js";
import { ClipZoomsSchema } from "./zoom.js";
import { CaptionCueSchema, hasUnsupportedCaptionControls } from "./captions.js";
import { RegionalAnimationSchema } from "./animationLibrary.js";

export const SCHEMA_VERSION = 8 as const;

export const RationalSchema = z.object({
  num: z.number().int().positive(),
  den: z.number().int().positive(),
});
export type Rational = z.infer<typeof RationalSchema>;

const frames = z.number().int().nonnegative();

export const TransformSchema = z.object({
  x: z.number().min(-10).max(10),
  y: z.number().min(-10).max(10),
  scale: z.number().min(0.01).max(10),
  opacity: z.number().min(0).max(1),
});
export type Transform = z.infer<typeof TransformSchema>;

export const ClipCropSchema = z.object({
  left: z.number().min(0).max(0.9),
  top: z.number().min(0).max(0.9),
  right: z.number().min(0).max(0.9),
  bottom: z.number().min(0).max(0.9),
}).refine((crop) => crop.left + crop.right < 0.95 && crop.top + crop.bottom < 0.95, {
  message: "Crop must retain more than 5% of the source width and height.",
});
export type ClipCrop = z.infer<typeof ClipCropSchema>;

export const CanvasSizeSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export const AssetSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["video", "audio", "image"]),
  name: z.string(),
  mediaMode: z.enum(["reference", "copy"]),
  sourcePath: z.string(),
  contentHash: z.string(),
  // Native frames in `fps`; audio uses a 1000/1 (millisecond) timebase;
  // images have fps null and this is the default clip length in project frames.
  durationFrames: z.number().int().positive(),
  fps: RationalSchema.nullable(),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  hasAudio: z.boolean(),
  proxyPath: z.string().nullable(),
});
export type Asset = z.infer<typeof AssetSchema>;

export const ClipSpeedSchema = z.number().min(0.25).max(4);
/** Linear gain for the clip's own sound; omitted means 1 (100%). */
export const ClipVolumeSchema = z.number().min(0).max(1);

export const ClipSchema = z.object({
  id: z.string().min(1),
  assetId: z.string().min(1),
  timelineStart: frames,
  sourceIn: frames,
  sourceOut: frames,
  speed: ClipSpeedSchema,
  audioLinked: z.boolean(),
  linkedClipId: z.string().optional(),
  transform: TransformSchema.optional(),
  crop: ClipCropSchema.optional(),
  animations: ClipAnimationsSchema.optional(),
  regionalAnimation: RegionalAnimationSchema.optional(),
  zoomRanges: ClipZoomsSchema.optional(),
  volume: ClipVolumeSchema.optional(),
});
export type Clip = z.infer<typeof ClipSchema>;

export const TrackKindSchema = z.enum(["video", "overlay", "audio"]);
export type TrackKind = z.infer<typeof TrackKindSchema>;
export const TrackNameSchema = z.string().trim().min(1).max(80);

export const TrackSchema = z.object({
  id: z.string().min(1),
  name: TrackNameSchema.optional(),
  kind: TrackKindSchema,
  order: z.number().int().nonnegative(),
  muted: z.boolean(),
  locked: z.boolean(),
  clips: z.array(ClipSchema),
});
export type Track = z.infer<typeof TrackSchema>;

export const TEXT_FONTS = ["Arial", "Georgia", "Times New Roman", "Courier New", "Verdana"] as const;
const textColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const TextOutlineSchema = z.object({
  color: textColor, width: z.number().min(0).max(40),
});
export type TextOutline = z.infer<typeof TextOutlineSchema>;
export const TextShadowSchema = z.object({
  color: textColor, opacity: z.number().min(0).max(1), blur: z.number().min(0).max(80),
  offsetX: z.number().min(-200).max(200), offsetY: z.number().min(-200).max(200),
});
export type TextShadow = z.infer<typeof TextShadowSchema>;
export const TextBackgroundSchema = z.object({
  color: textColor, opacity: z.number().min(0).max(1), padding: z.number().min(0).max(80),
});
export type TextBackground = z.infer<typeof TextBackgroundSchema>;
export const TextStyleSchema = z.object({
  fontFamily: z.enum(TEXT_FONTS), fontSize: z.number().min(8).max(400),
  color: textColor, bold: z.boolean(), italic: z.boolean(),
  align: z.enum(["left", "center", "right"]),
  outline: TextOutlineSchema.optional(), shadow: TextShadowSchema.optional(), background: TextBackgroundSchema.optional(),
});
export const TextRunSchema = z.object({
  text: z.string().min(1).max(2000).refine((value) => !value.includes("\r") && !hasUnsupportedCaptionControls(value)),
  bold: z.boolean(), italic: z.boolean(),
});
export type TextRun = z.infer<typeof TextRunSchema>;
export const TextClipSchema = z.object({
  id: z.string().min(1), timelineStart: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  durationFrames: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  text: z.string().max(2000).refine((value) => value.trim().length > 0 && !hasUnsupportedCaptionControls(value)),
  style: TextStyleSchema, transform: TransformSchema, width: z.number().min(0.05).max(2),
  runs: z.array(TextRunSchema).min(1).max(2000).optional(),
}).refine((clip) => !clip.runs || clip.runs.map((run) => run.text).join("") === clip.text,
  { message: "Formatted text runs must exactly match the text content.", path: ["runs"] });
export type TextClip = z.infer<typeof TextClipSchema>;
export const TextTrackSchema = z.object({
  id: z.string().min(1), name: TrackNameSchema, order: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  visible: z.boolean(), locked: z.boolean(), clips: z.array(TextClipSchema),
});
export type TextTrack = z.infer<typeof TextTrackSchema>;

export const SubtitleSourceSchema = z.strictObject({
  id: z.uuid(),
  name: z.string().trim().min(1).max(255).regex(/^[^\\/\p{Cc}]+\.srt$/iu),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
});
export type SubtitleSource = z.infer<typeof SubtitleSourceSchema>;

export const ProjectSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: z.string().min(1),
  name: z.string().min(1),
  settings: z.object({
    fps: RationalSchema,
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    fpsFromFirstImport: z.boolean(),
  }),
  assets: z.array(AssetSchema),
  subtitleSources: z.array(SubtitleSourceSchema).refine(rows =>
    new Set(rows.map(row => row.id)).size === rows.length &&
    new Set(rows.map(row => row.hash)).size === rows.length, "Duplicate subtitle source.").optional(),
  tracks: z.array(TrackSchema),
  captionCues: z.array(CaptionCueSchema),
  textTracks: z.array(TextTrackSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SingleLaneProject = z.infer<typeof ProjectSchema>;
export type Project = SingleLaneProject | import("./dialogueStorage.js").StoredProject;

const LegacyProjectSchema = ProjectSchema.omit({ captionCues: true, textTracks: true }).extend({ schemaVersion: z.literal(1) });
const Version2ProjectSchema = ProjectSchema.omit({ textTracks: true }).extend({ schemaVersion: z.literal(2) });
const Version6ZoomSchema = z.strictObject({
  version: z.literal(1),
  startPercent: z.number().finite(),
  endPercent: z.number().finite(),
  startScale: z.number().min(0.25).max(4),
  endScale: z.number().min(0.25).max(4),
}).refine((zoom) => zoom.startPercent < zoom.endPercent);
const Version6ClipSchema = ClipSchema.omit({ zoomRanges: true }).extend({ zoom: Version6ZoomSchema.optional() });
const Version6TrackSchema = TrackSchema.extend({ clips: z.array(Version6ClipSchema) });
const Version6ProjectSchema = ProjectSchema.extend({
  schemaVersion: z.literal(6),
  tracks: z.array(Version6TrackSchema),
});

function hasVersion7ZoomRanges(input: unknown): boolean {
  if (typeof input !== "object" || input === null || !("tracks" in input) || !Array.isArray(input.tracks)) return false;
  return input.tracks.some((track: unknown) => {
    if (typeof track !== "object" || track === null || !("clips" in track) || !Array.isArray(track.clips)) return false;
    return track.clips.some((clip: unknown) => typeof clip === "object" && clip !== null && "zoomRanges" in clip);
  });
}

function hasRegionalAnimation(input: unknown): boolean {
  if (typeof input !== "object" || input === null || !("tracks" in input) || !Array.isArray(input.tracks)) return false;
  return input.tracks.some((track: unknown) => {
    if (typeof track !== "object" || track === null || !("clips" in track) || !Array.isArray(track.clips)) return false;
    return track.clips.some((clip: unknown) => typeof clip === "object" && clip !== null && "regionalAnimation" in clip);
  });
}

/** Only saved-project loading migrates older versions; API payloads must use the current schema. */
export function parseStoredProject(input: unknown):
  | { ok: true; project: SingleLaneProject; migrated: boolean }
  | { ok: false; code: "CORRUPT" | "UNSUPPORTED_PROJECT_VERSION"; message: string } {
  const version = z.object({ schemaVersion: z.number().int() }).safeParse(input);
  if (!version.success) return { ok: false, code: "CORRUPT", message: "Project schema version is missing or invalid." };
  if (![1, 2, 3, 4, 5, 6, 7, SCHEMA_VERSION].includes(version.data.schemaVersion)) {
    return { ok: false, code: "UNSUPPORTED_PROJECT_VERSION", message: `Project schema version ${version.data.schemaVersion} is not supported. Use an app that supports this project version; no files were changed.` };
  }
  if (version.data.schemaVersion < 8 && hasRegionalAnimation(input)) {
    return { ok: false, code: "CORRUPT", message: "Older project versions cannot contain regional animations." };
  }
  if (version.data.schemaVersion === 7) {
    const old = ProjectSchema.extend({ schemaVersion: z.literal(7) }).safeParse(input);
    return old.success ? { ok: true, migrated: true, project: { ...old.data, schemaVersion: SCHEMA_VERSION } }
      : { ok: false, code: "CORRUPT", message: `Invalid project fields: ${old.error.issues[0]?.message}` };
  }
  if (version.data.schemaVersion < 3 && typeof input === "object" && input !== null && "textTracks" in input) {
    return { ok: false, code: "CORRUPT", message: "Older project versions cannot contain text tracks." };
  }
  if (version.data.schemaVersion === 3 || version.data.schemaVersion === 4 || version.data.schemaVersion === 5) {
    const old = ProjectSchema.extend({ schemaVersion: z.union([z.literal(3), z.literal(4), z.literal(5)]) }).safeParse(input);
    if (!old.success) return { ok: false, code: "CORRUPT", message: `Invalid project fields: ${old.error.issues[0]?.message}` };
    if (old.data.textTracks.some((track) => track.clips.some((clip) =>
      (old.data.schemaVersion === 3 && clip.runs !== undefined) ||
      (old.data.schemaVersion < 5 && (clip.style.outline !== undefined || clip.style.shadow !== undefined)) ||
      clip.style.background !== undefined))) {
      return { ok: false, code: "CORRUPT", message: "Project data is newer than its declared version; formatted words require version 4, text effects require version 5 and text backgrounds require version 6." };
    }
    return { ok: true, migrated: true, project: { ...old.data, schemaVersion: SCHEMA_VERSION } };
  }
  if (version.data.schemaVersion === 6) {
    if (hasVersion7ZoomRanges(input)) {
      return { ok: false, code: "CORRUPT", message: "Version-6 projects cannot contain version-7 zoom ranges." };
    }
    const old = Version6ProjectSchema.safeParse(input);
    if (!old.success) return { ok: false, code: "CORRUPT", message: `Invalid project fields: ${old.error.issues[0]?.message}` };
    const project: SingleLaneProject = {
      ...old.data,
      schemaVersion: SCHEMA_VERSION,
      tracks: old.data.tracks.map((track) => ({
        ...track,
        clips: track.clips.map((clip) => {
          const { zoom, ...current } = clip;
          return {
            ...current,
            ...(zoom ? { zoomRanges: [{
              id: `legacy-${clip.id}`,
              ...zoom,
              easing: "smoothstep" as const,
              focus: { x: 0.5, y: 0.5 },
            }] } : {}),
          };
        }),
      })),
    };
    return { ok: true, migrated: true, project };
  }
  if (version.data.schemaVersion === 2) {
    const legacy = Version2ProjectSchema.safeParse(input);
    if (!legacy.success) return { ok: false, code: "CORRUPT", message: `Invalid project fields: ${legacy.error.issues[0]?.message}` };
    return { ok: true, migrated: true, project: { ...legacy.data, schemaVersion: SCHEMA_VERSION, textTracks: [] } };
  }
  if (version.data.schemaVersion === 1) {
    if (typeof input === "object" && input !== null && "captionCues" in input) {
      return { ok: false, code: "CORRUPT", message: "Version-1 projects cannot contain caption cues." };
    }
    const legacy = LegacyProjectSchema.safeParse(input);
    if (!legacy.success) return { ok: false, code: "CORRUPT", message: `Invalid project fields: ${legacy.error.issues[0]?.message}` };
    return { ok: true, migrated: true, project: { ...legacy.data, schemaVersion: SCHEMA_VERSION, captionCues: [], textTracks: [] } };
  }
  const current = ProjectSchema.safeParse(input);
  return current.success ? { ok: true, migrated: false, project: current.data }
    : { ok: false, code: "CORRUPT", message: `Invalid project fields: ${current.error.issues[0]?.message}` };
}

export const EditListSchema = z.object({
  sourceAssetId: z.string().min(1),
  segments: z.array(
    z.object({
      sourceIn: frames,
      sourceOut: frames,
      confidence: z.number().min(0).max(1),
    }),
  ),
});
export type EditList = z.infer<typeof EditListSchema>;

export const CandidateSchema = z.object({
  id: z.string().min(1),
  sourceAssetId: z.string().min(1),
  edit: EditListSchema,
  createdAt: z.string(),
});
export type Candidate = z.infer<typeof CandidateSchema>;
