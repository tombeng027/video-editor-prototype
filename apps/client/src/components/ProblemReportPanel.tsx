import { useState, type FormEvent } from "react";
import type { HealthResult } from "../engine.js";
import { FEEDBACK_URL } from "../helpContent.js";
import {
  deleteManualReport, MANUAL_REPORT_LIMIT, readManualReports, REPORT_FIELD_LIMITS,
  saveManualReport, type ManualReport, type ManualReportDraft,
} from "../manualReports.js";

const EMPTY_DRAFT: ManualReportDraft = { title: "", description: "", steps: "", expected: "", actual: "" };
const FIELDS = [
  { key: "title", label: "Title", rows: 1 },
  { key: "description", label: "Description (optional)", rows: 2 },
  { key: "steps", label: "Steps to reproduce", rows: 3 },
  { key: "expected", label: "Expected behavior", rows: 2 },
  { key: "actual", label: "Actual behavior", rows: 2 },
] as const;

export function ProblemReportPanel({ health }: { health: HealthResult | null }) {
  const [store, setStore] = useState(readManualReports);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [notice, setNotice] = useState<{ error: boolean; message: string } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [shareText, setShareText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const selected = store.ok ? store.data.find((report) => report.reportId === selectedId) : undefined;
  const viewReport = (report: ManualReport) => {
    setSelectedId(report.reportId);
    setShareText(JSON.stringify(report, null, 2));
    setDeleting(false);
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const result = saveManualReport(draft, health?.state === "ok" ? health.health.version : null);
    if (!result.ok) {
      setNotice({ error: true, message: result.message });
      return;
    }
    setStore({ ok: true, data: result.data.reports });
    viewReport(result.data.report);
    setDraft(EMPTY_DRAFT);
    setNotice({ error: false, message: "Saved locally - not sent. Review and redact the sharing text before copying it." });
  };
  const remove = (reportId: string) => {
    const result = deleteManualReport(reportId);
    if (!result.ok) {
      setNotice({ error: true, message: result.message });
      return;
    }
    setStore(result);
    setSelectedId(null);
    setShareText("");
    setDeleting(false);
    setNotice({ error: false, message: "Deleted locally. Any copies already shared were not removed." });
  };
  return <section className="problem-report-panel" aria-label="Manual local reports">
    <h2>Report a problem</h2>
    <p>Anyone can create a manual report, even without the engine or developer tools. Save report locally does not send anything to the maintainer, GitHub or email.</p>
    <p>Do not include access tokens, private paths, filenames, personal details or media. Text you enter is not automatically sanitized. Only app versions, time and a report ID are added; no project data, logs or attachments are collected. Exact build is not supplied.</p>
    <p>Reports stay in this app/browser profile, separate from automatic follow-ups. Clearing profile storage removes them. Only saved reports persist; leaving this tab or closing Help discards unsaved drafts and sharing-text edits.</p>
    {notice && <p role={notice.error ? "alert" : "status"} className={notice.error ? "error" : undefined}>{notice.message}</p>}
    {!store.ok && <p role="alert" className="error">{store.message}</p>}
    <form onSubmit={save} className="modal-form">
      {FIELDS.map((field) => <label key={field.key}>
        {field.label} (max {REPORT_FIELD_LIMITS[field.key]} characters)
        {field.rows === 1
          ? <input value={draft[field.key]} required maxLength={REPORT_FIELD_LIMITS[field.key]}
            onChange={(event) => setDraft({ ...draft, [field.key]: event.target.value })} />
          : <textarea value={draft[field.key]} rows={field.rows} required={field.key !== "description"}
            maxLength={REPORT_FIELD_LIMITS[field.key]}
            onChange={(event) => setDraft({ ...draft, [field.key]: event.target.value })} />}
      </label>)}
      <button type="submit" disabled={!store.ok || store.data.length >= MANUAL_REPORT_LIMIT}>Save report locally</button>
    </form>
    <h2>Saved manual reports</h2>
    <button onClick={() => {
      setStore(readManualReports());
      setSelectedId(null);
      setShareText("");
      setDeleting(false);
      setNotice(null);
    }}>Reload local reports</button>
    {store.ok && <>
      <p>{store.data.length} of {MANUAL_REPORT_LIMIT} reports saved. Existing reports are never automatically evicted.</p>
      {store.data.length >= MANUAL_REPORT_LIMIT && <p>Local reports are full. Copy any report you need, then explicitly delete one before saving another.</p>}
      {store.data.length === 0 && <p>No manual reports are saved in this profile.</p>}
      <ul>{store.data.map((report) => <li key={report.reportId}>
        <button onClick={() => viewReport(report)} aria-pressed={selectedId === report.reportId}>View report: {report.title}</button>
      </li>)}</ul>
    </>}
    {selected && <>
      <p>Report ID: <code>{selected.reportId}</code>. Created: {selected.createdAt}. Source: manual, not an automatically observed failure.</p>
      <label>Report to share (review, redact, select and copy)
        <textarea rows={12} value={shareText} onChange={(event) => setShareText(event.target.value)} />
      </label>
      <p>Edits to the sharing text do not change the saved report. Select and copy the reviewed text, then manually paste it into <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">GitHub Issues</a>. Nobody receives it until you submit it yourself. Do not post sensitive or security reports publicly.</p>
      <p>Support is volunteer and best-effort: no guaranteed response time, fix deadline or commitment to implement requests.</p>
      {deleting ? <div>
        <p>Delete this saved report? This cannot be undone and does not delete copies shared elsewhere.</p>
        <button onClick={() => remove(selected.reportId)}>Confirm deletion</button>
        <button onClick={() => setDeleting(false)}>Keep report</button>
      </div> : <button onClick={() => setDeleting(true)}>Delete selected report</button>}
    </>}
  </section>;
}
