import { z } from "zod";
import { APP_VERSION } from "./helpContent.js";

const STORAGE_KEY = "ve.manual-problem-reports.v1";
export const MANUAL_REPORT_LIMIT = 10;
export const REPORT_FIELD_LIMITS = { title: 120, description: 1000, steps: 2000, expected: 1000, actual: 1000 } as const;
const requiredText = (limit: number) => z.string().trim().min(1).max(limit);
const VersionSchema = z.string().regex(/^[A-Za-z0-9.+_-]{1,40}$/);
const DraftSchema = z.object({
  title: requiredText(REPORT_FIELD_LIMITS.title),
  description: z.string().trim().max(REPORT_FIELD_LIMITS.description),
  steps: requiredText(REPORT_FIELD_LIMITS.steps),
  expected: requiredText(REPORT_FIELD_LIMITS.expected),
  actual: requiredText(REPORT_FIELD_LIMITS.actual),
}).strict();
export type ManualReportDraft = z.infer<typeof DraftSchema>;
const ReportSchema = DraftSchema.extend({
  schemaVersion: z.literal(1),
  source: z.literal("manual"),
  reportId: z.uuid(),
  createdAt: z.iso.datetime(),
  clientVersion: VersionSchema,
  engineVersion: VersionSchema.nullable(),
  buildId: z.null(),
}).strict();
export type ManualReport = z.infer<typeof ReportSchema>;
const ReportsSchema = z.array(ReportSchema).max(MANUAL_REPORT_LIMIT).superRefine((reports, ctx) => {
  if (new Set(reports.map((report) => report.reportId)).size !== reports.length) {
    ctx.addIssue({ code: "custom", message: "Duplicate manual report IDs." });
  }
});
type ReportResult<T> = { ok: true; data: T } | { ok: false; message: string };

export function readManualReports(): ReportResult<ManualReport[]> {
  let stored: string | null;
  try { stored = localStorage.getItem(STORAGE_KEY); }
  catch { return { ok: false, message: "Local reports could not be read. Check app/browser storage permissions, then reload reports." }; }
  if (stored === null) return { ok: true, data: [] };
  let decoded: unknown;
  try { decoded = JSON.parse(stored); }
  catch { return { ok: false, message: "Local report storage is damaged. Existing data was kept; saving and deletion are unavailable." }; }
  const parsed = ReportsSchema.safeParse(decoded);
  return parsed.success ? { ok: true, data: parsed.data }
    : { ok: false, message: "Local report storage has an unsupported or invalid format. Existing data was kept; saving and deletion are unavailable." };
}

function writeManualReports(reports: ManualReport[]): ReportResult<ManualReport[]> {
  const parsed = ReportsSchema.safeParse(reports);
  if (!parsed.success) return { ok: false, message: "The report collection is invalid. No reports were changed." };
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed.data)); }
  catch { return { ok: false, message: "Local report storage could not be updated. Check app/browser storage space and permissions. Existing reports and your draft were kept." }; }
  return { ok: true, data: parsed.data };
}

export function saveManualReport(draft: ManualReportDraft, engineVersion: string | null): ReportResult<{
  report: ManualReport; reports: ManualReport[];
}> {
  const fields = DraftSchema.safeParse(draft);
  if (!fields.success) return { ok: false, message: "Enter a title, reproduction steps, expected behavior and actual behavior within the displayed character limits." };
  const current = readManualReports();
  if (!current.ok) return current;
  if (current.data.length >= MANUAL_REPORT_LIMIT) {
    return { ok: false, message: "Ten local reports are already saved. Copy any report you need, then explicitly delete one before saving another. No report was removed." };
  }
  let reportId: string;
  try { reportId = crypto.randomUUID(); }
  catch { return { ok: false, message: "A report ID could not be created. Your draft was kept; try again in the desktop app or a secure local browser connection." }; }
  const report = ReportSchema.safeParse({ ...fields.data, schemaVersion: 1, source: "manual", reportId,
    createdAt: new Date().toISOString(), clientVersion: APP_VERSION, engineVersion, buildId: null });
  if (!report.success) return { ok: false, message: "Report metadata could not be validated. Your draft was kept; no report was saved." };
  const saved = writeManualReports([...current.data, report.data]);
  return saved.ok ? { ok: true, data: { report: report.data, reports: saved.data } } : saved;
}

export function deleteManualReport(reportId: string): ReportResult<ManualReport[]> {
  const current = readManualReports();
  if (!current.ok) return current;
  if (!current.data.some((report) => report.reportId === reportId)) {
    return { ok: false, message: "That report is no longer saved locally. Reload local reports before continuing." };
  }
  return writeManualReports(current.data.filter((report) => report.reportId !== reportId));
}
