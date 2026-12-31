import { useTooltipPreference } from "../useTooltipPreference.js";
import { useState } from "react";
import { useDeveloperTools } from "../useDeveloperTools.js";
import { useImportPreference } from "../useImportPreference.js";
import { useFollowPreference } from "../useFollowPreference.js";
import { useDialogueOverlapPreference } from "../useDialogueOverlapPreference.js";
import { Modal } from "./Modal.js";
import { WindowSettings } from "./WindowSettings.js";
import { appearance } from "../appearance.js";
import { ThemeSettings } from "./ThemeSettings.js";

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const [section, setSection] = useState<"media" | "timeline" | "appearance" | "developer">("media");
  const importPreference = useImportPreference();
  const followPreference = useFollowPreference();
  const tooltips = useTooltipPreference();
  const overlaps = useDialogueOverlapPreference();
  const developerTools = useDeveloperTools();

  return <Modal label="Settings" dismissible onClose={onClose}>
    <div className="settings-dialog">
      <header className="settings-header">
        <div><h1>Settings</h1><p>Preferences for this app profile</p></div>
        <button onClick={onClose}>Close settings</button>
      </header>
      <div className="settings-body">
        <nav className="settings-nav" aria-label="Settings sections">
          <button type="button" aria-current={section === "media" ? "page" : undefined}
            onClick={() => setSection("media")}>Media</button>
          <button type="button" aria-current={section === "timeline" ? "page" : undefined}
            onClick={() => setSection("timeline")}>Timeline</button>
          <button type="button" aria-current={section === "appearance" ? "page" : undefined}
            onClick={() => setSection("appearance")}>Appearance</button>
          <button type="button" aria-current={section === "developer" ? "page" : undefined}
            onClick={() => setSection("developer")}>Developer</button>
        </nav>
        <section className="settings-content" aria-labelledby="settings-section-title">
          {section === "media" ? <>
            <h2 id="settings-section-title">Media</h2>
            <h3>Default import behavior</h3>
            <p>Choose how new imports use your media. You can change this in Assets before importing.</p>
            <label htmlFor="default-import-mode">When importing media</label>
            <select id="default-import-mode" value={importPreference.mode}
              onChange={(event) => {
                if (event.target.value === "reference" || event.target.value === "copy") importPreference.setMode(event.target.value);
              }}>
              <option value="reference">Reference original files</option>
              <option value="copy">Copy files into the project</option>
            </select>
            <p><strong>Reference:</strong> Uses files where they are. Moving or deleting them can make media offline.</p>
            <p><strong>Copy:</strong> Keeps a copy in the project. Imports may take longer and use more disk space.</p>
            <p>Changing this updates the Assets choice for future imports; imports already started are not changed.</p>
            {importPreference.error && <div role="alert" className="error">
              <p>{importPreference.error}</p>
              <button onClick={() => importPreference.setMode(importPreference.mode)}>Save selected default again</button>
            </div>}
          </> : section === "timeline" ? <>
            <h2 id="settings-section-title">Timeline</h2>
            <h3>Playhead navigation</h3>
            <p>Choose whether the timeline follows the playhead when you open a project.</p>
            <button type="button" role="switch" aria-checked={followPreference.enabled}
              className="developer-tools-switch" onClick={() => followPreference.setEnabled(!followPreference.enabled)}>
              <span className="switch-track" aria-hidden="true" />
              <span>Follow playhead by default</span>
              <strong aria-hidden="true">{followPreference.enabled ? "On" : "Off"}</strong>
            </button>
            <p>This applies the next time you open a project. Use Follow playhead in the timeline to change it for the current session.</p>
            <p>Manually scrolling horizontally turns follow off until you turn it back on.</p>
            {followPreference.error && <div role="alert" className="error">
              <p>{followPreference.error}</p>
              <button onClick={() => followPreference.setEnabled(followPreference.enabled)}>Save selected default again</button>
            </div>}
            <h3>Editing aids</h3>
            <button type="button" role="switch" aria-checked={overlaps.enabled} aria-describedby="overlap-help"
              className="developer-tools-switch" onClick={() => overlaps.setEnabled(!overlaps.enabled)}>
              <span className="switch-track" aria-hidden="true" />
              <span>Show dialogue overlaps</span>
              <strong aria-hidden="true">{overlaps.enabled ? "On" : "Off"}</strong>
            </button>
            <p id="overlap-help">Show ⇄ markers and overlap details in Dialogue. Applies immediately to all projects in this profile. These guides never appear in exports.</p>
            {overlaps.error && <p role="alert" className="error">{overlaps.error}</p>}
          </> : section === "appearance" ? <>
            <h2 id="settings-section-title">Appearance</h2>
            {appearance && <ThemeSettings owner={appearance} />}
            <h3>Control hints</h3>
            <button type="button" id="show-tooltips" role="switch" aria-checked={tooltips.enabled}
              className="developer-tools-switch" onClick={() => tooltips.setEnabled(!tooltips.enabled)}>
              <span className="switch-track" aria-hidden="true" />
              <span>Show tooltips</span>
              <strong aria-hidden="true">{tooltips.enabled ? "On" : "Off"}</strong>
            </button>
            <p>Show short hints when you hover over editing controls or focus them with the keyboard.</p>
            {tooltips.error && <p role="alert" className="error">{tooltips.error}</p>}
            <WindowSettings />
          </> : <>
            <h2 id="settings-section-title">Developer</h2>
            <h3>Developer tools</h3>
            <p>Show local follow-ups and, in development builds, experiments and preview diagnostics.</p>
            <button type="button" role="switch" aria-checked={developerTools.enabled}
              className="developer-tools-switch" onClick={() => developerTools.setEnabled(!developerTools.enabled)}>
              <span className="switch-track" aria-hidden="true" />
              <span>Show developer tools</span>
              <strong aria-hidden="true">{developerTools.enabled ? "On" : "Off"}</strong>
            </button>
            <p>When enabled, open Developer tools from the editor status bar. This preference is also available in Help.</p>
            <p>Hiding tools does not turn off active experiments or stop local error recording. Experiments reset on reload and are unavailable in release builds.</p>
            {developerTools.error && <p role="alert" className="error">{developerTools.error}</p>}
          </>}
        </section>
      </div>
      <footer className="settings-footer">Changes are saved to this app profile. Development and production profiles are separate.</footer>
    </div>
  </Modal>;
}
