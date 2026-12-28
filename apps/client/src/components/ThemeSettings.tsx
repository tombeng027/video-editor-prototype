import { useState } from "react";
import { defaultAppearance, type Appearance, type startAppearance } from "../appearance.js";
import { accents } from "../theme.js";

export function ThemeSettings({ owner }: { owner: ReturnType<typeof startAppearance> }) {
  const [{ current, error }, setSnapshot] = useState(owner.snapshot);
  const save = (value: Appearance) => {
    owner.save(value);
    setSnapshot(owner.snapshot());
  };
  return <fieldset className="theme-settings">
    <label>Theme
      <select value={current.mode} onChange={event => {
        const mode = event.target.value;
        if (mode === "dark" || mode === "light" || mode === "system") save({ ...current, mode });
      }}>
        <option value="dark">Ube Dark</option>
        <option value="light">Ube Light</option>
        <option value="system">Follow system</option>
      </select>
    </label>
    <div role="group" aria-label="Accent color">
      <span>Accent color</span>
      <div className="theme-accents">
        {Object.entries(accents).map(([name, color]) =>
          <button key={name} type="button" aria-pressed={current.accent === name}
            onClick={() => save({ ...current, accent: name as Appearance["accent"] })}>
            <span style={{ backgroundColor: color }} aria-hidden="true">{current.accent === name ? "✓" : ""}</span>
            {name}
          </button>)}
      </div>
    </div>
    <p>Colors change immediately. Your footage and exported video stay the same.</p>
    {error && <div role="alert" className="error">{error}</div>}
    <button type="button" onClick={() => save(defaultAppearance)}>Reset theme and accent</button>
  </fieldset>;
}
