import path from "node:path";
import { stat } from "node:fs/promises";
import { quickHash } from "./media.js";
import {
  applyCommands,
  createEmptyProject,
  validateProject,
} from "@ve/timeline-core";
import type {
  Command,
  CommandError,
  CloseProjectRequest,
  CreateProjectRequest,
  Project,
  ProjectResponse,
} from "@ve/schema";
import { createProjectFolder, readProject, writeDialogueTransaction, writeProject } from "./projectStore.js";
import { DialogueImports, type ImportChoices } from "./dialogueImport.js";
import { STORAGE_VERSION } from "@ve/schema";
import { readSubtitle } from "./subtitleSources.js";
import type { RecentProjects } from "./recent.js";

export class SessionError extends Error {
  constructor(
    readonly code: "NO_PROJECT" | "INVALID_PATH" | "PROJECT_CHANGED",
    message: string,
  ) {
    super(message);
  }
}

export type CommandOutcome =
  | { ok: true; project: Project; inverse: Command[] }
  | { ok: false; error: CommandError };

/** Owns the single open project: the engine copy is the source of truth for `project.json`. */
export class ProjectSession {
  private current: ProjectResponse | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private generation = 0;
  private imports = new DialogueImports();

  constructor(private readonly recent: RecentProjects) {}

  /** Serialises operations so overlapping saves never interleave. */
  private run<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private static resolveFolder(folder: string): string {
    if (!path.isAbsolute(folder)) throw new SessionError("INVALID_PATH", "The project folder must be an absolute path.");
    return path.resolve(folder);
  }

  private require() {
    if (!this.current) throw new SessionError("NO_PROJECT", "No project is open.");
    return this.current;
  }

  get open(): ProjectResponse | null {
    return this.current
      ? { ...this.current }
      : null;
  }

  private async updateRecent(folder: string, name: string): Promise<NonNullable<ProjectResponse["warnings"]>> {
    try {
      await this.recent.add(folder, name);
      return [];
    } catch (error) {
      return [{ code: "RECENT_UPDATE_FAILED", message: `The project is open and saved, but its recent-list entry could not be updated. ${error instanceof Error ? error.message : String(error)}` }];
    }
  }

  get version(): number {
    return this.generation;
  }

  assertVersion(version: number): void {
    if (version !== this.generation || !this.current) {
      throw new SessionError("PROJECT_CHANGED", "The project changed while this operation was running. Retry in the intended project.");
    }
  }

  create(req: CreateProjectRequest): Promise<ProjectResponse> {
    return this.run(async () => {
      const folder = ProjectSession.resolveFolder(req.folder);
      const project = createEmptyProject({
        id: crypto.randomUUID(),
        name: req.name,
        fps: req.fps,
        width: req.width,
        height: req.height,
        fpsFromFirstImport: req.fpsFromFirstImport,
      });
      await createProjectFolder(folder, project);
      this.current = { folder, project, recoveredFromBackup: false };
      this.imports = new DialogueImports();
      this.generation++;
      this.current.warnings = await this.updateRecent(folder, project.name);
      return { ...this.current };
    });
  }

  openFolder(rawFolder: string): Promise<ProjectResponse> {
    return this.run(async () => {
      const folder = ProjectSession.resolveFolder(rawFolder);
      const { project, recoveredFromBackup, migratedFromVersion } = await readProject(folder);
      this.current = { folder, project, recoveredFromBackup };
      this.imports = new DialogueImports();
      this.generation++;
      this.current.warnings = await this.updateRecent(folder, project.name);
      if (migratedFromVersion !== undefined) this.current.warnings = [...(this.current.warnings ?? []), {
        code: "PROJECT_MIGRATED",
        message: `Opened a version-${migratedFromVersion} project without rewriting it. The next save uses version ${STORAGE_VERSION}. Older builds cannot open that format. Keep a separate copy if you need the original, since the automatic backup rotates on save.`,
      }];
      return { ...this.current };
    });
  }

  /** Order review and synchronous job reservation behind pending edits. */
  withConfirmedExport<T>(reserve: (project: Project, folder: string) => T) {
    const version = this.version;
    return this.run(async () => {
      this.assertVersion(version);
      const { project, folder } = this.require();
      return reserve(project, folder);
    });
  }

  prepareSubtitleSource(input: { name: string; text: string } | { remove: string }, expected: { projectId: string; updatedAt: string }) {
    const version = this.version;
    return this.run(async () => {
      this.assertVersion(version);
      const { project } = this.require();
      if (project.id !== expected.projectId || project.updatedAt !== expected.updatedAt) {
        throw new Error("The project changed. Try the asset action again.");
      }
      return this.imports.prepareSource(project, input);
    });
  }

