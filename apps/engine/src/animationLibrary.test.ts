import { CREATOR_LAYOUTS, CreatorLayoutSchema, decodeAnimationPreset, encodeAnimationPreset } from "@ve/schema";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnimationLibraryWrite, CreatorDesign } from "@ve/schema";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { AnimationLibraryStore } from "./animationLibrary.js";

const sqlite = await import("node:sqlite").catch((error: unknown) => {
  if (error instanceof Error && "code" in error &&
    (error.code === "ERR_UNKNOWN_BUILTIN_MODULE" || error.code === "ERR_MODULE_NOT_FOUND")) return null;
  throw error;
});
let tmp: string;
beforeEach(async () => { tmp = await mkdtemp(path.join(os.tmpdir(), "ve-animation-library-")); });
afterEach(async () => { vi.restoreAllMocks(); await rm(tmp, { recursive: true, force: true }); });
const design = (): CreatorDesign => ({ id: randomUUID(), name: "Example", layout: "vertical",
  regions: [{ entrance: { id: "entrance.fade", version: 1, durationFrames: 15 } }, {}] });
const request = (designs: CreatorDesign[], expectedRevision = 0): AnimationLibraryWrite =>
  ({ expectedRevision, operationId: randomUUID(), designs });

describe("local animation library", () => {
  it.each(CreatorLayoutSchema.options)("transfers %s between libraries and re-exports unchanged", async layout => {
    const source = new AnimationLibraryStore(await mkdtemp(path.join(tmp, "source-")));
    const targetPath = await mkdtemp(path.join(tmp, "target-"));
    const target = new AnimationLibraryStore(targetPath);
    const regions = CREATOR_LAYOUTS[layout].map(() => ({ ...design().regions[0],
      effects: { entrance: { shake: 25, tint: 75 }, exit: {} } }));
    const original = { ...design(), name: "Traveler", layout, regions };
    expect(source.write(request([original])).status).toBe("saved");
    const file = encodeAnimationPreset(source.read().designs[0]!);
    if (!file.ok) throw new Error(file.issue);
    const decoded = decodeAnimationPreset(file.data);
    if (!decoded.ok) throw new Error(decoded.issue);
    const existing = design();
    expect(target.write(request([existing])).status).toBe("saved");
    const before = target.read();
    const added = { ...decoded.data, id: randomUUID() };
    expect(target.write(request([...before.designs, added], before.revision)).status).toBe("saved");
    const reopened = new AnimationLibraryStore(targetPath).read().designs;
    expect(reopened).toEqual([existing, { ...original, id: added.id }]);
    expect(encodeAnimationPreset(reopened[1]!)).toEqual(file);
  });

  it("round trips both effects with an untouched legacy design", () => {
    const old = design();
    const next = { ...design(), name: "Effects" };
    next.regions[0]!.effects = { entrance: { shake: 25, tint: 75 }, exit: {} };
    const write = request([old, next]);
    expect(new AnimationLibraryStore(tmp).write(write).status).toBe("saved");
    expect(new AnimationLibraryStore(tmp).read().designs).toEqual(write.designs);
  });

  it("persists designs across store instances, prevents stale overwrites and accepts the same operation twice", () => {
    const first = new AnimationLibraryStore(tmp);
    const write = request([design()]);
    const saved = first.write(write);
    expect(saved.status).toBe("saved");
    expect(new AnimationLibraryStore(tmp).read().designs).toEqual(write.designs);
    expect(first.write(write)).toEqual(saved);
    expect(first.write(request([], 0))).toEqual({ status: "conflict" });
    expect(first.read().designs).toEqual(write.designs);
    expect(first.write(request([], 1)).status).toBe("saved");
    expect(first.read().designs).toEqual([]);
  });

  it("preserves damaged files and prevents writes while the library is locked", async () => {
    const file = path.join(tmp, "animation-library.json");
    await writeFile(file, "{broken");
    const store = new AnimationLibraryStore(tmp);
    expect(() => store.read()).toThrow();
    expect(() => store.write(request([design()]))).toThrow();
    expect(await readFile(file, "utf8")).toBe("{broken");
    await writeFile(`${file}.lock`, "");
    expect(store.write(request([design()]))).toEqual({ status: "legacy-lock" });
    expect(await readFile(file, "utf8")).toBe("{broken");
  });

  it.skipIf(!sqlite)("recovers a verified dead writer but leaves a live or unknown lock untouched", async () => {
    const lock = path.join(tmp, "animation-library.json.lock");
    const store = new AnimationLibraryStore(tmp);
    const live = JSON.stringify({ version: 1, pid: process.pid, id: randomUUID() });
    await writeFile(lock, live);
    expect(store.write(request([design()]))).toEqual({ status: "busy" });
    expect(await readFile(lock, "utf8")).toBe(live);
    const child = spawn(process.execPath, ["-e", ""], { stdio: "ignore" });
    const pid = child.pid;
    if (!pid) throw new Error("Could not start synthetic lock owner.");
    await once(child, "exit");
    await writeFile(lock, JSON.stringify({ version: 1, pid, id: randomUUID() }));
    expect(store.write(request([design()])).status).toBe("saved");
    expect(store.read().designs).toHaveLength(1);
    await writeFile(lock, "");
    expect(store.write(request([], 1))).toEqual({ status: "legacy-lock" });
    expect(await readFile(lock, "utf8")).toBe("");
  });

  it.skipIf(!sqlite)("does not recover a lock while another new writer holds the coordination transaction", () => {
    if (!sqlite) throw new Error("SQLite is unavailable.");
    const coordination = new sqlite.DatabaseSync(path.join(tmp, "animation-library.json.coordination.sqlite"));
    coordination.exec("BEGIN IMMEDIATE");
    try {
      expect(new AnimationLibraryStore(tmp).write(request([design()]))).toEqual({ status: "busy" });
    } finally {
      coordination.exec("ROLLBACK");
      coordination.close();
    }
  });

  it.skipIf(!sqlite)("excludes another process while its writer is active", async () => {
    const lock = path.join(tmp, "animation-library.json.lock");
    const db = path.join(tmp, "animation-library.json.coordination.sqlite");
    const script = [
      "const {DatabaseSync}=require('node:sqlite'); const fs=require('node:fs');",
      "const db=new DatabaseSync(process.argv[1]); db.exec('BEGIN IMMEDIATE');",
      "fs.writeFileSync(process.argv[2], JSON.stringify({version:1,pid:process.pid,id:'00000000-0000-4000-8000-000000000001'}));",
      "process.stdout.write('ready');",
      "process.stdin.resume(); process.stdin.on('end',()=>{fs.unlinkSync(process.argv[2]); db.exec('ROLLBACK'); db.close();});",
    ].join("");
    const child = spawn(process.execPath, ["--no-warnings", "-e", script, db, lock], { stdio: ["pipe", "pipe", "ignore"] });
    const exit = once(child, "exit");
    try {
      await Promise.race([
        once(child.stdout, "data"),
        exit.then(() => { throw new Error("Synthetic writer exited before acquiring the lock."); }),
      ]);
      expect(new AnimationLibraryStore(tmp).write(request([design()]))).toEqual({ status: "busy" });
      expect(JSON.parse(await readFile(lock, "utf8")).pid).toBe(child.pid);
    } finally {
      child.stdin.end();
      await exit;
    }
    expect(new AnimationLibraryStore(tmp).write(request([design()])).status).toBe("saved");
  });

  it.skipIf(!sqlite)("recovers after a writer process exits with its coordination transaction and lock still open", async () => {
    const lock = path.join(tmp, "animation-library.json.lock");
    const db = path.join(tmp, "animation-library.json.coordination.sqlite");
    const script = [
      "const {DatabaseSync}=require('node:sqlite');",
      "const fs=require('node:fs');",
      "const db=new DatabaseSync(process.argv[1]); db.exec('BEGIN IMMEDIATE');",
      "fs.writeFileSync(process.argv[2], JSON.stringify({version:1,pid:process.pid,id:'00000000-0000-4000-8000-000000000001'}));",
      "process.exit(0);",
    ].join("");
    const child = spawn(process.execPath, ["--no-warnings", "-e", script, db, lock], { stdio: "ignore" });
    const [exitCode] = await once(child, "exit");
    expect(exitCode).toBe(0);
    const store = new AnimationLibraryStore(tmp);
    expect(store.write(request([design()])).status).toBe("saved");
    expect(store.read().designs).toHaveLength(1);
  });

  it("keeps ordinary writes working without SQLite but never reclaims an abandoned lock unsafely", async () => {
    const lock = path.join(tmp, "animation-library.json.lock");
    const store = new AnimationLibraryStore(tmp, null);
    expect(store.write(request([design()])).status).toBe("saved");
    const child = spawn(process.execPath, ["-e", ""], { stdio: "ignore" });
    const pid = child.pid;
    if (!pid) throw new Error("Could not start synthetic lock owner.");
    await once(child, "exit");
    const owner = JSON.stringify({ version: 1, pid, id: randomUUID() });
    await writeFile(lock, owner);
    expect(store.write(request([], 1))).toEqual({ status: "recovery-unavailable" });
    expect(await readFile(lock, "utf8")).toBe(owner);
  });

  it("accepts a design with effects through the API and rejects malformed edits without changing it", async () => {
    const app = await buildApp(loadConfig({ ENGINE_DATA_DIR: tmp, ENGINE_TOKEN: "secret" }));
    const headers = { "x-engine-token": "secret" };
    const url = "/animation-library";
    const draft = design();
    draft.regions[0]!.effects = { entrance: { shake: 100, tint: 50 }, exit: {} };
    try {
      const saved = await app.inject({ method: "POST", url, headers, payload: request([draft]) });
      expect(saved.statusCode).toBe(200);
      expect(saved.json().designs).toEqual([draft]);
      const malformed = design();
      malformed.regions[0]!.effects = { entrance: {}, exit: { tint: 50 } };
      const rejected = await app.inject({ method: "POST", url, headers, payload: request([malformed], 1) });
      expect(rejected.statusCode).toBe(400);
      expect(rejected.json().error.code).toBe("INVALID_ANIMATION_LIBRARY");
      expect((await app.inject({ url, headers })).json()).toEqual(saved.json());
    } finally { await app.close(); }
  });

  it("authenticates requests, rejects invalid designs and reports storage errors", async () => {
    const app = await buildApp(loadConfig({ ENGINE_DATA_DIR: tmp, ENGINE_TOKEN: "secret" }));
    const headers = { "x-engine-token": "secret" };
    try {
      expect((await app.inject({ url: "/animation-library" })).statusCode).toBe(401);
      const invalid = { ...design(), regions: [{}] };
      expect((await app.inject({ method: "POST", url: "/animation-library", headers, payload: request([invalid]) })).statusCode).toBe(400);
      const withMedia = { ...design(), sourcePath: "private" };
      expect((await app.inject({ method: "POST", url: "/animation-library", headers,
        payload: request([withMedia]) })).statusCode).toBe(400);
      const valid = request([design()]);
      expect((await app.inject({ method: "POST", url: "/animation-library", headers, payload: valid })).statusCode).toBe(200);
      expect((await app.inject({ url: "/animation-library", headers })).json().designs).toEqual(valid.designs);
      expect((await app.inject({ method: "POST", url: "/animation-library", headers, payload: request([]) })).statusCode).toBe(409);
      await writeFile(path.join(tmp, "animation-library.json"), "corrupt");
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const failed = await app.inject({ url: "/animation-library", headers });
      expect(failed.statusCode).toBe(500);
      expect(failed.json().error.diagnosticId).toBeDefined();
    } finally { await app.close(); }
  });
});
