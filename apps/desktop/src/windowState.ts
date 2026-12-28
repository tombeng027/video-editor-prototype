import { readFileSync, renameSync, writeFileSync } from "node:fs";
import type { BrowserWindow, Display, Rectangle, Screen } from "electron";
import { WINDOW_MIN, WindowPreferenceSchema, type WindowPreference } from "@ve/schema";

type Placement = Rectangle & { displayId: number; maximized: boolean };
type State = { preference: WindowPreference; last?: Placement };
type Monitor = Pick<Display, "id" | "workArea">;

export function readWindowState(file: string): State {
  const fallback: State = { preference: { mode: "remember", width: 1440, height: 900 } };
  try {
    const { preference, last } = JSON.parse(readFileSync(file, "utf8"));
    const parsed = WindowPreferenceSchema.safeParse(preference);
    if (!parsed.success) return fallback;
    const valid = last && [last.x, last.y, last.width, last.height, last.displayId].every(Number.isSafeInteger)
      && last.width > 0 && last.height > 0 && typeof last.maximized === "boolean";
    return { preference: parsed.data, last: valid ? last : undefined };
  } catch {
    return fallback;
  }
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function launchBounds({ preference, last }: State, monitors: Monitor[], cursor: Monitor) {
  const saved = preference.mode === "remember" ? last : undefined;
  const previous = monitors.find(d => d.id === saved?.displayId);
  const work = (previous ?? cursor).workArea;
  const target = saved ?? (preference.mode === "custom" ? preference : {
    width: Math.max(1440, Math.round(work.width * 0.9)),
    height: Math.max(900, Math.round(work.height * 0.9)),
  });
  const minWidth = Math.min(WINDOW_MIN.width, work.width);
  const minHeight = Math.min(WINDOW_MIN.height, work.height);
  const width = clamp(target.width, minWidth, work.width);
  const height = clamp(target.height, minHeight, work.height);
  const dx = work.width - width;
  const dy = work.height - height;
  return {
    maximized: preference.mode === "maximized" || saved?.maximized === true,
    bounds: {
      width, height, minWidth, minHeight,
      x: work.x + (previous && saved ? clamp(saved.x, 0, dx) : Math.floor(dx / 2)),
      y: work.y + (previous && saved ? clamp(saved.y, 0, dy) : Math.floor(dy / 2)),
    },
  };
}

export function windowState(file: string, screen: Screen) {
  let state = readWindowState(file);
  // Small, infrequent writes. Finish before the desktop process quits.
  function save(next: State) {
    try {
      writeFileSync(file + ".tmp", JSON.stringify(next));
      renameSync(file + ".tmp", file);
      state = next;
      return true;
    } catch {
      return false;
    }
  }
  const initial = launchBounds(state, screen.getAllDisplays(), screen.getDisplayNearestPoint(screen.getCursorScreenPoint()));
  return {
    bounds: initial.bounds,
    get: () => state.preference,
    set(value: unknown) {
      const parsed = WindowPreferenceSchema.safeParse(value);
      return parsed.success && save({ ...state, preference: parsed.data });
    },
    attach(win: BrowserWindow) {
      let maximized = initial.maximized;
      win.on("maximize", () => { maximized = true; });
      win.on("unmaximize", () => { if (!win.isMinimized()) maximized = false; });
      win.on("close", () => {
        if (state.preference.mode !== "remember") return;
        // Persist normal bounds in display-relative logical pixels, even when maximized.
        const bounds = win.getNormalBounds();
        const display = screen.getDisplayMatching(bounds);
        const last = {
          ...bounds, displayId: display.id, maximized: win.isMinimized() ? maximized : win.isMaximized(),
          x: bounds.x - display.workArea.x, y: bounds.y - display.workArea.y,
        };
        if (!save({ ...state, last })) console.warn("Could not remember the window position.");
      });
      if (initial.maximized) win.maximize();
    },
  };
}
