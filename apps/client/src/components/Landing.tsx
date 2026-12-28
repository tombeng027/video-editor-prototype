import { useCallback, useEffect, useRef, useState } from "react";
import type { ProjectResponse, RecentProject } from "@ve/schema";
import { FolderOpen, Plus } from "lucide-react";
import { getBridge } from "../desktop.js";
import type { EngineConfig, HealthResult } from "../engine.js";
import { listRecent, openProject } from "../projectApi.js";
import { useProjectOperation } from "../useProjectOperation.js";
import { Modal } from "./Modal.js";
import { NewProjectDialog } from "./NewProjectDialog.js";
import { StatusArea } from "./StatusArea.js";
import { ApplicationHeader } from "./ApplicationHeader.js";

type Props = {
  config: EngineConfig;
  health: HealthResult | null;
  onOpened: (response: ProjectResponse) => void;
};

const openedFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function ProjectCover({ folder }: { folder: string }) {
  // Keep the same artwork when a project moves to the front of Recents.
  let seed = 0;
  for (const char of folder) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0;
  const motif = (seed >>> 8) % 3;
  const crest = 28 + seed % 88;
  return <span aria-hidden="true" className={"project-cover tone-" + ((seed >>> 8) % 6)}>
    <svg viewBox="0 0 360 132" preserveAspectRatio="none">
      {Array.from({ length: 12 }, (_, i) => {
        if (motif === 1) return <circle key={i} cx={crest + 80} cy="142" r={28 + i * 14} />;
        if (motif === 2) return <path key={i} d={`M0 ${i * 8} L${crest} ${50 + i * 8} L260 ${i * 8 - 48} L380 ${40 + i * 8}`} />;
        return <path key={i} d={`M-10 ${crest + i * 4} Q90 ${-90 + i * 13} 180 70 T380 ${crest - i * 7}`} />;
      })}
    </svg>
  </span>;
}

