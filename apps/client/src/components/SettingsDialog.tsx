import { useTooltipPreference } from "../useTooltipPreference.js";
import { useState } from "react";
import { DeveloperToolsSwitch, PreferenceSwitch } from "./PreferenceSwitch.js";
import { useImportPreference } from "../useImportPreference.js";
import { useFollowPreference } from "../useFollowPreference.js";
import { useDialogueOverlapPreference } from "../useDialogueOverlapPreference.js";
import { Modal } from "./Modal.js";
import { useWindowDraft, WindowSettings } from "./WindowSettings.js";
import { appearance } from "../appearance.js";
import { ThemeSettings } from "./ThemeSettings.js";

import { StorageSettings } from "./StorageSettings.js";

const sections = ["Media", "Timeline", "Appearance", "Storage", "Developer"] as const;

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const [section, setSection] = useState<typeof sections[number]>("Media");
  const windowDraft = useWindowDraft(section === "Appearance");
  const importPreference = useImportPreference();
  const followPreference = useFollowPreference();
  const tooltips = useTooltipPreference();
  const overlaps = useDialogueOverlapPreference();

  return <Modal label="Settings" dismissible onClose={onClose}>
    <div className="settings-dialog">
      <header className="settings-header">
        <div><h1>Settings</h1><p>App preferences across projects</p></div>
        <button onClick={onClose}>Close settings</button>
      </header>
      <div className="settings-body">
        <nav className="settings-nav" aria-label="Settings sections">
          {sections.map((name, index) => <button key={name} type="button"
            aria-current={section === name ? "page" : undefined} aria-controls="settings-panel"
            onClick={() => setSection(name)}
            onKeyDown={event => {
              if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
              const next = event.key === "Home" ? 0 : event.key === "End" ? sections.length - 1
                : ["ArrowRight", "ArrowDown"].includes(event.key) ? (index + 1) % sections.length
                : ["ArrowLeft", "ArrowUp"].includes(event.key) ? (index + sections.length - 1) % sections.length : -1;
              if (next < 0) return;
              event.preventDefault();
              event.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
              setSection(sections[next]!);
            }}>{name}</button>)}
        </nav>
        <section key={section} id="settings-panel" className="settings-content" aria-labelledby="settings-section-title">
          {section === "Media" ? <>
            <h2 id="settings-section-title">Media</h2>
            <h3>Default import behavior</h3>
            <p>Set the default for future imports. You can override it in Assets.</p>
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
            <p>Existing media and imports already underway stay unchanged.</p>
            {importPreference.error && <div role="alert" className="error">
              <p>{importPreference.error}</p>
              <button onClick={() => importPreference.setMode(importPreference.mode)}>Save selected default again</button>
            </div>}
          </> : section === "Timeline" ? <>
            <h2 id="settings-section-title">Timeline</h2>
            <h3>Playhead navigation</h3>
            <PreferenceSwitch label="Follow playhead by default" preference={followPreference} description="follow-help" />
            <p id="follow-help">This applies the next time you open a project. Use Follow playhead in the timeline to change it for the current session.</p>
            <p>Manually scrolling horizontally turns follow off until you turn it back on.</p>
            {followPreference.error && <div role="alert" className="error">
              <p>{followPreference.error}</p>
              <button onClick={() => followPreference.setEnabled(followPreference.enabled)}>Save selected default again</button>
            </div>}
            <h3>Editing aids</h3>
            <PreferenceSwitch label="Show subtitle overlaps" preference={overlaps} description="overlap-help" />
            <p id="overlap-help">Show ⇄ markers and overlap details for subtitles. Applies immediately to all projects in this profile. These guides never appear in exports.</p>
            {overlaps.error && <p role="alert" className="error">{overlaps.error}</p>}
          </> : section === "Storage" ? <StorageSettings /> : section === "Appearance" ? <>
            <h2 id="settings-section-title">Appearance</h2>
            {appearance && <ThemeSettings owner={appearance} />}
            <h3>Control hints</h3>
            <PreferenceSwitch label="Show tooltips" preference={tooltips} id="show-tooltips" description="tooltip-help" />
            <p id="tooltip-help">Show short hints when you hover over editing controls or focus them with the keyboard.</p>
            {tooltips.error && <p role="alert" className="error">{tooltips.error}</p>}
            <h3>Next launch</h3>
            <WindowSettings draft={windowDraft} />
          </> : <>
            <h2 id="settings-section-title">Developer</h2>
            <h3>Developer tools</h3>
            <p>Show local follow-ups and, in development builds, experiments and preview diagnostics.</p>
            <DeveloperToolsSwitch />
            <p>When enabled, open Developer tools from the editor status bar. This preference is also available in Help.</p>
            <p>Hiding tools does not turn off active experiments or stop local error recording. Experiments reset on reload and are unavailable in release builds.</p>
          </>}
        </section>
      </div>
      <footer className="settings-footer">{windowDraft.dirty && !windowDraft.saving
        ? <strong role="status">Custom window size unsaved. Use Appearance → Save custom size before closing.</strong>
        : "Preferences apply to this profile. Development and installed builds use separate profiles."}</footer>
    </div>
  </Modal>;
}
