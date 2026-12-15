import { randomUUID } from "node:crypto";
import { closeSync, linkSync, lstatSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { AnimationLibrarySchema, AnimationLibraryWriteSchema, type AnimationLibrary, type AnimationLibraryWrite } from "@ve/schema";
import { z } from "zod";
import { isProcessAlive } from "./processState.js";

const MAX_BYTES = 512 * 1024;
const missing = (error: unknown) => error instanceof Error && "code" in error && error.code === "ENOENT";
const exists = (error: unknown) => error instanceof Error && "code" in error && error.code === "EEXIST";
const sqliteBusy = (error: unknown) => error instanceof Error && "errcode" in error &&
  typeof error.errcode === "number" && [5, 6].includes(error.errcode & 255);
const LockOwnerSchema = z.strictObject({ version: z.literal(1), pid: z.number().int().positive(), id: z.uuid() });
const sqlite = await import("node:sqlite").catch((error: unknown) => {
  if (error instanceof Error && "code" in error &&
    (error.code === "ERR_UNKNOWN_BUILTIN_MODULE" || error.code === "ERR_MODULE_NOT_FOUND")) {
    process.emitWarning("SQLite coordination is unavailable; abandoned animation-library locks cannot be recovered automatically.");
    return null;
  }
  throw error;
});
type CoordinationDatabase = typeof import("node:sqlite").DatabaseSync;

export class AnimationLibraryStore {
  private readonly file: string;
  constructor(private readonly dataDir: string, private readonly database: CoordinationDatabase | null = sqlite?.DatabaseSync ?? null) {
    this.file = path.join(dataDir, "animation-library.json");
  }

  read(): AnimationLibrary {
    try {
      const info = lstatSync(this.file);
      if (!info.isFile() || info.isSymbolicLink() || info.size > MAX_BYTES) throw new Error("Animation library is not a regular bounded file.");
      return AnimationLibrarySchema.parse(JSON.parse(readFileSync(this.file, "utf8")));
    } catch (error) {
      if (missing(error)) return { version: 1, revision: 0, lastOperationId: null, designs: [] };
      throw error;
    }
  }

  write(request: AnimationLibraryWrite):
    { status: "saved"; library: AnimationLibrary } | { status: "conflict" } | { status: "busy" } |
    { status: "legacy-lock" } | { status: "recovery-unavailable" } {
    mkdirSync(this.dataDir, { recursive: true, mode: 0o700 });
    const info = lstatSync(this.dataDir);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("Animation library directory is not a regular directory.");
    if (!this.database) return this.writeLocked(request, false);
    const coordinationPath = `${this.file}.coordination.sqlite`;
    try {
      const coordinationInfo = lstatSync(coordinationPath);
      if (!coordinationInfo.isFile() || coordinationInfo.isSymbolicLink()) throw new Error("Animation library coordination is not a regular file.");
    } catch (error) {
      if (!missing(error)) throw error;
    }
    let coordination: InstanceType<CoordinationDatabase> | undefined;
    try {
      coordination = new this.database(coordinationPath);
      coordination.exec("BEGIN IMMEDIATE");
    }
    catch (error) {
      coordination?.close();
      if (sqliteBusy(error)) return { status: "busy" };
      throw error;
    }
    try {
      return this.writeLocked(request, true);
    } finally {
      try { coordination.exec("ROLLBACK"); }
      finally { coordination.close(); }
    }
  }

  private writeLocked(request: AnimationLibraryWrite, coordinated: boolean):
    { status: "saved"; library: AnimationLibrary } | { status: "conflict" } | { status: "busy" } |
    { status: "legacy-lock" } | { status: "recovery-unavailable" } {
    const lockPath = `${this.file}.lock`;
    const temporaryLock = `${this.file}.${randomUUID()}.lock.tmp`;
    let temporaryExists = false;
    let ownsLock = false;
    try {
      const handle = openSync(temporaryLock, "wx", 0o600);
      temporaryExists = true;
      try { writeFileSync(handle, JSON.stringify({ version: 1, pid: process.pid, id: randomUUID() }), "utf8"); }
      finally { closeSync(handle); }
      try {
        linkSync(temporaryLock, lockPath);
        ownsLock = true;
      } catch (error) {
        if (!exists(error)) throw error;
        const owner = this.readLockOwner(lockPath);
        if (owner === "legacy") return { status: "legacy-lock" };
        if (owner && isProcessAlive(owner.pid)) return { status: "busy" };
        if (owner) {
          if (!coordinated) return { status: "recovery-unavailable" };
          try { unlinkSync(lockPath); }
          catch (unlinkError) { if (!missing(unlinkError)) throw unlinkError; }
        }
        try { linkSync(temporaryLock, lockPath); ownsLock = true; }
        catch (linkError) { if (exists(linkError)) return { status: "busy" }; throw linkError; }
      }
      const current = this.read();
      if (current.lastOperationId === request.operationId &&
        JSON.stringify(current.designs) === JSON.stringify(request.designs)) return { status: "saved", library: current };
      if (current.revision !== request.expectedRevision || current.lastOperationId === request.operationId) return { status: "conflict" };
      const library = AnimationLibrarySchema.parse({
        version: 1, revision: current.revision + 1, lastOperationId: request.operationId, designs: request.designs,
      });
      const serialized = JSON.stringify(library, null, 2);
      if (Buffer.byteLength(serialized, "utf8") > MAX_BYTES) throw new Error("Animation library exceeds its storage limit.");
      const temporary = `${this.file}.${randomUUID()}.tmp`;
      const file = openSync(temporary, "wx", 0o600);
      try {
        try { writeFileSync(file, serialized, "utf8"); }
        finally { closeSync(file); }
        renameSync(temporary, this.file);
      } catch (error) {
        try { unlinkSync(temporary); }
        catch (cleanupError) {
          if (!missing(cleanupError)) throw new AggregateError([error, cleanupError], "Animation library write and cleanup failed.", { cause: cleanupError });
        }
        throw error;
      }
      return { status: "saved", library };
    } finally {
      try { if (ownsLock) unlinkSync(lockPath); }
      finally { if (temporaryExists) unlinkSync(temporaryLock); }
    }
  }

  private readLockOwner(lockPath: string): z.infer<typeof LockOwnerSchema> | "legacy" | null {
    try {
      const info = lstatSync(lockPath);
      if (!info.isFile() || info.isSymbolicLink() || info.size > 1024) return "legacy";
      const raw = readFileSync(lockPath, "utf8");
      let decoded: unknown;
      try { decoded = JSON.parse(raw); }
      catch { return "legacy"; }
      const parsed = LockOwnerSchema.safeParse(decoded);
      return parsed.success ? parsed.data : "legacy";
    } catch (error) {
      if (missing(error)) return null;
      throw error;
    }
  }
}

export function registerAnimationLibraryRoutes(app: FastifyInstance, dataDir: string) {
  const store = new AnimationLibraryStore(dataDir);
  app.get("/animation-library", async () => store.read());
  app.post("/animation-library", async (req, reply) => {
    const parsed = AnimationLibraryWriteSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: {
      code: "INVALID_ANIMATION_LIBRARY", message: "The design library is invalid. No designs were changed.",
    } });
    const result = store.write(parsed.data);
    if (result.status === "conflict") return reply.code(409).send({ error: {
      code: "ANIMATION_LIBRARY_CONFLICT", message: "The library changed elsewhere. Reload it before saving; your draft is still open.",
    } });
    if (result.status === "busy") return reply.code(409).send({ error: {
      code: "ANIMATION_LIBRARY_BUSY", message: "Another library update is in progress. Reload the library and try again.",
    } });
    if (result.status === "legacy-lock") return reply.code(409).send({ error: {
      code: "ANIMATION_LIBRARY_LEGACY_LOCK", message: "An older or unreadable library lock cannot be safely recovered automatically. Close other app instances and contact support.",
    } });
    if (result.status === "recovery-unavailable") return reply.code(409).send({ error: {
      code: "ANIMATION_LIBRARY_RECOVERY_UNAVAILABLE", message: "Automatic lock recovery is unavailable in this Node runtime. Update Node or contact support; the library was not changed.",
    } });
    return result.library;
  });
}