export function Landing({ config, health, onOpened }: Props) {
  const [recent, setRecent] = useState<RecentProject[]>([]);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const operation = useProjectOperation(config, (response) => {
    onOpened(response);
  });
  const busy = picking || operation.busy;
  const [recentError, setRecentError] = useState<string | null>(null);
  const [recentLoading, setRecentLoading] = useState(false);
  const recentRequest = useRef(0);
  const pending = useRef(false);
  const openButton = useRef<HTMLButtonElement>(null);
  const restorePickerFocus = useRef(false);
  useEffect(() => {
    if (!picking && restorePickerFocus.current) {
      restorePickerFocus.current = false;
      openButton.current?.focus();
    }
  }, [picking]);
  const pickFolder = getBridge()?.pickFolder;
  const engineReady = health?.state === "ok";
  // Only the first mount starts without a health result. App keeps polling
  // while a project is open, so returning to Projects skips both effects.
  const [startup, setStartup] = useState<"holding" | "elapsed" | "skip">(
    health === null ? "holding" : "skip",
  );
  const failed = health?.state === "error";
  useEffect(() => {
    if (failed) {
      setStartup("skip");
      return;
    }
    if (startup !== "holding") return;
    const timer = window.setTimeout(() => setStartup("elapsed"), 800);
    return () => window.clearTimeout(timer);
  }, [failed, startup]);

  const refreshRecent = useCallback(async () => {
    const request = ++recentRequest.current;
    setRecentLoading(true);
    const result = await listRecent(config);
    if (request !== recentRequest.current) return;
    setRecentLoading(false);
    if (result.ok) { setRecent(result.data.projects); setRecentError(null); }
    else setRecentError(`[${result.code}] ${result.message}`);
  }, [config]);

  useEffect(() => {
    if (engineReady) void refreshRecent();
    else setRecentLoading(false);
    return () => { recentRequest.current++; };
  }, [engineReady, refreshRecent]);

  const open = async (folder: string) => {
    if (pending.current || operation.locked.current || creating) return;
    setMessage(null);
    await operation.start((attemptId) => openProject(config, folder, undefined, attemptId));
  };

  const browseAndOpen = async () => {
    if (pending.current || operation.locked.current || creating) return;
    pending.current = true;
    setPicking(true);
    setMessage(null);
    try {
      const folder = pickFolder ? await pickFolder("Open project folder") : window.prompt("Project folder path");
      if (folder) await operation.start((attemptId) => openProject(config, folder, undefined, attemptId));
      else restorePickerFocus.current = true;
    } catch (error) {
      setMessage(`[FOLDER_PICK_FAILED] ${error instanceof Error ? error.message : "Could not choose a folder."} Retry Open project.`);
    } finally { pending.current = false; setPicking(false); }
  };

  return (
    <div className="home-shell">
    <ApplicationHeader health={health} locked={busy || creating} identity={<strong>Projects</strong>} />
    {health === null || (startup === "holding" && !failed) ? (
      <main className="landing studio-startup">
        <h1>Ube Studio</h1>
        <div className="startup-rail" aria-hidden="true" />
        <p role="status">{engineReady ? "Preparing workspace…" : "Checking the editing engine…"}</p>
      </main>
    ) : (
    <main className={startup === "elapsed" && engineReady ? "landing startup-reveal" : "landing"}>
      <header className="project-banner">
        <svg aria-hidden="true" viewBox="0 0 720 250" preserveAspectRatio="none">
          <defs><linearGradient id="home-wave">
            <stop stopColor="#ad7cff" stopOpacity="0" />
            <stop offset=".48" stopColor="#a578fb" />
            <stop offset="1" stopColor="#21d4f5" />
          </linearGradient></defs>
          {Array.from({ length: 24 }, (_, i) => (
            <path key={i} d={`M0 ${245 - i * 4} C230 ${45 + i * 10} 327 ${336 - i * 15} 480 ${146 - i * 4} S740 ${24 + i * 9} 780 120`} />
          ))}
        </svg>
        <h1>Ube Studio</h1>
        <p>Start your next cut.</p>
        <div className="actions">
          <button className="primary" disabled={!engineReady || busy} onClick={() => {
            if (!pending.current && !operation.locked.current && !creating) setCreating(true);
          }}>
            <Plus size={18} aria-hidden="true" /> Create new project
          </button>
          <button ref={openButton} disabled={!engineReady || busy || creating} onClick={() => void browseAndOpen()}>
            <FolderOpen size={18} aria-hidden="true" /> Open project…
          </button>
        </div>
      </header>
      {message && <p role="alert" className="error">{message}</p>}
      {operation.phase === "idle" && operation.error && <p role="alert" className="error">{operation.error}</p>}
      <section aria-label="Recent projects">
        <h2>Recent projects{recent.length > 0 && <span aria-hidden="true">{recent.length}</span>}</h2>
        {recentError && (
          <div role="alert" className="error">
            {recentError}{" "}
            <button disabled={!engineReady || recentLoading || busy || creating} onClick={() => void refreshRecent()}>
              {recentLoading ? "Refreshing recent projects..." : "Retry recent projects"}
            </button>
          </div>
        )}
        {recentLoading && !recentError && <p role="status" className="placeholder">Loading recent projects…</p>}
        {!recent.length && !recentError && !recentLoading && engineReady && (
          <div className="recent-empty"><p>No recent projects yet.</p>
            <span>Create a project or open an existing project folder to get started.</span>
          </div>
        )}
        {recent.length > 0 && (
          <ul className="recent">
            {recent.map((p) => {
              const opened = Date.parse(p.openedAt);
              return <li key={p.folder}>
                <button disabled={!engineReady || !p.exists || busy || creating} onClick={() => void open(p.folder)}>
                  <ProjectCover folder={p.folder} />
                  <strong>{p.name}</strong>
                  <span className="project-path" title={p.folder}>{p.folder}</span>
                  {!p.exists ? <span className="error">Unavailable</span> : Number.isFinite(opened) &&
                    <time dateTime={p.openedAt}>Opened {openedFormat.format(opened)}</time>}
                </button>
              </li>;
            })}
          </ul>
        )}
        {recent.some(p => !p.exists) && <p className="muted">Unavailable projects may be missing or unreadable. Use Open project to choose the folder or check the error.</p>}
      </section>
      <StatusArea result={health} />
      {operation.busy && <Modal label="Open project" dismissible={false} onClose={() => undefined}>
        <h2>Open project</h2>
        <p role="status">{operation.phase === "pending" ? "Opening project... Waiting for preparation." : "Open outcome is unconfirmed. Check this attempt before retrying or leaving."}</p>
        {operation.error && <p role="alert" className="error">{operation.error}</p>}
        {(operation.phase === "unknown" || operation.phase === "checking") && <button disabled={operation.phase === "checking"} onClick={() => void operation.check()}>Check project operation</button>}
      </Modal>}
      {creating && (
        <NewProjectDialog
          config={config}
          onCancel={() => setCreating(false)}
          onCreated={(response) => {
            setCreating(false);
            onOpened(response);
          }}
        />
      )}
    </main>
    )}
    </div>
  );
}
