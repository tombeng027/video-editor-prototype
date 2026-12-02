import { useEffect, useState } from "react";

const STORAGE_KEY = "ve.developer-tools.v1";
const CHANGE_EVENT = "ve-developer-tools-changed";

function readPreference(): { enabled: boolean; error: string | null } {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored !== null && stored !== "true" && stored !== "false") {
      return { enabled: false, error: "The developer-tools setting is invalid. Tools are hidden; choose the setting again in Help." };
    }
    return { enabled: stored === "true", error: null };
  } catch {
    return { enabled: false, error: "The developer-tools setting could not be read. Tools are hidden; check local browser storage permissions." };
  }
}

export function useDeveloperTools() {
  const [preference, setPreference] = useState(readPreference);
  useEffect(() => {
    const refresh = () => setPreference(readPreference());
    window.addEventListener(CHANGE_EVENT, refresh);
    return () => window.removeEventListener(CHANGE_EVENT, refresh);
  }, []);

  const setEnabled = (enabled: boolean) => {
    try {
      localStorage.setItem(STORAGE_KEY, String(enabled));
    } catch {
      setPreference((current) => ({ ...current,
        error: "The developer-tools setting could not be saved. Your selection was not changed; check local browser storage permissions.",
      }));
      return;
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };

  return { ...preference, setEnabled };
}
