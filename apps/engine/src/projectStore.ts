import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import path from "node:path";
import {
  parseStoredProject, STORAGE_VERSION, StoredProjectSchema, toEditorProject, toStoredProject, type Project,
} from "@ve/schema";
import { validateProject } from "@ve/timeline-core";

export const PROJECT_FILE = "project.json";
export const BACKUP_FILE = "project.json.bak";
// Only projects with managed SRT sources need the new disk envelope.
const SOURCE_VERSION = 10;
export const PROJECT_SUBFOLDERS = ["media", "proxies", "candidates", "exports"] as const;

export type StoreErrorCode = "ALREADY_EXISTS" | "NOT_FOUND" | "CORRUPT" | "UNSUPPORTED_PROJECT_VERSION" | "STORE_IO_FAILED" | "SAVE_FAILED" | "SAVE_CLEANUP_FAILED";

export class StoreError extends Error {
  constructor(
    readonly code: StoreErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

const missing = (error: unknown) => error instanceof Error && "code" in error && error.code === "ENOENT";
const exists = async (file: string) => {
  try { await stat(file); return true; }
  catch (error) {
    if (missing(error)) return false;
    throw new StoreError("STORE_IO_FAILED", `Cannot inspect ${file}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
};

// Check before the legacy reader strips fields it does not recognize.
function containsDialogueFields(input: unknown): boolean {
  if (!input || typeof input !== "object") return false;
  const hasFields = (items: unknown, keys: string[]) => Array.isArray(items) &&
    items.some(item => item && typeof item === "object" && keys.some(key => key in item));
  return "dialogueTracks" in input || "speakers" in input ||
    ("textTracks" in input && hasFields(input.textTracks, ["srt", "style"])) ||
    ("captionCues" in input && hasFields(input.captionCues, ["speakerId", "style", "startOffset", "endOffset"]));
}

function parseProject(text: string): { project: Project | null; problem: string; migratedFromVersion?: number } {
  let json: unknown;
  try { json = JSON.parse(text); }
  catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return { project: null, problem: "Invalid JSON." };
  }
  if (typeof json === "object" && json !== null && "schemaVersion" in json && json.schemaVersion === SOURCE_VERSION) {
    if (!("subtitleSources" in json) || !Array.isArray(json.subtitleSources) || !json.subtitleSources.length) {
      throw new StoreError("UNSUPPORTED_PROJECT_VERSION", "Missing subtitle source list.");
    }
    json = { ...json, schemaVersion: STORAGE_VERSION };
  }
  if (typeof json === "object" && json !== null && "schemaVersion" in json && json.schemaVersion === STORAGE_VERSION) {
    if ("captionCues" in json) throw new StoreError("UNSUPPORTED_PROJECT_VERSION", "Mixed caption formats cannot be opened safely.");
    const stored = StoredProjectSchema.safeParse(json);
    if (!stored.success) return { project: null, problem: stored.error.issues[0]?.message ?? "Invalid project." };
    const project = toEditorProject(stored.data) ?? stored.data;
    const invalid = validateProject(project);
    return invalid ? { project: null, problem: invalid.message } : { project, problem: "" };
  }
  if (containsDialogueFields(json)) {
    throw new StoreError("UNSUPPORTED_PROJECT_VERSION", "Dialogue data requires the matching project format.");
  }
  const parsed = parseStoredProject(json);
  if (!parsed.ok) {
    if (parsed.code === "UNSUPPORTED_PROJECT_VERSION") throw new StoreError(parsed.code, parsed.message);
    return { project: null, problem: parsed.message };
  }
  const invalid = validateProject(parsed.project);
  if (invalid) return { project: null, problem: `${invalid.code}: ${invalid.message}` };
  // parseStoredProject validated the source version before migrating in memory.
  if (typeof json === "object" && json !== null && "schemaVersion" in json
    && typeof json.schemaVersion === "number") {
    return { project: parsed.project, problem: "", migratedFromVersion: json.schemaVersion };
  }
  return { project: parsed.project, problem: "" };
}

async function readCandidate(file: string) {
  let text: string;
  try { text = await readFile(file, "utf8"); }
  catch (error) {
    if (missing(error)) return { project: null, problem: "File is missing.", text: null };
    throw new StoreError("STORE_IO_FAILED", `Cannot read ${file}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  return { ...parseProject(text), text };
}

/** Only a validated main file may replace the known-good backup. */
export async function writeProject(folder: string, project: Project): Promise<void> {
  return persist(folder, project);
}

/** Compare the exact pre-edit main before an import or its inverse can cross formats. */
export function writeDialogueTransaction(folder: string, project: Project, expectedMain: Project) {
  return persist(folder, project, expectedMain);
}

async function persist(folder: string, project: Project, expectedMain?: Project): Promise<void> {
  const validated = parseProject(JSON.stringify(project));
  if (!validated.project) throw new StoreError("CORRUPT", `Refusing to save an invalid project: ${validated.problem}`);
  const target = path.join(folder, PROJECT_FILE);
  const token = randomUUID();
  const temp = path.join(folder, `${PROJECT_FILE}.${token}.tmp`);
  const backupTemp = path.join(folder, `${BACKUP_FILE}.${token}.tmp`);
  try {
    const previous = await readCandidate(target);
    if (expectedMain && (!previous.project ||
      !isDeepStrictEqual(toStoredProject(previous.project), toStoredProject(expectedMain)))) {
      throw new StoreError("SAVE_FAILED", "The saved project changed. Reopen it before importing or changing import history.");
    }
    if (!expectedMain && previous.project?.schemaVersion === STORAGE_VERSION && validated.project.schemaVersion !== STORAGE_VERSION) {
      throw new StoreError("SAVE_FAILED", "A single-lane snapshot cannot replace a project with dialogue rows.");
    }
    const stored = toStoredProject(validated.project);
    const disk = stored.subtitleSources?.length ? { ...stored, schemaVersion: SOURCE_VERSION } : stored;
    await writeFile(temp, JSON.stringify(disk, null, 2), { encoding: "utf8", flag: "wx" });
    if (previous.project && previous.text !== null) {
      await writeFile(backupTemp, previous.text, { encoding: "utf8", flag: "wx" });
      await rename(backupTemp, path.join(folder, BACKUP_FILE));
    }
    await rename(temp, target);
  } catch (error) {
    const cleanupErrors: string[] = [];
    for (const file of [temp, backupTemp]) {
      try { await rm(file, { force: true }); }
      catch (cleanupError) { cleanupErrors.push(`${file}: ${cleanupError instanceof Error ? cleanupError.message : String(cleanupError)}`); }
    }
    const detail = error instanceof Error ? error.message : String(error);
    throw new StoreError(cleanupErrors.length ? "SAVE_CLEANUP_FAILED" : "SAVE_FAILED",
      `Project save failed: ${detail}.${cleanupErrors.length ? ` Temporary-file cleanup failed: ${cleanupErrors.join("; ")}` : ""} The previous main/usable backup has not been replaced with invalid data.`,
      { cause: error });
  }
}

export async function createProjectFolder(folder: string, project: Project): Promise<void> {
  if (await exists(path.join(folder, PROJECT_FILE)) || await exists(path.join(folder, BACKUP_FILE))) {
    throw new StoreError("ALREADY_EXISTS", "That folder already contains a project.");
  }
  await mkdir(folder, { recursive: true });
  for (const sub of PROJECT_SUBFOLDERS) await mkdir(path.join(folder, sub), { recursive: true });
  await writeProject(folder, project);
}

/** Loads and validates a project; falls back to the backup when `project.json` is unreadable. */
export async function readProject(
  folder: string,
): Promise<{ project: Project; recoveredFromBackup: boolean; migratedFromVersion?: number }> {
  const main = path.join(folder, PROJECT_FILE);
  const backup = path.join(folder, BACKUP_FILE);
  const primary = await readCandidate(main);
  if (primary.project) return { project: primary.project, recoveredFromBackup: false, ...(primary.migratedFromVersion ? { migratedFromVersion: primary.migratedFromVersion } : {}) };
  const recovered = await readCandidate(backup);
  if (primary.text === null && recovered.text === null) {
    throw new StoreError("NOT_FOUND", "No project was found in that folder.");
  }
  if (recovered.project) return { project: recovered.project, recoveredFromBackup: true, ...(recovered.migratedFromVersion ? { migratedFromVersion: recovered.migratedFromVersion } : {}) };
  throw new StoreError("CORRUPT", `No usable project or backup exists. ${PROJECT_FILE}: ${primary.problem} ${BACKUP_FILE}: ${recovered.problem}`);
}
