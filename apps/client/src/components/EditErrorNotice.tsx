import { timeoutSummary, type PreviewTimeout } from "../previewErrors.js";
import { createContext, useContext, useState, type ReactNode } from "react";
import type { HealthResult } from "../engine.js";
import { HelpDialog } from "./HelpDialog.js";
import { ErrorContextSchema, OPERATION_LABELS, editErrorCopy, type ErrorContext } from "@ve/schema";

const OpenErrorHelp = createContext<((context: ErrorContext) => void) | null>(null);

export function ErrorHelpProvider({ health, children }: { health: HealthResult | null; children: ReactNode }) {
  const [problem, setProblem] = useState<ErrorContext | null>(null);
  return <OpenErrorHelp.Provider value={setProblem}>
    {children}
    {problem && <HelpDialog health={health} initialError={problem} onClose={() => setProblem(null)} />}
  </OpenErrorHelp.Provider>;
}

function ErrorActions({ context, timeoutState }: { context: ErrorContext; timeoutState?: PreviewTimeout }) {
  const open = useContext(OpenErrorHelp);
  const [status, setStatus] = useState("");
  const [fallback, setFallback] = useState("");
  // Build from validated fields and fixed catalog copy and validated timeout fields only. Never concatenate engine detail.
  const copy = editErrorCopy(context);
  const summary = [
    "Code: " + context.code, "Operation: " + OPERATION_LABELS[context.operation],
    "Stage: " + context.stage, "Outcome: " + context.outcome,
    copy.title, copy.explanation, copy.impact, copy.next,
    timeoutSummary(context, timeoutState),
  ].filter(Boolean).join("\n");
  async function write(value: string) {
    setFallback("");
    setStatus("Copying…");
    try {
      await navigator.clipboard.writeText(value);
      setStatus(value === context.code ? "Code copied." : "Error details copied.");
    } catch {
      setStatus("Clipboard unavailable. Select the text below and copy it manually.");
      setFallback(value);
    }
  }
  return <>
    <div className="row error-actions">
      <button type="button" onClick={() => void write(context.code)}>Copy code</button>
      <button type="button" onClick={() => void write(summary)}>Copy error details</button>
      {open && <button type="button" onClick={() => open(context)}>View in Help</button>}
    </div>
    <span role={status ? "status" : undefined} aria-live="polite">{status}</span>
    {fallback && <textarea readOnly rows={fallback === context.code ? 1 : 5} aria-label="Error text to copy"
      value={fallback} onFocus={event => event.currentTarget.select()} />}
  </>;
}

export function EditErrorNotice({ context, detail, fileName, timeoutState }: { timeoutState?: PreviewTimeout; context: ErrorContext; detail: string; fileName?: string }) {
  const copy = editErrorCopy(context);
  return <section className="recovery-notice" role="alert" aria-label={context.operation.startsWith("export") ? "Export problem" : context.operation.startsWith("preview") ? "Preview problem" : context.operation === "import" ? "Import problem" : "Edit problem"}>
    <strong>{copy.title}</strong>
    {fileName && <p>File: {fileName}</p>}
    <p>{copy.catalogued ? `While ${OPERATION_LABELS[context.operation]}: ` : ""}{copy.explanation}</p>
    <p>{copy.impact}</p>
    <p>{copy.next}</p>
    {ErrorContextSchema.safeParse(context).success &&
      <ErrorActions key={JSON.stringify([context, timeoutState])} context={context} timeoutState={timeoutState} />}
    <details>
      <summary>Error details</summary>
      <p>Code: {context.code} | Stage: {context.stage} | Outcome: {context.outcome}</p>
      {context.diagnosticId && <p>Diagnostic ID: {context.diagnosticId}</p>}
      <p>{detail}</p>
      {timeoutState && <p>{timeoutSummary(context, timeoutState)}</p>}
      {!copy.catalogued && <p>This problem has no matching help definition yet. A local development follow-up is being recorded; recording failures are shown separately.</p>}
    </details>
  </section>;
}
