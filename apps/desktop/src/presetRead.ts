import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { decodeAnimationPreset, PRESET_BYTE_LIMIT, type PresetReadResult } from "@ve/schema";

// The main process owns the picker. No paths or raw bytes cross the bridge.
export async function readPreset(pick: () => Promise<string | null>): Promise<PresetReadResult> {
  let bytes: Buffer;
  try {
    const file = await pick();
    if (!file) return { status: "cancelled" };
    const handle = await open(file, constants.O_RDONLY | constants.O_NONBLOCK);
    try {
      const stat = await handle.stat();
      if (!stat.isFile()) return { status: "failed", code: "unreadable" };
      if (stat.size > PRESET_BYTE_LIMIT) return { status: "failed", code: "too-large" };
      const buffer = Buffer.alloc(PRESET_BYTE_LIMIT + 1);
      let used = 0;
      while (used < buffer.length) {
        const { bytesRead } = await handle.read(buffer, used, buffer.length - used);
        if (!bytesRead) break;
        used += bytesRead;
      }
      if (used !== stat.size) return { status: "failed", code: "unreadable" };
      bytes = buffer.subarray(0, used);
    } finally {
      await handle.close();
    }
  } catch {
    return { status: "failed", code: "unreadable" };
  }
  const result = decodeAnimationPreset(bytes);
  return result.ok ? { status: "ready", candidate: result.data } : { status: "failed", code: result.issue };
}
