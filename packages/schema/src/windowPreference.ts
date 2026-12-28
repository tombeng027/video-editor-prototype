import { z } from "zod";

// Desktop profile only. Never part of a project or export resolution.
export const WINDOW_MIN = { width: 600, height: 620 } as const;
export const WindowPreferenceSchema = z.object({
  mode: z.enum(["remember", "automatic", "maximized", "custom"]),
  width: z.int().min(WINDOW_MIN.width),
  height: z.int().min(WINDOW_MIN.height),
});
export type WindowPreference = z.infer<typeof WindowPreferenceSchema>;