  reviewDialogueImport(text: string, options: ImportChoices, expected?: { projectId: string; updatedAt: string }, sourceId?: string) {
    const version = this.version;
    const choices = structuredClone(options);
    return this.run(async () => {
      this.assertVersion(version);
      const project = this.require().project;
      if (expected && (project.id !== expected.projectId || project.updatedAt !== expected.updatedAt)) {
        throw new Error("Project changed. Review the SRT file again.");
      }
      if (!sourceId) return this.imports.review(project, text, choices);
      this.imports.cancel();
      const source = project.subtitleSources?.find(item => item.id === sourceId);
      if (!source) throw new Error("The subtitle source is no longer in Assets.");
      const content = await readSubtitle(this.require().folder, source);
      return this.imports.review(project, content, { ...choices, fileName: source.name }, source);
    });
  }

  forgetDialogueHistory(tokens: readonly string[]) {
    this.imports.forget(tokens);
  }

  cancelDialogueImport(token: string) {
    this.imports.cancel(token);
  }

  /** Applies commands atomically and autosaves; an invalid batch changes nothing. */
  apply(commands: Command[] | ((project: Project) => Command[]), version?: number): Promise<CommandOutcome> {
    return this.run(async () => {
      if (version !== undefined) this.assertVersion(version);
      const { folder, project } = this.require();
      const batch = typeof commands === "function" ? commands(project) : commands;
      const transaction = batch.find(command => command.type === "ApplyDialogueImport" ||
        command.type === "ChangeDialogueTrack" || command.type === "DeleteTimedTextTrack");
      if (transaction) {
        if (batch.length !== 1) return { ok: false, error: { code: "INVALID_CAPTION", message: "Submit the Dialogue transaction by itself." } };
        if (this.require().recoveredFromBackup) {
          return { ok: false, error: { code: "INVALID_CAPTION", message: "Save the recovered project before changing tracks or importing." } };
        }
        const plan = transaction.type === "ChangeDialogueTrack" ? this.imports.planTrack(project, transaction)
          : transaction.type === "DeleteTimedTextTrack" ? this.imports.planDelete(project, transaction)
          : this.imports.plan(project, transaction.token);
        if (!plan) return { ok: false, error: { code: "INVALID_CAPTION", message: "Import review expired. Review the current project again." } };
        if (plan.error !== undefined) return { ok: false, error: { code: "INVALID_CAPTION", message: plan.error } };
        const problem = validateProject(plan.next);
        if (problem) return { ok: false, error: problem };
        const next = plan.next;
        if (transaction.type === "ApplyDialogueImport") {
          try { await this.imports.verifySource(folder, transaction.token); }
          catch (error) {
            return { ok: false, error: { code: "INVALID_CAPTION",
              message: error instanceof Error ? error.message : "Could not verify the subtitle source." } };
          }
        }
        await writeDialogueTransaction(folder, next, project);
        plan.confirmed();
        this.current = { ...this.require(), project: next, recoveredFromBackup: false };
        return { ok: true, project: next, inverse: [plan.inverse] };
      }
      for (const command of batch) {
        if (command.type !== "RelinkAsset") continue;
        const asset = project.assets.find((candidate) => candidate.id === command.assetId);
        if (!asset) return { ok: false, error: { code: "NOT_FOUND", message: "Asset not found." } };
        if (!path.isAbsolute(command.sourcePath)) {
          return { ok: false, error: { code: "RELINK_INVALID_FILE", message: "Choose an absolute path to the original media file." } };
        }
        try {
          const stats = await stat(command.sourcePath);
          if (!stats.isFile()) {
            return { ok: false, error: { code: "RELINK_INVALID_FILE", message: "The replacement path is not a file." } };
          }
          if (await quickHash(command.sourcePath) !== asset.contentHash) {
            return { ok: false, error: { code: "RELINK_MISMATCH", message: "The replacement does not match the imported media fingerprint. Choose the original file, not a different edit or encode." } };
          }
        } catch (error) {
          if (error instanceof Error && "code" in error &&
            ["ENOENT", "ENOTDIR", "EACCES", "EPERM"].includes(String(error.code))) {
            return { ok: false, error: { code: "RELINK_INVALID_FILE", message: `The replacement file cannot be read (${error.code}). Check its location and permissions.` } };
          }
          throw error;
        }
      }
      const result = applyCommands(project, batch);
      if (!result.ok) return result;
      const next = { ...result.project, updatedAt: new Date().toISOString() };
      await writeProject(folder, next);
      this.imports.cancel();
      this.current = { ...this.require(), project: next, recoveredFromBackup: false };
      return { ok: true, project: next, inverse: result.inverse };
    });
  }

  save(): Promise<void> {
    return this.run(async () => {
      const { folder, project } = this.require();
      await writeProject(folder, project);
      this.current = { ...this.require(), recoveredFromBackup: false };
    });
  }

  close(expectedProject?: CloseProjectRequest["expectedProject"]): Promise<void> {
    return this.run(async () => {
      if (expectedProject && this.current && (
        this.current.project.id !== expectedProject.id ||
        this.current.folder !== ProjectSession.resolveFolder(expectedProject.folder)
      )) {
        throw new SessionError("PROJECT_CHANGED", "A different project is open. Check the active project before retrying close.");
      }
      this.current = null;
      this.imports = new DialogueImports();
      this.generation++;
    });
  }
}
