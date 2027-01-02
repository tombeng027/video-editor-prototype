import { useEffect, useState } from "react";
import { getBridge } from "../desktop.js";
import { resolveEngineConfig } from "../engine.js";
import { getDefaultFolder, setDefaultFolder } from "../projectApi.js";

export function StorageSettings() {
  const bridge = getBridge();
  const [config] = useState(() => resolveEngineConfig(bridge, import.meta.env));
  const [folder, setFolder] = useState("");
  const [message, setMessage] = useState("Checking location…");
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let active = true;
    void getDefaultFolder(config).then(result => {
      if (!active) return;
      if (result.ok) setFolder(result.data.folder);
      setMessage(result.ok ? "" : result.message);
      setBusy(false);
    });
    return () => { active = false; };
  }, [config]);

  async function change(reset: boolean) {
    setBusy(true);
    try {
      const selected = reset ? null : await bridge?.pickFolder?.("Choose a default project location");
      if (!reset && !selected) return;
      const result = await setDefaultFolder(config, selected ?? null);
      if (result.ok) setFolder(result.data.folder);
      setMessage(result.ok ? "Default location saved." : result.message);
    } catch {
      setMessage("Could not confirm the location. Reopen Storage to check it.");
    } finally { setBusy(false); }
  }

  return <>
    <h2 id="settings-section-title">Storage</h2>
    <h3>Default project location</h3>
    <p>New projects start here. Change Location during creation for a single project. Existing projects stay where they are.</p>
    <p style={{ overflowWrap: "anywhere" }}>{folder}</p>
    <button disabled={busy || !bridge?.pickFolder} onClick={() => void change(false)}>Browse…</button>{" "}
    {bridge?.revealInFolder && folder && <button onClick={() => void bridge.revealInFolder?.(folder)}>Show in folder</button>}{" "}
    <button disabled={busy} onClick={() => void change(true)}>Restore default</button>
    <p role="status">{message}</p>
  </>;
}
