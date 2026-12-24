import { randomUUID } from "node:crypto";
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EDIT_ERROR_DEFINITIONS, errorFingerprint, type ErrorContext, type UnknownErrorRecord } from "@ve/schema";
import { UnknownErrorInbox } from "./unknownErrors.js";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";

let tmp: string;
const context: ErrorContext = { code: "NEW_ERROR", stage: "submit", outcome: "unconfirmed", operation: "clip-speed" };
beforeEach(async () => { tmp = await mkdtemp(path.join(os.tmpdir(), "ve-unknown-errors-")); });
afterEach(async () => { vi.restoreAllMocks(); await rm(tmp, { recursive: true, force: true }); });

describe("unknown edit error inbox", () => {
  it("groups repeats, persists tasks across restarts and ignores catalogued errors", async () => {
    const inbox = new UnknownErrorInbox(tmp, "0.1.0");
    const first = inbox.record(context)!.records[0]!;
    expect(first).toMatchObject({ count: 1, task: "pending-catalog-update" });
    const diagnosticId = "00000000-0000-4000-8000-000000000022";
    inbox.record({ ...context, diagnosticId });
    const reopened = new UnknownErrorInbox(tmp, "0.1.1");
    expect(reopened.list().records[0]).toMatchObject({ count: 2, appVersion: "0.1.0", operation: "clip-speed" });
    const updated = reopened.record(context)!.records[0]!;
    expect(updated.followUpId).toBe(first.followUpId);
    expect(updated.occurrences).toMatchObject([
      { appVersion: "0.1.0" }, { appVersion: "0.1.0", diagnosticId }, { appVersion: "0.1.1" },
    ]);
    expect(new Set(updated.occurrences.map((entry) => entry.occurrenceId)).size).toBe(3);
    expect(updated.occurrences[0]!.occurrenceId).not.toBe(first.followUpId);
    expect(updated.occurrences[1]!.occurrenceId).not.toBe(diagnosticId);
    expect(updated.occurrences[2]).not.toHaveProperty("diagnosticId");
    expect(updated.diagnosticId).toBe(diagnosticId);
    reopened.record({ ...context, code: "TRACK_LOCKED", outcome: "not-applied" });
    expect(reopened.list().records).toHaveLength(1);
    expect(await readdir(tmp)).toEqual(["unknown-edit-errors.json"]);
    const stored = JSON.parse(await readFile(path.join(tmp, "unknown-edit-errors.json"), "utf8"));
    expect(Object.keys(stored[0]).sort()).toEqual([
      "appVersion", "code", "count", "diagnosticId", "fingerprint", "firstSeen", "followUpId", "lastSeen", "occurrences", "operation", "outcome", "stage", "task",
    ]);
  });

  it("removes only explicitly verified matching catalog resolutions, preserving other tasks", async () => {
    const old = { ...context, code: "TRACK_LOCKED", outcome: "not-applied",
      fingerprint: "", count: 1, firstSeen: new Date().toISOString(), lastSeen: new Date().toISOString(),
      appVersion: "0.1.0", task: "pending-catalog-update" } as const;
    const fingerprint = errorFingerprint(old);
    await writeFile(path.join(tmp, "unknown-edit-errors.json"), JSON.stringify([{ ...old, fingerprint }]));
    const unresolved = new UnknownErrorInbox(tmp, "0.1.0");
    expect(unresolved.list().records).toHaveLength(1);
    unresolved.record(context);
    const resolved = new UnknownErrorInbox(tmp, "0.1.1", [fingerprint, errorFingerprint(context)]);
    expect(resolved.list().records.map((r) => r.code)).toEqual(["NEW_ERROR"]);
    expect(new UnknownErrorInbox(tmp, "0.1.1").list().records).toHaveLength(1);
  });
  it("migrates legacy groups durably without inventing lost occurrence history", async () => {
    const old = { ...context, fingerprint: errorFingerprint(context), count: 5,
      firstSeen: "2026-11-19T10:00:00.000Z", lastSeen: "2026-11-19T11:00:00.000Z",
      diagnosticId: randomUUID(), appVersion: "0.1.0", task: "pending-catalog-update" };
    const file = path.join(tmp, "unknown-edit-errors.json");
    await writeFile(file, JSON.stringify([old]));
    const inbox = new UnknownErrorInbox(tmp, "0.1.1");
    const migrated = inbox.list().records[0]!;
    expect(migrated).toMatchObject({ ...old, occurrences: [] });
    expect(JSON.parse(await readFile(file, "utf8"))).toEqual([migrated]);
    expect(new UnknownErrorInbox(tmp, "0.1.1").list().records[0]!.followUpId).toBe(migrated.followUpId);
    const next = inbox.record(context)!.records[0]!;
    expect(next).toMatchObject({ followUpId: migrated.followUpId, count: 6, firstSeen: old.firstSeen });
    expect(next.occurrences).toHaveLength(1);
    expect(next.occurrences[0]).not.toHaveProperty("diagnosticId");
    expect(next.diagnosticId).toBe(old.diagnosticId);
  });

  it("does not return transient IDs or rewrite legacy data when migration storage is unavailable", async () => {
    const old = [{ ...context, fingerprint: errorFingerprint(context), count: 2,
      firstSeen: new Date().toISOString(), lastSeen: new Date().toISOString(),
      appVersion: "0.1.0", task: "pending-catalog-update" }];
    const file = path.join(tmp, "unknown-edit-errors.json");
    const original = JSON.stringify(old);
    await writeFile(file, original);
    const alias = path.join(tmp, "linked-data");
    await symlink(tmp, alias, "junction");
    expect(() => new UnknownErrorInbox(alias, "0.1.1").list()).toThrow(/directory/);
    expect(await readFile(file, "utf8")).toBe(original);
    await rm(alias);
    expect(new UnknownErrorInbox(tmp, "0.1.1").list().records[0]).toMatchObject({ count: 2, occurrences: [] });
  });

  it("rejects damaged IDs/history rather than downgrading records to the legacy format", async () => {
    const inbox = new UnknownErrorInbox(tmp, "0.1.0");
    const record = inbox.record(context)!.records[0]!;
    const file = path.join(tmp, "unknown-edit-errors.json");
    const variants = [
      [{ ...record, occurrences: undefined }],
      [{ ...record, count: 2, occurrences: [record.occurrences[0], record.occurrences[0]] }],
      [{ ...record, occurrences: [{ ...record.occurrences[0], message: "private" }] }],
      [record, { ...record, code: "OTHER_CASE", fingerprint: errorFingerprint({ ...context, code: "OTHER_CASE" }) }],
      [record, { ...record, followUpId: randomUUID(), code: "OTHER_CASE",
        fingerprint: errorFingerprint({ ...context, code: "OTHER_CASE" }) }],
    ];
    for (const damaged of variants) {
      const original = JSON.stringify(damaged);
      await writeFile(file, original);
      expect(() => inbox.list()).toThrow();
      expect(await readFile(file, "utf8")).toBe(original);
    }
  });

  it("keeps the latest five occurrences with their own diagnostic references and versions", () => {
    const diagnosticIds = Array.from({ length: 8 }, () => randomUUID());
    const inbox = new UnknownErrorInbox(tmp, "0.1.0");
    const first = inbox.record({ ...context, diagnosticId: diagnosticIds[0] })!.records[0]!;
    const reopened = new UnknownErrorInbox(tmp, "0.1.1");
    for (const diagnosticId of diagnosticIds.slice(1)) reopened.record({ ...context, diagnosticId });
    const record = reopened.list().records[0]!;
    expect(record).toMatchObject({ followUpId: first.followUpId, count: 8, firstSeen: first.firstSeen });
    expect(record.occurrences.map((entry) => entry.diagnosticId)).toEqual(diagnosticIds.slice(-5));
    expect(record.occurrences.every((entry) => entry.appVersion === "0.1.1")).toBe(true);
    expect(record.occurrences.some((entry) => entry.occurrenceId === first.occurrences[0]!.occurrenceId)).toBe(false);
  });

  it("keeps fully populated history for 100 groups readable within the file byte limit", async () => {
    const records: UnknownErrorRecord[] = Array.from({ length: 100 }, (_, i) => {
      const code = `NEW_${i}`.padEnd(64, "A");
      const diagnosticId = randomUUID();
      const seenAt = new Date().toISOString();
      return { ...context, code, fingerprint: errorFingerprint({ ...context, code }),
        followUpId: randomUUID(), appVersion: "v".repeat(40), diagnosticId,
        firstSeen: seenAt, lastSeen: seenAt, count: 5, task: "pending-catalog-update",
        occurrences: Array.from({ length: 5 }, () => ({
          occurrenceId: randomUUID(), seenAt, appVersion: "v".repeat(40), diagnosticId: randomUUID(),
        })) };
    });
    const file = path.join(tmp, "unknown-edit-errors.json");
    await writeFile(file, JSON.stringify(records, null, 2));
    const inbox = new UnknownErrorInbox(tmp, "v".repeat(40));
    inbox.record({ ...context, code: records[0]!.code, diagnosticId: randomUUID() });
    expect((await readFile(file)).byteLength).toBeLessThanOrEqual(256 * 1024);
    expect(new UnknownErrorInbox(tmp, "0.1.1").list().records).toHaveLength(100);
    expect(inbox.list().records[0]!.count).toBe(6);
  });
  it("persists import follow-ups separately from edits while ignoring known import contexts", () => {
    const importing: ErrorContext = { code: "IMPORT_FAILED", stage: "file", outcome: "not-applied", operation: "import" };
    const inbox = new UnknownErrorInbox(tmp, "0.1.0");
    inbox.record(importing);
    inbox.record(importing);
    inbox.record({ ...importing, code: "ALREADY_IMPORTED" });
    inbox.record({ ...importing, stage: "status", outcome: "unconfirmed" });
    inbox.record({ ...importing, operation: "edit", stage: "submit" });
    expect(new UnknownErrorInbox(tmp, "0.1.0").list().records).toHaveLength(3);
    expect(inbox.list().records.find((record) => record.stage === "file")?.count).toBe(2);
    expect(inbox.list().records.every((record) => record.task === "pending-catalog-update")).toBe(true);
  });
  it("accepts preview contexts without timeline claims and preserves unknown job follow-ups across restarts", () => {
    const preview: ErrorContext = { code: "PREVIEW_JOB_FAILED", stage: "job", outcome: "unavailable", operation: "preview-prepare",
      diagnosticId: "00000000-0000-4000-8000-000000000022" };
    const inbox = new UnknownErrorInbox(tmp, "0.1.0");
    inbox.record(preview);
    inbox.record(preview);
    inbox.record({ code: "PREVIEW_OFFLINE", stage: "playback", outcome: "unavailable", operation: "preview" });
    const records = new UnknownErrorInbox(tmp, "0.1.1").list().records;
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ ...preview, count: 2, task: "pending-catalog-update" });
    expect(Object.keys(records[0]!)).not.toContain("message");
    expect(Object.keys(records[0]!)).not.toContain("assetId");
  });
  it("groups export failures and retains unresolved tasks while known export causes create no task", () => {
    const context: ErrorContext = { code: "EXPORT_FAILED", stage: "job", outcome: "failed", operation: "export" };
    const inbox = new UnknownErrorInbox(tmp, "0.1.0");
    inbox.record(context);
    inbox.record(context);
    inbox.record({ ...context, code: "EXPORT_CLEANUP_FAILED" });
    const records = new UnknownErrorInbox(tmp, "0.1.1").list().records;
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ ...context, count: 2, task: "pending-catalog-update" });
    expect(Object.keys(records[0]!)).not.toContain("outputPath");
  });

  it("bounds storage at 100 groups without evicting unresolved tasks; repeats still update", () => {
    const inbox = new UnknownErrorInbox(tmp, "0.1.0");
    for (let i = 0; i < 100; i++) inbox.record({ ...context, code: `NEW_${i}` });
    expect(inbox.record({ ...context, code: "OVER_CAPACITY" })).toBeNull();
    expect(inbox.list().capacityReached).toBe(true);
    expect(inbox.record({ ...context, code: "NEW_0" })?.records[0]!.count).toBe(2);
    expect(inbox.list().records).toHaveLength(100);
  });

  it("does not overwrite corrupt data or silently succeed when storage is unavailable", async () => {
    const file = path.join(tmp, "unknown-edit-errors.json");
    await writeFile(file, "corrupt");
    expect(() => new UnknownErrorInbox(tmp, "0.1.0").record(context)).toThrow();
    expect(await readFile(file, "utf8")).toBe("corrupt");
    await rm(file);
    await mkdir(file);
    expect(() => new UnknownErrorInbox(tmp, "0.1.0").list()).toThrow(/regular bounded file/);
  });

  it("authenticates inbox access, rejects private fields, and returns explicit storage errors", async () => {
    const app = await buildApp(loadConfig({ ENGINE_DATA_DIR: tmp, ENGINE_TOKEN: "secret" }));
    const headers = { "x-engine-token": "secret" };
    try {
      expect((await app.inject({ url: "/diagnostics/unknown-edits" })).statusCode).toBe(401);
      expect((await app.inject({ method: "POST", url: "/diagnostics/unknown-edits", headers,
        payload: { ...context, message: "C:\\Private\\secret.mp4" } })).statusCode).toBe(400);
      expect((await app.inject({ method: "POST", url: "/diagnostics/unknown-edits", headers,
        payload: { ...context, followUpId: randomUUID(), occurrences: [] } })).statusCode).toBe(400);
      const recorded = await app.inject({ method: "POST", url: "/diagnostics/unknown-edits", headers, payload: context });
      expect(recorded.statusCode).toBe(200);
      expect(recorded.json().records[0].task).toBe("pending-catalog-update");
      const listed = await app.inject({ url: "/diagnostics/unknown-edits", headers });
      expect(listed.json().records[0]).toEqual(recorded.json().records[0]);
      expect(JSON.stringify(recorded.json())).not.toContain("secret");
      await writeFile(path.join(tmp, "unknown-edit-errors.json"), "corrupt");
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const failed = await app.inject({ url: "/diagnostics/unknown-edits", headers });
      expect(failed.statusCode).toBe(500);
      expect(failed.json().error.diagnosticId).toBeDefined();
    } finally { await app.close(); }
  });

  it("documents every executable catalog code in the definition index", async () => {
    const document = await readFile(new URL("../../../docs/18-error-catalog-and-recovery.md", import.meta.url), "utf8");
    const index = document.split(/^## Definition index\s*$/m)[1]?.split(/^## /m)[0] ?? "";
    const documented = new Set<string>();
    for (const row of index.split(/\r?\n/)) {
      const [, codes, guidance] = row.split("|");
      if (!row.startsWith("|") || !codes || !guidance?.trim()) continue;
      for (const match of codes.matchAll(/`([A-Z0-9_]+)`/g)) documented.add(match[1]!);
    }
    expect(EDIT_ERROR_DEFINITIONS.length).toBeGreaterThan(0);
    const missing = EDIT_ERROR_DEFINITIONS.map(item => item.code).filter(code => !documented.has(code));
    expect([...new Set(missing)]).toEqual([]);
  });
});
