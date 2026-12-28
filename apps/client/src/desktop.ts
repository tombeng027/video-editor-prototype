import type { WindowPreference } from "@ve/schema";

export type DesktopBridge = {
  setFrameMode?: (mode: "dark" | "light") => void;
  getWindowPreference?: () => Promise<WindowPreference | null>;
  setWindowPreference?: (value: WindowPreference) => Promise<boolean>;
  engine?: { url?: string; token?: string };
  pickFolder?: (title: string) => Promise<string | null>;
  pickMedia?: (title: string) => Promise<string[]>;
  revealInFolder?: (file: string) => Promise<void>;
};

export const getBridge = (): DesktopBridge | undefined =>
  (window as unknown as { veDesktop?: DesktopBridge }).veDesktop;
