import { useDeveloperTools } from "../useDeveloperTools.js";

type SwitchProps = {
  id?: string;
  label: string;
  description?: string;
  preference: { enabled: boolean; setEnabled: (value: boolean) => void };
};

export function PreferenceSwitch({ id, label, description, preference }: SwitchProps) {
  return <button type="button" id={id} role="switch" aria-checked={preference.enabled}
    aria-describedby={description} className="developer-tools-switch"
    onClick={() => preference.setEnabled(!preference.enabled)}>
    <span className="switch-track" aria-hidden="true" />
    <span>{label}</span>
    <strong aria-hidden="true">{preference.enabled ? "On" : "Off"}</strong>
  </button>;
}

export function DeveloperToolsSwitch() {
  const preference = useDeveloperTools();
  return <>
    <PreferenceSwitch label="Show developer tools" preference={preference} />
    {preference.error && <p role="alert" className="error">{preference.error}</p>}
  </>;
}
