import { useEffect, useState } from "react";

type ImportMode = "reference" | "copy";
const STORAGE_KEY = "ve.import-default.v1";
const CHANGE_EVENT = "ve-import-default-changed";

function readPreference(): { mode: ImportMode; error: string | null } {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === null || stored === "reference") return { mode: "reference", error: null };
    if (stored === "copy") return { mode: "copy", error: null };
    return { mode: "reference", error: "The saved import default is invalid. Reference is selected; choose a default again in Settings." };
  } catch {
    return { mode: "reference", error: "The import default could not be read. Reference is selected; check local browser storage permissions." };
  }
}

export function useImportPreference() {
  const [preference, setPreference] = useState(readPreference);
  useEffect(() => {
    const refresh = () => setPreference(readPreference());
    window.addEventListener(CHANGE_EVENT, refresh);
    return () => window.removeEventListener(CHANGE_EVENT, refresh);
  }, []);

  const setMode = (mode: ImportMode) => {
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      setPreference((current) => ({ ...current,
        error: "The import default could not be saved. Your selection was not changed; check local browser storage permissions.",
      }));
      return;
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };

  return { ...preference, setMode };
}
