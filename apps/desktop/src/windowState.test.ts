import { mkdtempSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { launchBounds, readWindowState } from "./windowState.js";

const primary = { id: 1, workArea: { x: 0, y: 0, width: 1920, height: 1080 } };
const left = { id: 2, workArea: { x: -1280, y: 40, width: 1280, height: 720 } };
const preference = { mode: "remember", width: 1440, height: 900 } as const;
const last = { x: 60, y: 30, width: 900, height: 640, displayId: 2, maximized: true };

describe("desktop startup placement", () => {
  it("restores normal bounds relative to a secondary monitor and retains maximize", () => {
    expect(launchBounds({ preference, last }, [primary, left], primary)).toMatchObject({
      maximized: true, bounds: { x: -1220, y: 70, width: 900, height: 640 },
    });
  });

  it("centers on a remaining monitor after disconnection", () => {
    expect(launchBounds({ preference, last }, [primary], primary).bounds).toMatchObject({
      x: 510, y: 220, width: 900, height: 640,
    });
  });

  it("keeps the window visible after scaling or taskbar changes", () => {
    const smaller = { id: 2, workArea: { x: 100, y: 40, width: 800, height: 590 } };
    expect(launchBounds({ preference, last }, [smaller], smaller).bounds).toMatchObject({
      x: 100, y: 40, width: 800, height: 590, minHeight: 590,
    });
  });

  it("ignores saved maximize and location in custom and automatic modes", () => {
    const place = (mode: "automatic" | "maximized" | "custom") =>
      launchBounds({ preference: { mode, width: 800, height: 640 }, last }, [primary, left], primary);
    expect(place("custom")).toMatchObject({ maximized: false, bounds: { width: 800, height: 640, x: 560, y: 220 } });
    expect(place("automatic")).toMatchObject({ maximized: false, bounds: { width: 1728, height: 972 } });
    expect(place("maximized").maximized).toBe(true);
  });

  it("falls back on a missing, damaged or invalid profile", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "ube-window-"));
    const file = path.join(dir, "window-state.json");
    try {
      expect(readWindowState(file)).toEqual({ preference });
      for (const bad of ["{", JSON.stringify({ preference: { ...preference, width: -1 }, last }),
        JSON.stringify({ preference, last: { ...last, x: "bad" } })]) {
        writeFileSync(file, bad);
        expect(readWindowState(file)).toEqual({ preference });
      }
    } finally {
      rmSync(file, { force: true });
      rmdirSync(dir);
    }
  });
});
