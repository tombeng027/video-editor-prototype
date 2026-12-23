// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { withDialogueSurface } from "./dialogueRaster.js";

const drawing = {
  width: 100, height: 25, font: "600 20px Arial", color: "rgb(255, 255, 255)",
  lines: [{ text: "Test", left: 10, baseline: 18 }],
};
function canvas(right = 80) {
  const context = {
    measureText: () => ({
      actualBoundingBoxLeft: 0, actualBoundingBoxRight: right,
      actualBoundingBoxAscent: 16, actualBoundingBoxDescent: 4,
    }),
    fillText: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as unknown as CanvasRenderingContext2D);
  return context;
}
afterEach(() => { vi.restoreAllMocks(); });

describe("isolated Dialogue surface", () => {
  it("draws the measured foreground color instead of assuming white", async () => {
    const context = canvas();
    const color = "rgb(32, 80, 192)";
    await withDialogueSurface({ ...drawing, color }, 16576, new AbortController().signal, async () => {
      expect(context).toHaveProperty("fillStyle", color);
    });
  });
  it("rejects over-budget surfaces before allocation", async () => {
    const create = vi.spyOn(document, "createElement");
    await expect(withDialogueSurface(drawing, 16575, new AbortController().signal, vi.fn())).rejects.toThrow(/budget/);
    expect(create).not.toHaveBeenCalled();
  });

  it("rejects ink outside the measured box without handing off partial output", async () => {
    canvas(91);
    const consumer = vi.fn();
    await expect(withDialogueSurface(drawing, 16576, new AbortController().signal, consumer)).rejects.toThrow(/exceed/);
    expect(consumer).not.toHaveBeenCalled();
  });

  it("releases the surface on failure and allows retry at the exact budget", async () => {
    const context = canvas();
    const signal = new AbortController().signal;
    let failed: HTMLCanvasElement | undefined;
    await expect(withDialogueSurface(drawing, 16576, signal, async surface => {
      failed = surface;
      throw new Error("Failed handoff");
    })).rejects.toThrow("Failed handoff");
    expect(failed).toMatchObject({ width: 0, height: 0 });
    await expect(withDialogueSurface(drawing, 16576, signal, async surface => surface.width)).resolves.toBe(112);
    expect(context.fillText).toHaveBeenCalledWith("Test", 16, 24);
  });

  it("prevents concurrent surfaces and releases a stalled consumer on cancellation", async () => {
    canvas();
    const controller = new AbortController();
    let used: HTMLCanvasElement | undefined;
    const pending = withDialogueSurface(drawing, 16576, controller.signal, surface => {
      used = surface;
      return new Promise(() => {});
    });
    await expect(withDialogueSurface(drawing, 16576, controller.signal, vi.fn())).rejects.toThrow(/in use/);
    controller.abort(new Error("Cancelled"));
    await expect(pending).rejects.toThrow("Cancelled");
    expect(used).toMatchObject({ width: 0, height: 0 });
  });
});
