import { useEffect, useState } from "react";
import { WINDOW_MIN, WindowPreferenceSchema, type WindowPreference } from "@ve/schema";
import { getBridge } from "../desktop.js";

const descriptions = {
  remember: "Reopen at the last size and position, including maximized windows.",
  automatic: "Size the window to fit the display under your pointer.",
  maximized: "Fill the available desktop each time you launch.",
  custom: "Use a fixed window size, limited to the available desktop after display scaling.",
};

// Keep the draft for this dialog lifetime, even when Appearance is unmounted.
export function useWindowDraft(active: boolean) {
  const bridge = getBridge();
  const [saved, setSaved] = useState<WindowPreference | null>(null);
  const [mode, setMode] = useState<WindowPreference["mode"]>("remember");
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!active || saved) return;
    let current = true;
    const read = getBridge()?.getWindowPreference;
    if (!read) return;
    void read().catch(() => null).then(value => {
      if (!current) return;
      if (!value) return setError("Could not load the startup preference. Reopen Settings to retry.");
      setSaved(value);
      setMode(value.mode);
      setWidth(String(value.width));
      setHeight(String(value.height));
    });
    return () => { current = false; };
  }, [active, saved]);

  const write = bridge?.setWindowPreference;
  const custom = WindowPreferenceSchema.safeParse({ mode: "custom", width: Number(width), height: Number(height) });
  const persist = async (next: WindowPreference) => {
    if (!saved || !write || saving) return;
    setSaving(true);
    setNotice("");
    setError("");
    const ok = await write(next).catch(() => false);
    setSaving(false);
    if (ok) {
      setSaved(next);
      setNotice("Saved for the next launch.");
    } else {
      setMode(saved.mode);
      setError("Could not save the startup window. Your previous setting is unchanged.");
    }
  };
  const dirty = !!saved && mode === "custom" && (saved.mode !== "custom" ||
    !custom.success || Number(width) !== saved.width || Number(height) !== saved.height);
  return {
    available: !!bridge?.getWindowPreference && !!write, dirty, saved, mode, setMode,
    width, setWidth, height, setHeight, saving, error, setError, notice, setNotice, custom, persist,
  };
}

export function WindowSettings({ draft }: { draft: ReturnType<typeof useWindowDraft> }) {
  const { available, saved, mode, setMode, width, setWidth, height, setHeight,
    saving, error, setError, notice, setNotice, custom, persist } = draft;
  if (!available) {
    return <p>Startup window settings require the desktop app. Restart the desktop app after updating.</p>;
  }
  if (!saved) return error ? <p role="alert">{error}</p> : <p role="status">Loading window settings…</p>;

  return <>
    <label htmlFor="startup-window">Startup window</label>
    <select id="startup-window" value={mode} aria-describedby="window-mode-help" aria-disabled={saving} onChange={event => {
      if (saving) return;
      const next = event.target.value as WindowPreference["mode"];
      setNotice("");
      setError("");
      setMode(next);
      if (next !== "custom") void persist({ ...saved, mode: next });
    }}>
      <option value="remember">Remember last window</option>
      <option value="automatic">Automatic</option>
      <option value="maximized">Maximized</option>
      <option value="custom">Custom size</option>
    </select>
    <p id="window-mode-help">{descriptions[mode]}</p>
    {mode === "custom" && <form onSubmit={event => {
      event.preventDefault();
      if (custom.success && !saving) void persist(custom.data);
    }}>
      <div className="window-size-fields">
        <label>Width (px)<input type="number" min={WINDOW_MIN.width} required disabled={saving}
          value={width} onChange={e => { setWidth(e.target.value); setNotice(""); setError(""); }} /></label>
        <label>Height (px)<input type="number" min={WINDOW_MIN.height} required disabled={saving}
          value={height} onChange={e => { setHeight(e.target.value); setNotice(""); setError(""); }} /></label>
      </div>
      <p>Minimum {WINDOW_MIN.width} × {WINDOW_MIN.height}. This does not change video resolution.</p>
      <button type="submit" disabled={!custom.success || saving}>Save custom size</button>
    </form>}
    {error && <p role="alert" className="error">{error}</p>}
    <p role="status">{saving ? "Saving…" : notice}</p>
  </>;
}
