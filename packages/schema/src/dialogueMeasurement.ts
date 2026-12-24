import { z } from "zod";
import { CaptionCueSchema } from "./captions.js";
import { TextStyleSchema } from "./project.js";

export const dialogueBatchSize = 64;
const token = z.string().uuid();
const pixels = z.int().positive();
export const DialogueMeasurementRequestSchema = z.strictObject({
  token,
  area: z.strictObject({
    x: z.int().nonnegative(), y: z.int().nonnegative(), width: pixels, height: pixels,
    gap: pixels, fontSize: z.number().positive(),
  }),
  texts: z.array(CaptionCueSchema.shape.text).min(1).max(dialogueBatchSize),
  colors: z.array(TextStyleSchema.shape.color.nullable()).max(dialogueBatchSize).optional(),
}).refine(batch => !batch.colors || batch.colors.length === batch.texts.length,
  { message: "Each measured line needs its corresponding foreground slot." });
export type DialogueMeasurementRequest = z.infer<typeof DialogueMeasurementRequestSchema>;
export const DialogueMeasurementReplySchema = z.strictObject({
  token,
  boxes: z.array(z.strictObject({
    index: z.int().nonnegative(), width: pixels, height: pixels,
  })).min(1).max(dialogueBatchSize),
});

// Isolated transport ceiling, independent of the active delivery budget.
export const maxDialogueImageBytes = 16 * 1024 * 1024;
export const DialogueImageRequestSchema = z.strictObject({
  kind: z.literal("rgba"), token, area: DialogueMeasurementRequestSchema.shape.area,
  text: CaptionCueSchema.shape.text, width: pixels, height: pixels,
  color: TextStyleSchema.shape.color.optional(),
  bytes: pixels.max(maxDialogueImageBytes),
});
export type DialogueImageRequest = z.infer<typeof DialogueImageRequestSchema>;
export const DialogueImageReplySchema = z.strictObject({
  // Node advanced IPC may return a view into a larger serialized message.
  // Only the view's bytes belong to the image.
  token, rgba: z.instanceof(Uint8Array).refine(image =>
    image.byteLength > 0 && image.byteLength <= maxDialogueImageBytes),
});
