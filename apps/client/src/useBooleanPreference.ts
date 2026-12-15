import { useEffect, useState } from "react";

type PreferenceConfig = {
  key: string;
  event: string;
  defaultEnabled: boolean;
  invalidMessage: string;
  readMessage: string;
  writeMessage: string;
};

function readPreference(config: PreferenceConfig): { enabled: boolean; error: string | null } {
  try {
    const stored = localStorage.getItem(config.key);
    if (stored !== null && stored !== "true" && stored !== "false") {
      return { enabled: config.defaultEnabled, error: config.invalidMessage };
    }
    return { enabled: stored === null ? config.defaultEnabled : stored === "true", error: null };
  } catch {
    return { enabled: config.defaultEnabled, error: config.readMessage };
  }
}

export function useBooleanPreference(config: PreferenceConfig) {
  const [preference, setPreference] = useState(() => readPreference(config));
  useEffect(() => {
    const refresh = () => setPreference(readPreference(config));
    window.addEventListener(config.event, refresh);
    return () => window.removeEventListener(config.event, refresh);
  }, [config]);

  const setEnabled = (enabled: boolean) => {
    try {
      localStorage.setItem(config.key, String(enabled));
    } catch {
      setPreference((current) => ({ ...current, error: config.writeMessage }));
      return;
    }
    window.dispatchEvent(new Event(config.event));
  };

  return { ...preference, setEnabled };
}
