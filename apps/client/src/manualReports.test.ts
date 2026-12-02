// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteManualReport, readManualReports, saveManualReport } from "./manualReports.js";

const key = "ve.manual-problem-reports.v1";
const draft = { title: "Synthetic issue", description: "", steps: "Open the sample form.",
  expected: "A readable explanation.", actual: "A confusing explanation." };
const save = (title = draft.title) => {
  const result = saveManualReport({ ...draft, title }, null);
  if (!result.ok) throw new Error(result.message);
  return result.data.report;
};
beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe("manual local reports", () => {
  it("persists manual identity/metadata without fabricating an error context or engine/build version", () => {
    const report = save();
    expect(readManualReports()).toEqual({ ok: true, data: [report] });
    expect(report).toMatchObject({ ...draft, source: "manual", engineVersion: null, buildId: null });
    expect(report.reportId).toBeTruthy();
    expect(report).not.toHaveProperty("code");
    expect(report).not.toHaveProperty("projectId");
    expect(saveManualReport({ ...draft, title: "Another issue" }, "engine-test")).toMatchObject({
      ok: true, data: { report: { engineVersion: "engine-test" } },
    });
    expect(readManualReports()).toMatchObject({ ok: true, data: [{ reportId: report.reportId }, {}] });
  });

  it("refuses an eleventh report without eviction and deletes only the selected ID", () => {
    const reports = Array.from({ length: 10 }, (_, i) => save(`Issue ${i}`));
    const snapshot = localStorage.getItem(key);
    expect(saveManualReport(draft, null)).toMatchObject({ ok: false, message: expect.stringContaining("delete one") });
    expect(localStorage.getItem(key)).toBe(snapshot);
    expect(deleteManualReport("00000000-0000-4000-8000-000000000022").ok).toBe(false);
    expect(localStorage.getItem(key)).toBe(snapshot);
    const removed = reports[3]!;
    expect(deleteManualReport(removed.reportId)).toEqual({ ok: true, data: reports.filter((report) => report !== removed) });
    const replacement = save("Replacement issue");
    expect(replacement.reportId).not.toBe(removed.reportId);
    expect(readManualReports()).toMatchObject({ ok: true, data: expect.arrayContaining([reports[0], replacement]) });
  });

  it("does not overwrite damaged, unsupported or duplicate-ID storage", () => {
    const report = save();
    for (const raw of ["broken JSON", JSON.stringify([{ ...report, schemaVersion: 2 }]),
      JSON.stringify([report, report]), JSON.stringify([{ ...report, projectPath: "private" }])]) {
      localStorage.setItem(key, raw);
      expect(readManualReports().ok).toBe(false);
      expect(saveManualReport(draft, null).ok).toBe(false);
      expect(deleteManualReport(report.reportId).ok).toBe(false);
      expect(localStorage.getItem(key)).toBe(raw);
    }
  });

  it("surfaces quota/read failures without replacing saved reports or claiming success", () => {
    const report = save();
    const snapshot = localStorage.getItem(key);
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Full", "QuotaExceededError"); });
    expect(saveManualReport(draft, null)).toMatchObject({ ok: false, message: expect.stringContaining("could not be updated") });
    expect(deleteManualReport(report.reportId).ok).toBe(false);
    expect(localStorage.getItem(key)).toBe(snapshot);
    write.mockRestore();
    const writes = vi.spyOn(Storage.prototype, "setItem");
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new DOMException("Blocked", "SecurityError"); });
    expect(readManualReports().ok).toBe(false);
    expect(saveManualReport(draft, null).ok).toBe(false);
    expect(deleteManualReport(report.reportId).ok).toBe(false);
    expect(writes).not.toHaveBeenCalled();
  });

  it("rejects blank/oversized fields and invalid metadata without writing a report", () => {
    expect(saveManualReport({ ...draft, steps: "  " }, null).ok).toBe(false);
    expect(saveManualReport({ ...draft, title: "x".repeat(121) }, null).ok).toBe(false);
    expect(saveManualReport(draft, "unsupported version with spaces").ok).toBe(false);
    expect(readManualReports()).toEqual({ ok: true, data: [] });
  });
});
