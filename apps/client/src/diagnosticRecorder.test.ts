import { describe, expect, it } from "vitest";
import { createDiagnosticRecorder } from "./diagnosticRecorder.js";

const context = { width: 1920, height: 1080, fps: { num: 30000, den: 1001 } };
const state = { player: "video", pending: "frame", from: 585, frame: 735, readyState: 4,
  networkState: 1, seeking: false, paused: false, ended: false } as const;
const rows = (report: string) => report.split("\n").slice(1).map(line => JSON.parse(line));

describe("diagnostic recording", () => {
  it("requires explicit start and clear, freezes on stop and isolates project sessions", () => {
    let time = 100;
    const recorder = createDiagnosticRecorder(() => time);
    expect(recorder.current).toBeUndefined();
    expect(recorder.review()).toBe("");
    const a = recorder.start(context)!;
    expect(recorder.start(context)).toBeUndefined();
    const op = a.operation();
    a.emit(585, { kind: "wait", player: "video", operation: op });
    time += 20;
    a.emit(585, { kind: "recovered", player: "video", operation: op });
    time -= 5;
    a.emit(10, { kind: "seek" });
    expect(recorder.review()).toBe("");
    recorder.stop();
    const report = recorder.review();
    expect(rows(report).map(r => [r.seq, r.ms, r.frame])).toEqual([[1, 0, 585], [2, 20, 585], [3, 20, 10]]);
    time += 100;
    a.emit(735, { kind: "PREVIEW_READY_TIMEOUT", operation: op, state });
    expect(recorder.review()).toBe(report);
    expect(recorder.start(context)).toBeUndefined();
    recorder.clear();
    const b = recorder.start(context)!;
    a.emit(0, { kind: "marker" });
    expect(a.clip("secret")).toBe(0);
    b.emit(2, { kind: "play" });
    recorder.stop();
    expect(rows(recorder.review())).toHaveLength(1);
    recorder.clear();
    expect(recorder.review()).toBe("");
  });

  it("keeps only safe fields and local references through error, retry and recovery", () => {
    const recorder = createDiagnosticRecorder();
    const secret = "private/path?token=secret";
    expect(recorder.start({ ...context, folder: secret } as typeof context)).toBeUndefined();
    const c = recorder.start(context)!;
    const clip = c.clip(secret);
    expect(c.clip(secret)).toBe(clip);
    expect(c.clip("other")).not.toBe(clip);
    c.emit(0, { kind: "select", clip });
    const operation = c.operation();
    c.emit(0, { kind: "animation", clip, operation, settings: { entrance: {
      id: "entrance.slide", version: 2, direction: "top-left", distancePercent: 100, durationPercent: 30,
    } } });
    c.emit(0, { kind: "outcome", operation, result: "applied" });
    const wait = c.operation();
    c.emit(735, { kind: "PREVIEW_READY_TIMEOUT", operation: wait, state });
    const retry = c.operation();
    c.emit(735, { kind: "retry", operation: retry, player: "video" });
    c.emit(735, { kind: "started", operation: retry, player: "video" });
    for (const unsafe of [{ kind: "play", text: secret }, { kind: secret },
      { kind: "PREVIEW_READY_TIMEOUT", operation: wait, state: { ...state, path: secret } },
      { kind: "animation", operation, clip, settings: { entrance: { id: secret } } }]) {
      c.emit(0, unsafe as never);
    }
    expect(recorder.status()).toMatchObject({ recording: true, invalid: 4, count: 6 });
    recorder.stop();
    expect(recorder.review()).not.toContain(secret);
    expect(rows(recorder.review())[3]).toMatchObject({ bookmark: true, event: { state } });
  });

  it("evicts complete events and discloses lost bookmarks at both limits", () => {
    for (const limits of [{ events: 2, bytes: 10000 }, { events: 100, bytes: 220 }]) {
      const r = createDiagnosticRecorder(() => 0, limits);
      const c = r.start(context)!;
      c.emit(0, { kind: "marker" });
      for (let i = 1; i <= 8; i++) c.emit(i, { kind: "play" });
      r.stop();
      const kept = rows(r.review());
      expect(kept.at(-1).seq).toBe(9);
      expect(kept.length).toBeLessThanOrEqual(limits.events);
      expect(r.status().bytes).toBeLessThanOrEqual(limits.bytes);
      expect(r.status()).toMatchObject({ dropped: 9 - kept.length, expired: 1 });
      expect(r.review()).toContain('"expired":1');
    }
  });

  it("caps the default history at 5,000 and reports unavailable marker context", () => {
    const recorder = createDiagnosticRecorder(() => 0);
    const session = recorder.start(context)!;
    session.emit(0, { kind: "marker" });
    for (let frame = 1; frame <= 5001; frame++) session.emit(frame, { kind: "play" });
    recorder.stop();
    expect(recorder.status()).toMatchObject({ count: 5000, expired: 1, dropped: 2 });
    const kept = rows(recorder.review());
    expect(kept[0].seq).toBe(3);
    expect(kept.at(-1).seq).toBe(5002);
  });

  it("contains capture faults and preserves previous safe records", () => {
    const r = createDiagnosticRecorder();
    const c = r.start(context)!;
    c.emit(10, { kind: "marker" });
    const bad = { get kind() { throw new Error("private"); } };
    expect(() => c.emit(20, bad as never)).not.toThrow();
    expect(r.status()).toMatchObject({ fault: true, recording: false, count: 1 });
    expect(r.review()).not.toContain("private");
  });
});
