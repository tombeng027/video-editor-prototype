export type PaneSizes = {
  assetsWidth: number;
  assistantWidth: number;
  propertiesWidth: number;
  timelineHeight: number;
  assistantOpen: boolean;
};

export const DEFAULT_SIZES: PaneSizes = {
  assetsWidth: 260,
  assistantWidth: 340,
  propertiesWidth: 280,
  timelineHeight: 280,
  assistantOpen: true,
};

export const LIMITS = {
  assetsWidth: { min: 180, max: 520 },
  assistantWidth: { min: 260, max: 640 },
  propertiesWidth: { min: 220, max: 520 },
  timelineHeight: { min: 160, max: 700 },
} as const;

const STORAGE_KEY = "ve.layout.v1";

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

type Numeric = Exclude<keyof PaneSizes, "assistantOpen">;

export function clampSize(key: Numeric, value: number): number {
  return clamp(Math.round(value), LIMITS[key].min, LIMITS[key].max);
}

/** Preserve saved preferred widths while sharing constrained space above the timeline. */
export function fitPaneWidths(sizes: PaneSizes, availableWidth: number): Pick<PaneSizes, "assetsWidth" | "propertiesWidth" | "assistantWidth"> {
  const keys = sizes.assistantOpen
    ? ["assetsWidth", "propertiesWidth", "assistantWidth"] as const
    : ["assetsWidth", "propertiesWidth"] as const;
  const preferred = keys.reduce((total, key) => total + sizes[key], 0);
  const minimum = keys.reduce((total, key) => total + LIMITS[key].min, 0);
  const preview = Math.max(200, Math.round(availableWidth * (sizes.assistantOpen ? 0.4 : 0.38)));
  const budget = Math.max(minimum, availableWidth - preview - keys.length * 6);
  const ratio = preferred > minimum ? Math.min(1, (budget - minimum) / (preferred - minimum)) : 1;
  const fitted = { assetsWidth: sizes.assetsWidth, propertiesWidth: sizes.propertiesWidth, assistantWidth: sizes.assistantWidth };
  for (const key of keys) fitted[key] = Math.floor(LIMITS[key].min + (sizes[key] - LIMITS[key].min) * ratio);
  return fitted;
}

/** Fit the current view without persisting a window-dependent preference. */
export function fitTimelineHeight(preferred: number, available: number, expandText: boolean) {
  const requested = expandText ? Math.max(preferred, 440) : preferred;
  if (available <= 0) return requested;
  // At minimum window size, reserve 210px for the upper panes and splitter.
  // Taller workspaces keep at least half their height above the timeline.
  const compactRows = 280;
  const ceiling = Math.min(available - 210, Math.max(compactRows, Math.floor(available * 0.49)));
  return Math.max(LIMITS.timelineHeight.min, Math.min(ceiling, Math.max(requested, compactRows)));
}

export function loadSizes(storage: Pick<Storage, "getItem">): PaneSizes {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SIZES };
    const parsed = JSON.parse(raw) as Partial<Record<keyof PaneSizes, unknown>>;
    const pick = (key: Numeric): number => {
      const v = parsed[key];
      return typeof v === "number" && Number.isFinite(v) ? clampSize(key, v) : DEFAULT_SIZES[key];
    };
    return {
      assetsWidth: pick("assetsWidth"),
      assistantWidth: pick("assistantWidth"),
      propertiesWidth: pick("propertiesWidth"),
      timelineHeight: pick("timelineHeight"),
      assistantOpen:
        typeof parsed.assistantOpen === "boolean" ? parsed.assistantOpen : DEFAULT_SIZES.assistantOpen,
    };
  } catch {
    return { ...DEFAULT_SIZES };
  }
}

export function saveSizes(storage: Pick<Storage, "setItem">, sizes: PaneSizes): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(sizes));
  } catch {
    // Persistence is best effort.
  }
}
