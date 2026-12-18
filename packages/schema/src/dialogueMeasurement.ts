import { z } from "zod";
import { CaptionCueSchema } from "./captions.js";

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
});
export type DialogueMeasurementRequest = z.infer<typeof DialogueMeasurementRequestSchema>;
export const DialogueMeasurementReplySchema = z.strictObject({
  token,
  boxes: z.array(z.strictObject({
    index: z.int().nonnegative(), width: pixels, height: pixels,
  })).min(1).max(dialogueBatchSize),
});
