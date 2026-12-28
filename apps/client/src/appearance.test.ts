// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { appearance, defaultAppearance, startAppearance } from "./appearance.js";
import { accents } from "./theme.js";

function systemTheme() {
  const media = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", () => media);
  return (matches: boolean) => {
    media.matches = matches;
    media.dispatchEvent(new Event("change"));
  };
}

const root = document.documentElement;
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  root.removeAttribute("style");
});

describe("appearance preferences", () => {
  it("provides theme controls in ordinary launches", () => {
    expect(appearance?.snapshot().current).toEqual(defaultAppearance);
  });

  it("restores system mode and accent, releases old listeners and resets independently", () => {
    const change = systemTheme();
    localStorage.setItem("unrelated", "keep");
    root.style.setProperty("--layout", "17px");
    const owner = startAppearance(window);
    change(true);
    expect(root.style.colorScheme).toBe("dark");
    owner.save({ mode: "system", accent: "Green" });
    expect(root.style.colorScheme).toBe("light");
    owner.dispose();
    change(false);
    expect(root.style.colorScheme).toBe("light");
    const reopened = startAppearance(window);
    expect(root.style.colorScheme).toBe("dark");
    expect(root.style.getPropertyValue("--primary")).toBe(accents.Green);
    change(true);
    expect(root.style.colorScheme).toBe("light");
    reopened.save({ mode: "light", accent: "Pink" });
    change(false);
    expect(root.style.colorScheme).toBe("light");
    reopened.save(defaultAppearance);
    expect(root.style.colorScheme).toBe("dark");
    expect(root.style.getPropertyValue("--primary")).toBe(accents.Purple);
    expect(root.style.getPropertyValue("--layout")).toBe("17px");
    expect(localStorage.getItem("unrelated")).toBe("keep");
    reopened.dispose();
  });

  it.each(["{", "null", '{"mode":"light","accent":"constructor"}', '{"mode":"bad","accent":"Blue"}'])(
    "uses safe defaults for %s without overwriting until reset", stored => {
      systemTheme();
      localStorage.setItem("ube-studio.appearance.v1", stored);
      const owner = startAppearance(window);
      expect(owner.snapshot().current).toEqual(defaultAppearance);
      expect(owner.snapshot().error).toBeTruthy();
      expect(localStorage.getItem("ube-studio.appearance.v1")).toBe(stored);
      owner.save(defaultAppearance);
      expect(owner.snapshot().error).toBe("");
      owner.dispose();
    });

  it("survives a denied read and preserves the displayed choice on failed write", () => {
    systemTheme();
    vi.spyOn(Storage.prototype, "getItem").mockImplementationOnce(() => { throw Error("blocked"); });
    const owner = startAppearance(window);
    expect(owner.snapshot().error).toContain("read");
    owner.save({ mode: "light", accent: "Cyan" });
    vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw Error("quota"); });
    owner.save(defaultAppearance);
    expect(owner.snapshot().error).toContain("save");
    expect(root.style.colorScheme).toBe("light");
    expect(root.style.getPropertyValue("--primary")).toBe(accents.Cyan);
    owner.dispose();
    const next = startAppearance(window);
    expect(next.snapshot().current).toEqual({ mode: "light", accent: "Cyan" });
    next.dispose();
  });
});
