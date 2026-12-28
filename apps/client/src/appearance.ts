import { accents, applyTheme, type StudioAccent, type StudioMode } from "./theme.js";

export type Appearance = Readonly<{ mode: StudioMode | "system"; accent: StudioAccent }>;
export const defaultAppearance: Appearance = { mode: "dark", accent: "Purple" };
const key = "ube-studio.appearance.v1";

function valid(value: unknown): value is Appearance {
  if (!value || typeof value !== "object") return false;
  const { mode, accent } = value as Partial<Appearance>;
  return (mode === "dark" || mode === "light" || mode === "system") &&
    typeof accent === "string" && Object.hasOwn(accents, accent);
}

// One owner per client window. Keep following the OS while Settings is closed.
export function startAppearance(target: Window) {
  let current = defaultAppearance;
  let error = "";
  try {
    const stored = target.localStorage.getItem(key);
    if (stored !== null) {
      const parsed: unknown = JSON.parse(stored);
      if (valid(parsed)) current = parsed;
      else error = "Invalid saved appearance. Using Ube Dark and Purple.";
    }
  } catch {
    error = "Could not read appearance settings. Using Ube Dark and Purple.";
  }

  const light = target.matchMedia?.("(prefers-color-scheme: light)");
  const render = () => applyTheme(target.document.documentElement,
    current.mode === "system" ? (light?.matches ? "light" : "dark") : current.mode, current.accent);
  const dispose = () => light?.removeEventListener("change", render);
  const sync = () => {
    dispose();
    if (current.mode === "system") light?.addEventListener("change", render);
    render();
  };
  sync();
  return {
    snapshot: () => ({ current, error }),
    save(next: Appearance) {
      if (!valid(next)) throw new TypeError("Invalid appearance");
      try {
        target.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        error = "Could not save appearance. Your current colors are unchanged. Try again.";
        return;
      }
      current = next;
      error = "";
      sync();
    },
    dispose,
  };
}

// Apply the profile before the first render in every browser and desktop launch.
export const appearance = typeof window === "undefined" ? null : startAppearance(window);
if (import.meta.hot && appearance) import.meta.hot.dispose(appearance.dispose);
