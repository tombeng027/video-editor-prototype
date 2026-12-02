import { useState } from "react";
import { OPERATION_LABELS, UNKNOWN_ERROR_HISTORY_LIMIT, type UnknownErrorRecord } from "@ve/schema";
import type { EngineConfig } from "../engine.js";
import { getUnknownEditErrors } from "../projectApi.js";

export function UnknownErrorInbox({ config }: { config: EngineConfig }) {
  const [records, setRecords] = useState<UnknownErrorRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [capacityReached, setCapacityReached] = useState(false);
  const load = async () => {
    setLoading(true);
    const result = await getUnknownEditErrors(config);
    setLoading(false);
    if (!result.ok) {
      setError("The local development inbox could not be read. Check the engine connection and local diagnostic storage.");
      return;
    }
    setRecords(result.data.records);
    setCapacityReached(result.data.capacityReached);
    setLoaded(true);
    setError(null);
  };
  return <details className="development-inbox">
    <summary>Developer diagnostics and follow-ups</summary>
    <p>For maintainers and contributors only. These are historical investigation reports, not a list of confirmed current bugs. Regular users do not need to resolve them.</p>
    <p>Reports stay local with no automatic upload; no media or project paths are included. Hide this section using Show developer tools in Help &gt; Errors &amp; troubleshooting.</p>
    <button onClick={() => void load()} disabled={loading}>{loading ? "Loading follow-ups..." : "Load local follow-ups"}</button>
    {error && <p role="alert" className="error">{error}</p>}
    {capacityReached && <p>The inbox is full (100 groups). Existing tasks were kept; new groups cannot be recorded until verified resolutions free space.</p>}
    {loaded && records.length === 0 && <p>No uncatalogued edit, import, preview or export errors are awaiting development.</p>}
    {records.map((record) => <details key={record.fingerprint}>
      <summary>Pending: investigate {record.code} while {OPERATION_LABELS[record.operation]} ({record.count} occurrences) | Follow-up {record.followUpId}</summary>
      <p>Follow-up ID: <code>{record.followUpId}</code>. This identifies a context group, not a diagnosed root cause. Different failures can share the same group.</p>
      <p>First seen: {record.firstSeen}. Last seen: {record.lastSeen}. Latest recorded engine app version: {record.appVersion}. Exact source build is not supplied.</p>
      <p>Showing {record.occurrences.length} of {record.count} occurrences (up to {UNKNOWN_ERROR_HISTORY_LIMIT} recent details retained).</p>
      {record.occurrences.length < record.count && <p>Older occurrence details are unavailable because of legacy data or the history limit. No missing events have been reconstructed; the total count is preserved.</p>}
      <ol>{record.occurrences.map((entry) => <li key={entry.occurrenceId}>
        Occurrence <code>{entry.occurrenceId}</code>: {entry.seenAt}, engine app version {entry.appVersion}.
        {entry.diagnosticId ? <> Diagnostic reference: <code>{entry.diagnosticId}</code>.</> : " No diagnostic reference was supplied for this occurrence."}
      </li>)}</ol>
      <p>Next development: investigate the cause, document the follow-up/occurrence IDs with any verified fix and regression evidence, then follow the catalog-resolution workflow. Do not clear a generic group merely because one cause was fixed.</p>
      <label>Development task report (select and copy)
        <textarea readOnly rows={10} value={JSON.stringify(record, null, 2)} />
      </label>
    </details>)}
  </details>;
}
