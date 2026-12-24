import { createHash, randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { SubtitleSourceSchema, type Project, type SubtitleSource } from "@ve/schema";
import { MAX_SRT_BYTES, parseDialogueSrt } from "@ve/timeline-core";

const hash = (text: string) => createHash("sha256").update(text).digest("hex");

export function describeSubtitle(project: Project, name: string, text: string): SubtitleSource {
  if (Buffer.byteLength(text) > MAX_SRT_BYTES) throw new Error("Choose an SRT file no larger than 2 MiB.");
  const parsed = parseDialogueSrt(text, project.settings.fps, randomUUID);
  if (!parsed.ok) throw new Error(parsed.message);
  const source = SubtitleSourceSchema.safeParse({ id: randomUUID(), name, hash: hash(text) });
  if (!source.success) throw new Error("Choose a valid .srt file name.");
  return source.data;
}

// Never use a user-supplied file name or path to locate a managed copy.
async function location(folder: string, source: SubtitleSource, create: boolean) {
  const dir = path.join(folder, "subtitles");
  if (create) await mkdir(dir, { recursive: true });
  const info = await lstat(dir);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("Invalid subtitle folder.");
  return path.join(dir, SubtitleSourceSchema.parse(source).hash + ".srt");
}

export async function readSubtitle(folder: string, source: SubtitleSource) {
  try {
    const file = await location(folder, source, false);
    const info = await lstat(file);
    if (!info.isFile() || info.size > MAX_SRT_BYTES) throw new Error("Invalid file.");
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(await readFile(file));
    if (hash(text) !== source.hash) throw new Error("Changed file.");
    return text;
  } catch {
    throw new Error("The managed SRT is missing or changed. Restore the original copy before placing it. Existing clips are unaffected.");
  }
}

export async function storeSubtitle(folder: string, source: SubtitleSource, text: string) {
  const file = await location(folder, source, true);
  try {
    await writeFile(file, text, { flag: "wx" });
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
    await readSubtitle(folder, source);
  }
}
