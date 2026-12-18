// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { dialogueBatchSize, dialogueGeometry } from "@ve/timeline-core";
import { measureDialogueBatch } from "./dialogueMeasurement.js";

const request = {
  token: "first", texts: ["<b>Literal</b>", "Reply"],
  area: dialogueGeometry({ width: 640, height: 360 }),
};
function layout(load: () => Promise<void> = async () => {}) {
  vi.stubGlobal("FontFace", class { load = load; });
  vi.spyOn(window, "getComputedStyle").mockReturnValue({
    whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontFamily: "Arial", fontWeight: "600",
  } as CSSStyleDeclaration);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(request.area.width);
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(25);
  Object.defineProperty(document, "fonts", { configurable: true, value: { ready: Promise.resolve() } });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "fonts");
  expect(document.querySelector(".preview-caption-layout")).toBeNull();
});

describe("isolated Dialogue measurement", () => {
  it("keeps input literal and preserves batch order and horizontal overflow", async () => {
    layout();
    vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValueOnce(600).mockReturnValueOnce(20);
    const result = measureDialogueBatch(request, new AbortController().signal);
    expect(document.querySelector(".preview-caption-text")?.textContent).toBe("<b>Literal</b>");
    expect(document.querySelector("b")).toBeNull();
    await expect(result).resolves.toEqual({ token: "first", boxes: [
      { index: 0, width: 600, height: 25 }, { index: 1, width: 564, height: 25 },
    ] });
  });

  it("cleans up on cancellation during font loading", async () => {
    layout(() => new Promise(() => {}));
    const controller = new AbortController();
    const pending = measureDialogueBatch(request, controller.signal);
    controller.abort(new Error("Cancelled"));
    await expect(pending).rejects.toThrow("Cancelled");
  });

  it("rejects unavailable default typography", async () => {
    layout(async () => { throw new Error("Font missing"); });
    await expect(measureDialogueBatch(request, new AbortController().signal)).rejects.toThrow("Font missing");
  });

  it("rejects missing layout instead of inventing one pixel of text", async () => {
    layout();
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(0);
    await expect(measureDialogueBatch(request, new AbortController().signal)).rejects.toThrow(/Incomplete/);
  });

  it("rejects oversized requests before creating a layer", async () => {
    const texts = Array.from({ length: dialogueBatchSize + 1 }, () => "Test");
    await expect(measureDialogueBatch({ ...request, texts }, new AbortController().signal)).rejects.toThrow(RangeError);
  });
});
