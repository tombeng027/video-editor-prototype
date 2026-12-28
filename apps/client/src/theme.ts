import { windowColors } from "../../shared/windowColors.js";
import { getBridge } from "./desktop.js";

export const accents = {
  Purple: "#7134dc", Blue: "#245ac8", Cyan: "#006c80",
  Green: "#08724f", Orange: "#a34810", Pink: "#b12870",
};

export const themes = {
  dark: {
    "hero-start": "#231b40", "hero-center": "#16162b", "hero-end": "#112031",
    "hero-label": "#c4adff", "startup-glow": "#291d4b",
    ...windowColors.dark, raised: "#262c3e", border: "#394054",
    muted: "#adb6cc", focus: "#39dbed", hover: "#343b51",
    ok: "#61e0bc", bad: "#ff9298", unknown: "#ffcc76", selected: "#41355f",
    field: "#111521", thumb: "#757f9b", "hover-border": "#ba9bff", locked: "#ffffff0b", slider: "#ba9bff",
  },
  light: {
    "hero-start": "#eee7ff", "hero-center": "#faf8ff", "hero-end": "#d6f6ff",
    "hero-label": "#5732a5", "startup-glow": "#e3d8ff",
    ...windowColors.light, raised: "#e5e9f3", border: "#c3cbdb",
    muted: "#505971", focus: "#006575", hover: "#d7deef",
    ok: "#08684d", bad: "#ab2134", unknown: "#804500", selected: "#ded5ff",
    field: "#f4f6fb", thumb: "#68748c", "hover-border": "#6035ac", locked: "#20223712", slider: "#6035ac",
  },
};

export const indicators = {
  video: "#49448f", audio: "#126058", title: "#733f81", offline: "#702e3b",
  ink: "#ffffff", selection: "#ffffff", handle: "#39dbed", stage: "#111318", playhead: "#ff5a5f",
};

export type StudioMode = keyof typeof themes;
export type StudioAccent = keyof typeof accents;

// Assign only owned variables. Layout and user-authored media styles stay intact.
export function applyTheme(root: HTMLElement, mode: StudioMode = "dark", accent: StudioAccent = "Purple") {
  const colors = { ...themes[mode], ...indicators, primary: accents[accent] };
  for (const [key, color] of Object.entries(colors)) root.style.setProperty("--" + key, color);
  if (root.style.colorScheme !== mode) {
    root.style.colorScheme = mode;
    getBridge()?.setFrameMode?.(mode);
  }
}
