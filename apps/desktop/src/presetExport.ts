import { randomUUID } from "node:crypto";
import { link, open, rename, unlink } from "node:fs/promises";
import path from "node:path";
import { CreatorDesignSchema, encodeAnimationPreset, type PresetExportResult } from "@ve/schema";

export function presetFilename(name: string): string {
  const stem = name.replace(/[<>:"/\\|?*\p{Cc}]/gu, "_").replace(/[. ]+$/u, "")
    .replace(/\.ubeanim$/i, "").replace(/[. ]+$/u, "").trim() || "Animation";
  const reserved = /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(?:\.|$)/i.test(stem);
  return (reserved ? "_" : "") + stem + ".ubeanim";
}

// Only the desktop's native picker can supply a path. Its overwrite prompt
// covers exactly the returned name, never a name we subsequently modify.
export async function exportPreset(input: unknown, pick: (suggestion: string) => Promise<string | null>): Promise<PresetExportResult> {
  const design = CreatorDesignSchema.safeParse(input);
  if (!design.success) return { status: "failed", code: "invalid" };
  const encoded = encodeAnimationPreset(design.data);
  if (!encoded.ok) return { status: "failed", code: "invalid" };
  let temporary: string | undefined;
  try {
    const selected = await pick(presetFilename(design.data.name));
    if (!selected) return { status: "cancelled" };
    const ext = path.extname(selected);
    if (!path.isAbsolute(selected) || (ext && ext.toLowerCase() !== ".ubeanim") ||
        path.basename(selected).includes(":")) return { status: "failed", code: "extension" };
    const destination = ext ? selected : selected + ".ubeanim";
    const sibling = path.join(path.dirname(destination), "." + randomUUID() + ".tmp");
    const handle = await open(sibling, "wx", 0o600);
    temporary = sibling;
    try {
      await handle.writeFile(encoded.data);
      await handle.sync();
    } finally {
      await handle.close();
    }
    if (ext) {
      await rename(sibling, destination);
      temporary = undefined;
    } else {
      // Exclusive publish if a user omitted the suffix. Never overwrite an unseen file.
      await link(sibling, destination);
    }
    return { status: "saved", filename: path.basename(destination) };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code;
    if (code === "EEXIST") return { status: "failed", code: "exists" };
    if (code === "ENOSPC" || code === "EDQUOT") return { status: "failed", code: "space" };
    if (code === "EACCES" || code === "EPERM" || code === "EROFS") return { status: "failed", code: "permission" };
    return { status: "failed", code: "write" };
  } finally {
    if (temporary) await unlink(temporary).catch(() => undefined);
  }
}
