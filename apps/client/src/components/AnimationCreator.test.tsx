// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyProject } from "@ve/timeline-core";
import type { AnimationLibrary, Asset, Clip } from "@ve/schema";
import * as api from "../projectApi.js";
import { AnimationCreator } from "./AnimationCreator.js";

vi.mock("../projectApi.js", () => ({ getAnimationLibrary: vi.fn(), writeAnimationLibrary: vi.fn() }));
const config = { url: "http://engine", token: "fixture" };
const project = createEmptyProject({ id: "p", name: "Fixture", fps: { num: 30, den: 1 }, width: 640, height: 360 });
const asset: Asset = { id: "image", name: "image.png", kind: "image", mediaMode: "reference",
  sourcePath: "C:\\image.png", contentHash: "fixture", durationFrames: 100, fps: null,
  width: 400, height: 200, hasAudio: false, proxyPath: null };
const clip: Clip = { id: "clip", assetId: asset.id, timelineStart: 30, sourceIn: 0, sourceOut: 60, speed: 1,
  audioLinked: true, transform: { x: 0.6, y: 0.4, scale: 0.5, opacity: 0.6 },
  crop: { left: 0.25, top: 0, right: 0, bottom: 0 } };
const selection = () => ({ config, project, clip, asset, frame: 45, offline: false });

function setComplement(kind: "shake" | "tint", phase: "entrance" | "exit", value: number) {
  const group = screen.getByRole("group", { name: `${kind === "shake" ? "Shake" : "Tint"} timing` });
  const bar = group.querySelector<HTMLElement>(".range-bar")!;
  Object.defineProperty(bar, "getBoundingClientRect", { configurable: true, value: () => ({ left: 0, width: 216, top: 0, height: 28, right: 216, bottom: 28 }) });
  const x = phase === "entrance" ? 8 + value : 208 - value;
  const current = Number(complementSlider(phase, kind).getAttribute("aria-valuenow"));
  const initial = phase === "entrance" ? 8 + current : 208 - current;
  fireEvent.pointerDown(bar, { button: 0, clientX: initial, pointerId: 1 });
  fireEvent.pointerMove(bar, { clientX: x, pointerId: 1 });
  fireEvent.pointerUp(bar, { clientX: x, pointerId: 1 });
}

function complementSlider(phase: "entrance" | "exit", kind: "shake" | "tint") {
  return screen.getByRole("slider", { name: `${phase === "entrance" ? "Entrance" : "Exit"} ${kind} (% of phase) slider` });
}

function stubCanvas() {
  const context: CanvasRenderingContext2D = Object.create(null);
  context.fillStyle = "";
  context.globalAlpha = 1;
  context.fillRect = vi.fn();
  context.drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
  return context;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.getAnimationLibrary).mockResolvedValue({ ok: true, data: { version: 1, revision: 0, lastOperationId: null, designs: [] } });
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute("open", ""); } },
    close: { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute("open"); } },
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("animation creator prototype", () => {
  it("keeps complementary controls transient, independently gated and scoped to each region", () => {
    const view = render(<AnimationCreator config={config} onClose={vi.fn()} showTransparencyPrototype />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Complementary animation experiment" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Picture layout" }), { target: { value: "vertical" } });
    expect(screen.queryByRole("slider", { name: /Entrance shake/ })).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance" }), { target: { value: "entrance.slide-left" } });
    setComplement("shake", "entrance", 50);
    setComplement("tint", "entrance", 75);
    fireEvent.click(screen.getByRole("button", { name: "Select region 2" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance" }), { target: { value: "entrance.fade" } });
    expect(complementSlider("entrance", "shake").getAttribute("aria-valuenow")).toBe("0");
    fireEvent.click(screen.getByRole("button", { name: "Select region 1" }));
    expect(complementSlider("entrance", "shake").getAttribute("aria-valuenow")).toBe("50");
    expect(complementSlider("entrance", "tint").getAttribute("aria-valuenow")).toBe("75");
    view.rerender(<AnimationCreator config={config} onClose={vi.fn()} showTransparencyPrototype={false} />);
    expect(screen.queryByRole("slider", { name: /Entrance shake/ })).toBeNull();
    expect(view.container.querySelector("filter")).not.toBeNull();
    view.rerender(<AnimationCreator config={config} onClose={vi.fn()} showTransparencyPrototype />);
    expect(complementSlider("entrance", "shake").getAttribute("aria-valuenow")).toBe("50");
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
    view.unmount();
    render(<AnimationCreator config={config} onClose={vi.fn()} showTransparencyPrototype />);
    expect(screen.getByRole("checkbox", { name: "Complementary animation experiment" })).toHaveProperty("checked", false);
  });

  it("uses independent shared bars with reachable phase handles and phase-relative bounds", () => {
    const view = render(<AnimationCreator config={config} onClose={vi.fn()} showTransparencyPrototype />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Complementary animation experiment" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance" }), { target: { value: "entrance.fade" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Exit" }), { target: { value: "exit.fade" } });
    expect(view.container.querySelectorAll(".complementary-timing .range-bar")).toHaveLength(2);
    expect(view.container.querySelectorAll(".complementary-timing input")).toHaveLength(0);
    setComplement("shake", "entrance", 100);
    setComplement("shake", "exit", 100);
    const entrance = complementSlider("entrance", "shake"), exit = complementSlider("exit", "shake");
    expect(entrance.getAttribute("aria-valuemax")).toBe("100");
    expect(exit.getAttribute("aria-valuetext")).toBe("100% of exit phase");
    fireEvent.keyDown(entrance, { key: "ArrowRight" });
    expect(entrance.getAttribute("aria-valuenow")).toBe("100");
    const bar = screen.getByRole("group", { name: "Shake timing" }).querySelector<HTMLElement>(".range-bar")!;
    fireEvent.pointerDown(bar, { button: 0, clientX: 108, pointerId: 2 });
    fireEvent.pointerMove(bar, { clientX: 58, pointerId: 2 });
    fireEvent.pointerUp(bar, { clientX: 58, pointerId: 2 });
    expect(entrance.getAttribute("aria-valuenow")).toBe("50");
    expect(exit.getAttribute("aria-valuenow")).toBe("100");
    setComplement("shake", "entrance", 100);
    fireEvent.pointerDown(bar, { button: 0, clientX: 108, pointerId: 3 });
    fireEvent.pointerMove(bar, { clientX: 158, pointerId: 3 });
    fireEvent.pointerUp(bar, { clientX: 158, pointerId: 3 });
    expect(entrance.getAttribute("aria-valuenow")).toBe("100");
    expect(exit.getAttribute("aria-valuenow")).toBe("50");
    fireEvent.keyDown(exit, { key: "End" });
    expect(exit.getAttribute("aria-valuenow")).toBe("0");
    expect(complementSlider("entrance", "tint").getAttribute("aria-valuenow")).toBe("0");
    fireEvent.change(screen.getByRole("combobox", { name: "Exit" }), { target: { value: "none" } });
    expect(screen.queryByRole("slider", { name: /Exit shake/ })).toBeNull();
  });

  it("restores the selected clip preview when the experiment is turned off", () => {
    render(<AnimationCreator config={config} onClose={vi.fn()} clipPreview={selection()} showTransparencyPrototype />);
    expect(screen.getByRole("combobox", { name: "Preview picture" })).toHaveProperty("value", "clip");
    fireEvent.click(screen.getByRole("checkbox", { name: "Complementary animation experiment" }));
    expect(screen.getByRole("combobox", { name: "Preview picture" })).toHaveProperty("value", "sample");
    fireEvent.click(screen.getByRole("checkbox", { name: "Complementary animation experiment" }));
    expect(screen.getByRole("combobox", { name: "Preview picture" })).toHaveProperty("value", "clip");
    expect(screen.getByRole("status").textContent).toContain("Loading");
  });

  it("renders slide shake vertically without changing the slide's horizontal position", () => {
    const callbacks = new Map<number, FrameRequestCallback>();
    let requestId = 0;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callbacks.set(++requestId, callback); return requestId; });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => callbacks.delete(id));
    const tick = (time: number) => {
      const [id, callback] = callbacks.entries().next().value!;
      callbacks.delete(id);
      act(() => callback(time));
    };
    const view = render(<AnimationCreator config={config} onClose={vi.fn()} showTransparencyPrototype />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Complementary animation experiment" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance" }), { target: { value: "entrance.slide-left" } });
    fireEvent.click(screen.getByRole("button", { name: "Play preview" }));
    tick(0);
    tick(170);
    fireEvent.click(screen.getByRole("button", { name: "Pause preview" }));
    const piece = view.container.querySelector<HTMLElement>(".animation-sample-piece")!;
    const before = piece.style.transform;
    setComplement("shake", "entrance", 100);
    const after = piece.style.transform;
    expect(before).toMatch(/, 0%\)/);
    expect(after).not.toMatch(/, 0%\)/);
    expect(after.split(",")[0]).toBe(before.split(",")[0]);
  });

  it("reports a synthetic export failure without writing projects or designs", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    render(<AnimationCreator config={config} onClose={vi.fn()} showTransparencyPrototype />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Complementary animation experiment" }));
    fireEvent.click(screen.getByRole("button", { name: "Export synthetic sample" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Synthetic export failed (HTTP 500)");
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
  });

  it("exports only transient sample settings and downloads the returned video", async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(["sample"], { type: "video/mp4" }) });
    vi.stubGlobal("fetch", request);
    vi.stubGlobal("URL", { createObjectURL: vi.fn().mockReturnValue("blob:sample"), revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(<AnimationCreator config={config} onClose={vi.fn()} showTransparencyPrototype />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Complementary animation experiment" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance" }), { target: { value: "entrance.fade" } });
    setComplement("shake", "entrance", 50);
    fireEvent.click(screen.getByRole("button", { name: "Export synthetic sample" }));
    await waitFor(() => expect(click).toHaveBeenCalledOnce());
    const [url, options] = request.mock.calls[0]!;
    expect(url).toBe("http://engine/experiments/complementary-sample");
    expect(JSON.parse(options.body)).toEqual({
      layout: "whole", animations: [{ entrance: { id: "entrance.fade", version: 1, durationFrames: 15 } }],
      effects: [{ entrance: { shake: 50 }, exit: {} }],
    });
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
  });

  it("saves only base animations when complementary effects are enabled", async () => {
    vi.mocked(api.writeAnimationLibrary).mockImplementation(async (_config, request) => ({
      ok: true, data: { version: 1, revision: 1, lastOperationId: request.operationId, designs: request.designs },
    }));
    render(<AnimationCreator config={config} onClose={vi.fn()} showTransparencyPrototype />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Save as new" })).toHaveProperty("disabled", false));
    fireEvent.click(screen.getByRole("checkbox", { name: "Complementary animation experiment" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance" }), { target: { value: "entrance.fade" } });
    setComplement("tint", "entrance", 50);
    fireEvent.change(screen.getByRole("textbox", { name: "Design name" }), { target: { value: "Base only" } });
    fireEvent.click(screen.getByRole("button", { name: "Save as new" }));
    await waitFor(() => expect(api.writeAnimationLibrary).toHaveBeenCalledOnce());
    const saved = vi.mocked(api.writeAnimationLibrary).mock.calls[0]![1].designs[0]!;
    expect(saved.regions).toEqual([{ entrance: { id: "entrance.fade", version: 1, durationFrames: 15 } }]);
  });

  it("keeps independent entrance and exit choices per region and resets them on layout changes", () => {
    render(<AnimationCreator config={config} onClose={vi.fn()} />);
    expect(screen.getByText(/Designs are never applied to your project/)).toBeDefined();
    fireEvent.change(screen.getByRole("combobox", { name: "Picture layout" }), { target: { value: "quarters" } });
    expect(within(screen.getByRole("group", { name: "Sample animation preview" })).getAllByRole("button")).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Select region 2" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance" }), { target: { value: "entrance.slide-left" } });
    fireEvent.click(screen.getByRole("button", { name: "Select region 4" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Exit" }), { target: { value: "exit.fade" } });
    fireEvent.click(screen.getByRole("button", { name: "Select region 2" }));
    expect((screen.getByRole("combobox", { name: "Entrance" }) as HTMLSelectElement).value).toBe("entrance.slide-left");
    expect((screen.getByRole("combobox", { name: "Exit" }) as HTMLSelectElement).value).toBe("none");
    fireEvent.click(screen.getByRole("button", { name: "Select region 4" }));
    expect((screen.getByRole("combobox", { name: "Exit" }) as HTMLSelectElement).value).toBe("exit.fade");
    fireEvent.change(screen.getByRole("combobox", { name: "Picture layout" }), { target: { value: "vertical" } });
    expect(screen.getByRole("dialog", { name: "Change picture layout" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Keep current layout" }));
    expect(screen.getByRole("combobox", { name: "Picture layout" })).toHaveProperty("value", "quarters");
    expect(screen.getByRole("combobox", { name: "Exit" })).toHaveProperty("value", "exit.fade");
    fireEvent.change(screen.getByRole("combobox", { name: "Picture layout" }), { target: { value: "vertical" } });
    fireEvent.click(screen.getByRole("button", { name: "Clear choices and change layout" }));
    expect((screen.getByRole("combobox", { name: "Entrance" }) as HTMLSelectElement).value).toBe("none");
    expect((screen.getByRole("combobox", { name: "Exit" }) as HTMLSelectElement).value).toBe("none");
    expect(within(screen.getByRole("group", { name: "Sample animation preview" })).getAllByRole("button")).toHaveLength(2);
    fireEvent.change(screen.getByRole("combobox", { name: "Picture layout" }), { target: { value: "horizontal" } });
    const bottom = screen.getByRole("button", { name: "Select region 2" });
    expect(bottom.style.top).toBe("50%");
    expect(bottom.style.height).toBe("50%");
  });

  it("plays, pauses, resumes and restarts the independent catalog effects", () => {
    const callbacks = new Map<number, FrameRequestCallback>();
    let requestId = 0;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { callbacks.set(++requestId, callback); return requestId; });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => callbacks.delete(id));
    const tick = (time: number) => {
      const entry = callbacks.entries().next().value;
      if (!entry) throw new Error("No preview frame was scheduled.");
      const [id, callback] = entry;
      callbacks.delete(id);
      act(() => callback(time));
    };
    const view = render(<AnimationCreator config={config} onClose={vi.fn()} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Picture layout" }), { target: { value: "vertical" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Exit" }), { target: { value: "exit.fade" } });
    fireEvent.click(screen.getByRole("button", { name: "Select region 2" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance" }), { target: { value: "entrance.slide-left" } });
    const pieces = view.container.querySelectorAll<HTMLElement>(".animation-sample-piece");
    expect(pieces[1]!.style.transform).toContain("translate(-250%");
    fireEvent.click(screen.getByRole("button", { name: "Play preview" }));
    tick(0);
    tick(250);
    expect(pieces[1]!.style.transform).not.toContain("translate(-250%");
    expect(pieces[0]!.style.transform).toContain("translate(0%");
    const pausedTransform = pieces[1]!.style.transform;
    fireEvent.click(screen.getByRole("button", { name: "Pause preview" }));
    expect(callbacks.size).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Play preview" }));
    tick(1000);
    expect(pieces[1]!.style.transform).toBe(pausedTransform);
    tick(4000);
    expect(screen.getByRole("button", { name: "Play preview" })).toBeDefined();
    expect(pieces[1]!.style.transform).toContain("translate(0%");
    expect(pieces[0]!.style.opacity).toBe("0");
    fireEvent.click(screen.getByRole("button", { name: "Restart preview" }));
    expect(pieces[0]!.style.opacity).toBe("1");
    expect(pieces[1]!.style.transform).toContain("translate(-250%");
  });

  it("renders the selected image with saved crop, placement and opacity before dividing it", () => {
    const context = stubCanvas();
    const view = render(<AnimationCreator config={config} onClose={vi.fn()} clipPreview={selection()} />);
    expect(screen.getByText("Loading the selected clip frame...")).toBeDefined();
    expect(screen.getByRole("button", { name: "Play preview" })).toHaveProperty("disabled", true);
    const image = view.container.querySelector("img")!;
    Object.defineProperties(image, { naturalWidth: { value: 400 }, naturalHeight: { value: 200 } });
    fireEvent.load(image);
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 640, 360);
    expect(context.globalAlpha).toBe(0.6);
    expect(context.drawImage).toHaveBeenCalledWith(image, 100, 0, 300, 200,
      expect.closeTo(304), expect.closeTo(64), expect.closeTo(240), expect.closeTo(160));
    expect(screen.getByRole("button", { name: "Play preview" })).toHaveProperty("disabled", false);
    fireEvent.change(screen.getByRole("combobox", { name: "Picture layout" }), { target: { value: "quarters" } });
    expect(within(screen.getByRole("group", { name: "Selected clip animation preview" })).getAllByRole("button")).toHaveLength(4);
    expect(view.container.querySelectorAll(".animation-sample-piece canvas")).toHaveLength(4);
  });

  it("previews the clip over transparency without changing its saved design or the default black preview", () => {
    const context = stubCanvas();
    const close = vi.fn();
    const props = { config, onClose: close, clipPreview: selection() };
    const view = render(<AnimationCreator {...props} showTransparencyPrototype />);
    const loadImage = () => {
      const image = view.container.querySelector("img")!;
      Object.defineProperties(image, { naturalWidth: { value: 400 }, naturalHeight: { value: 200 } });
      fireEvent.load(image);
      return image;
    };
    loadImage();
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 640, 360);
    vi.mocked(context.fillRect).mockClear();
    const toggle = screen.getByRole("checkbox", { name: "Preview transparent regions (experiment)" });
    fireEvent.click(toggle);
    const image = loadImage();
    expect(context.fillRect).not.toHaveBeenCalled();
    expect(context.drawImage).toHaveBeenCalledWith(image, 100, 0, 300, 200,
      expect.closeTo(304), expect.closeTo(64), expect.closeTo(240), expect.closeTo(160));
    expect(screen.getByRole("group", { name: "Selected clip animation preview" }).className).toContain("animation-sample-transparent");
    view.rerender(<AnimationCreator {...props} showTransparencyPrototype={false} />);
    expect(screen.queryByRole("checkbox", { name: "Preview transparent regions (experiment)" })).toBeNull();
    expect(screen.getByText(/Checkerboard represents transparency/)).toBeDefined();
    view.rerender(<AnimationCreator {...props} showTransparencyPrototype />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Preview transparent regions (experiment)" }));
    loadImage();
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 640, 360);
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close animation creator" }));
    expect(close).toHaveBeenCalledOnce();
    view.unmount();
    render(<AnimationCreator {...props} showTransparencyPrototype />);
    expect(screen.getByRole("checkbox", { name: "Preview transparent regions (experiment)" })).toHaveProperty("checked", false);
  });

  it("fits media with missing dimensions and keeps tiny frame regions drawable", () => {
    const context = stubCanvas();
    const tinyProject = { ...project, settings: { ...project.settings, width: 1, height: 1 } };
    const view = render(<AnimationCreator config={config} onClose={vi.fn()} clipPreview={{ ...selection(), project: tinyProject,
      asset: { ...asset, width: null, height: null }, clip: { ...clip, crop: undefined, transform: undefined } }} />);
    const image = view.container.querySelector("img")!;
    Object.defineProperties(image, { naturalWidth: { value: 400 }, naturalHeight: { value: 200 } });
    fireEvent.load(image);
    expect(context.drawImage).toHaveBeenCalledWith(image, 0, 0, 400, 200, 0, 0.5, 2, 1);
    fireEvent.change(screen.getByRole("combobox", { name: "Picture layout" }), { target: { value: "quarters" } });
    for (const canvas of view.container.querySelectorAll<HTMLCanvasElement>(".animation-sample-piece canvas")) {
      expect(canvas.width).toBe(1);
      expect(canvas.height).toBe(1);
    }
  });

  it("includes the clip's saved zoom and entrance animation at the chosen frame", () => {
    const context = stubCanvas();
    const editedClip: Clip = { ...clip,
      animations: { entrance: { id: "entrance.fade", version: 1, durationFrames: 15 } },
      zoomRanges: [{ id: "zoom", version: 1, startPercent: 0, endPercent: 100,
        startScale: 2, endScale: 2, easing: "smoothstep", focus: { x: 0.5, y: 0.5 } }],
    };
    const view = render(<AnimationCreator config={config} onClose={vi.fn()} clipPreview={{ ...selection(), clip: editedClip, frame: 30 }} />);
    const image = view.container.querySelector("img")!;
    Object.defineProperties(image, { naturalWidth: { value: 400 }, naturalHeight: { value: 200 } });
    fireEvent.load(image);
    expect(context.globalAlpha).toBe(0);
    expect(context.drawImage).toHaveBeenCalledWith(image, 100, 0, 300, 200,
      expect.closeTo(224), expect.closeTo(-16), expect.closeTo(480), expect.closeTo(320));
  });

  it("seeks one muted video to the selected frame and uses the clip start when the playhead is outside", () => {
    const context = stubCanvas();
    const videoAsset: Asset = { ...asset, id: "video", name: "video.mp4", kind: "video", proxyPath: "proxy.mp4", fps: project.settings.fps };
    const videoClip: Clip = { ...clip, assetId: "video", sourceIn: 15, sourceOut: 105, speed: 2 };
    const view = render(<AnimationCreator config={config} onClose={vi.fn()} clipPreview={{ ...selection(), asset: videoAsset, clip: videoClip }} />);
    const video = view.container.querySelector("video")!;
    expect(video.muted).toBe(true);
    expect(video.getAttribute("src")).toContain("/media/video/proxy?");
    Object.defineProperties(video, {
      duration: { value: 30 }, readyState: { configurable: true, value: 1 },
      videoWidth: { value: 400 }, videoHeight: { value: 200 },
    });
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(1.5);
    Object.defineProperty(video, "readyState", { configurable: true, value: 2 });
    fireEvent.seeked(video);
    expect(context.drawImage).toHaveBeenCalledWith(video, expect.any(Number), expect.any(Number), expect.any(Number),
      expect.any(Number), expect.any(Number), expect.any(Number), expect.any(Number), expect.any(Number));
    view.unmount();
    render(<AnimationCreator config={config} onClose={vi.fn()} clipPreview={{ ...selection(), frame: 0 }} />);
    expect(screen.getByText(/clip start; playhead was outside the clip/)).toBeDefined();
  });

  it("reports unavailable media and allows retry or an explicit return to the sample", () => {
    const videoAsset: Asset = { ...asset, id: "video", kind: "video", proxyPath: "proxy.mp4", fps: project.settings.fps };
    const view = render(<AnimationCreator config={config} onClose={vi.fn()} clipPreview={{ ...selection(), asset: videoAsset }} />);
    fireEvent.error(view.container.querySelector("video")!);
    expect(screen.getByRole("alert").textContent).toContain("optimized preview");
    fireEvent.click(screen.getByRole("button", { name: "Try original source" }));
    expect(view.container.querySelector("video")!.getAttribute("src")).toContain("/media/video/source?");
    fireEvent.error(view.container.querySelector("video")!);
    expect(screen.getByRole("button", { name: "Retry clip frame" })).toBeDefined();
    fireEvent.change(screen.getByRole("combobox", { name: "Preview picture" }), { target: { value: "sample" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("group", { name: "Sample animation preview" })).toBeDefined();
    view.unmount();
    render(<AnimationCreator config={config} onClose={vi.fn()} clipPreview={{ ...selection(), offline: true }} />);
    expect(screen.getByRole("alert").textContent).toContain("offline");
    expect(screen.queryByRole("button", { name: "Retry clip frame" })).toBeNull();
  });

  it("reports a loading timeout and allows a retry", () => {
    vi.useFakeTimers();
    render(<AnimationCreator config={config} onClose={vi.fn()} clipPreview={selection()} />);
    act(() => vi.advanceTimersByTime(12000));
    expect(screen.getByRole("alert").textContent).toContain("took too long");
    fireEvent.click(screen.getByRole("button", { name: "Retry clip frame" }));
    expect(screen.getByRole("status").textContent).toContain("Loading");
  });

  it("saves, reopens, renames and deletes a regional design without changing the open draft", async () => {
    let stored: AnimationLibrary = { version: 1, revision: 0, lastOperationId: null, designs: [] };
    vi.mocked(api.getAnimationLibrary).mockImplementation(async () => ({ ok: true, data: stored }));
    vi.mocked(api.writeAnimationLibrary).mockImplementation(async (_config, request) => {
      stored = { version: 1, revision: stored.revision + 1, lastOperationId: request.operationId, designs: request.designs };
      return { ok: true, data: stored };
    });
    const view = render(<AnimationCreator config={config} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Save as new" })).toHaveProperty("disabled", false));
    fireEvent.change(screen.getByRole("combobox", { name: "Picture layout" }), { target: { value: "quarters" } });
    fireEvent.click(screen.getByRole("button", { name: "Select region 2" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance" }), { target: { value: "entrance.fade" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Design name" }), { target: { value: "My design" } });
    fireEvent.click(screen.getByRole("button", { name: "Save as new" }));
    await waitFor(() => expect(stored.designs).toHaveLength(1));
    expect(stored.designs[0]).toMatchObject({ name: "My design", layout: "quarters",
      regions: [{}, { entrance: { id: "entrance.fade", version: 1, durationFrames: 15 } }, {}, {}] });
    view.unmount();
    render(<AnimationCreator config={config} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("option", { name: "My design" })).toBeDefined());
    fireEvent.change(screen.getByRole("combobox", { name: "Saved designs" }), { target: { value: stored.designs[0]!.id } });
    fireEvent.click(screen.getByRole("button", { name: "Load design" }));
    expect(screen.getByRole("combobox", { name: "Picture layout" })).toHaveProperty("value", "quarters");
    fireEvent.click(screen.getByRole("button", { name: "Select region 2" }));
    expect(screen.getByRole("combobox", { name: "Entrance" })).toHaveProperty("value", "entrance.fade");
    fireEvent.change(screen.getByRole("textbox", { name: "Design name" }), { target: { value: "Renamed" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(stored.designs[0]!.name).toBe("Renamed"));
    fireEvent.click(screen.getByRole("button", { name: "Delete design" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm design deletion" }));
    await waitFor(() => expect(stored.designs).toHaveLength(0));
    expect(screen.getByRole("textbox", { name: "Design name" })).toHaveProperty("value", "Renamed");
    expect(screen.getByRole("combobox", { name: "Entrance" })).toHaveProperty("value", "entrance.fade");
  });

  it("keeps a draft after an unconfirmed save and requires a library reload", async () => {
    vi.mocked(api.writeAnimationLibrary).mockResolvedValue({ ok: false, code: "REQUEST_TIMEOUT", message: "Response timed out." });
    const close = vi.fn();
    render(<AnimationCreator config={config} onClose={close} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Save as new" })).toHaveProperty("disabled", false));
    fireEvent.change(screen.getByRole("textbox", { name: "Design name" }), { target: { value: "Draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Save as new" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("not confirmed"));
    expect(screen.getByRole("button", { name: "Save as new" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Reload library" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save as new" })).toHaveProperty("disabled", false));
    expect(screen.getByRole("textbox", { name: "Design name" })).toHaveProperty("value", "Draft");
    await waitFor(() => expect(screen.getByRole("button", { name: "Close animation creator" })).toHaveProperty("disabled", false));
    fireEvent.click(screen.getByRole("button", { name: "Close animation creator" }));
    expect(close).not.toHaveBeenCalled();
    const confirmation = screen.getByRole("dialog", { name: "Discard unsaved changes" });
    expect(document.activeElement).toBe(within(confirmation).getByRole("button", { name: "Keep editing" }));
    fireEvent(confirmation, new Event("cancel", { bubbles: true, cancelable: true }));
    expect(screen.queryByRole("dialog", { name: "Discard unsaved changes" })).toBeNull();
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close animation creator" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard changes and close" }));
    expect(close).toHaveBeenCalledOnce();
  });

  it("asks before replacing an unsaved draft with a saved design", async () => {
    const saved = { id: "00000000-0000-4000-8000-000000000001", name: "Saved", layout: "vertical" as const, regions: [{}, {}] };
    vi.mocked(api.getAnimationLibrary).mockResolvedValue({ ok: true, data: {
      version: 1, revision: 1, lastOperationId: null, designs: [saved],
    } });
    render(<AnimationCreator config={config} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("option", { name: "Saved" })).toBeDefined());
    fireEvent.change(screen.getByRole("textbox", { name: "Design name" }), { target: { value: "Unsaved" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Saved designs" }), { target: { value: saved.id } });
    fireEvent.click(screen.getByRole("button", { name: "Load design" }));
    const confirmation = screen.getByRole("dialog", { name: "Discard unsaved draft" });
    expect(document.activeElement).toBe(within(confirmation).getByRole("button", { name: "Keep draft" }));
    fireEvent.keyDown(confirmation, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Discard unsaved draft" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Load design" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep draft" }));
    expect(screen.getByRole("textbox", { name: "Design name" })).toHaveProperty("value", "Unsaved");
    fireEvent.click(screen.getByRole("button", { name: "Load design" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard draft and load" }));
    expect(screen.getByRole("textbox", { name: "Design name" })).toHaveProperty("value", "Saved");
    expect(screen.getByRole("combobox", { name: "Picture layout" })).toHaveProperty("value", "vertical");
  });

  it("reconciles an unconfirmed save and keeps the original design editable after a reload", async () => {
    let stored: AnimationLibrary = { version: 1, revision: 1, lastOperationId: null, designs: [{
      id: "00000000-0000-4000-8000-000000000001", name: "Saved", layout: "whole", regions: [{}],
    }] };
    vi.mocked(api.getAnimationLibrary).mockImplementation(async () => ({ ok: true, data: stored }));
    vi.mocked(api.writeAnimationLibrary).mockImplementationOnce(async (_config, request) => {
      stored = { version: 1, revision: 2, lastOperationId: request.operationId, designs: request.designs };
      return { ok: false, code: "REQUEST_TIMEOUT", message: "Response timed out." };
    });
    render(<AnimationCreator config={config} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("option", { name: "Saved" })).toBeDefined());
    fireEvent.change(screen.getByRole("combobox", { name: "Saved designs" }), { target: { value: stored.designs[0]!.id } });
    fireEvent.click(screen.getByRole("button", { name: "Load design" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance" }), { target: { value: "entrance.fade" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("not confirmed"));
    fireEvent.click(screen.getByRole("button", { name: "Reload library" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("contains your saved design"));
    expect(screen.getByRole("button", { name: "Save changes" })).toHaveProperty("disabled", false);
    expect(screen.getByRole("combobox", { name: "Entrance" })).toHaveProperty("value", "entrance.fade");
  });

  it("allows retrying an unconfirmed change that was not saved", async () => {
    let stored: AnimationLibrary = { version: 1, revision: 1, lastOperationId: null, designs: [{
      id: "00000000-0000-4000-8000-000000000001", name: "Saved", layout: "whole", regions: [{}],
    }] };
    vi.mocked(api.getAnimationLibrary).mockImplementation(async () => ({ ok: true, data: stored }));
    vi.mocked(api.writeAnimationLibrary)
      .mockResolvedValueOnce({ ok: false, code: "REQUEST_TIMEOUT", message: "Response timed out." })
      .mockImplementationOnce(async (_config, request) => {
        stored = { version: 1, revision: 2, lastOperationId: request.operationId, designs: request.designs };
        return { ok: true, data: stored };
      });
    render(<AnimationCreator config={config} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("option", { name: "Saved" })).toBeDefined());
    fireEvent.change(screen.getByRole("combobox", { name: "Saved designs" }), { target: { value: stored.designs[0]!.id } });
    fireEvent.click(screen.getByRole("button", { name: "Load design" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance" }), { target: { value: "entrance.fade" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("not confirmed"));
    fireEvent.click(screen.getByRole("button", { name: "Reload library" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("retry saving"));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(stored.designs[0]!.regions[0]!.entrance?.id).toBe("entrance.fade"));
    expect(stored.designs).toHaveLength(1);
  });

  it("recognizes an unconfirmed new design that was saved without creating a duplicate", async () => {
    let stored: AnimationLibrary = { version: 1, revision: 0, lastOperationId: null, designs: [] };
    vi.mocked(api.getAnimationLibrary).mockImplementation(async () => ({ ok: true, data: stored }));
    vi.mocked(api.writeAnimationLibrary).mockImplementationOnce(async (_config, request) => {
      stored = { version: 1, revision: 1, lastOperationId: request.operationId, designs: request.designs };
      return { ok: false, code: "REQUEST_TIMEOUT", message: "Response timed out." };
    });
    render(<AnimationCreator config={config} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Save as new" })).toHaveProperty("disabled", false));
    fireEvent.change(screen.getByRole("textbox", { name: "Design name" }), { target: { value: "New design" } });
    fireEvent.click(screen.getByRole("button", { name: "Save as new" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("not confirmed"));
    fireEvent.click(screen.getByRole("button", { name: "Reload library" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("contains your saved design"));
    expect(screen.getByRole("button", { name: "Save changes" })).toHaveProperty("disabled", false);
    expect(screen.getByRole("combobox", { name: "Saved designs" })).toHaveProperty("value", stored.designs[0]!.id);
    expect(stored.designs).toHaveLength(1);
  });

  it("protects a changed saved design while retaining the current draft", async () => {
    let stored: AnimationLibrary = { version: 1, revision: 1, lastOperationId: null, designs: [{
      id: "00000000-0000-4000-8000-000000000001", name: "Saved", layout: "whole", regions: [{}],
    }] };
    vi.mocked(api.getAnimationLibrary).mockImplementation(async () => ({ ok: true, data: stored }));
    vi.mocked(api.writeAnimationLibrary).mockImplementation(async (_config, request) => {
      stored = { version: 1, revision: stored.revision + 1, lastOperationId: request.operationId, designs: request.designs };
      return { ok: true, data: stored };
    });
    render(<AnimationCreator config={config} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("option", { name: "Saved" })).toBeDefined());
    fireEvent.change(screen.getByRole("combobox", { name: "Saved designs" }), { target: { value: stored.designs[0]!.id } });
    fireEvent.click(screen.getByRole("button", { name: "Load design" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance" }), { target: { value: "entrance.fade" } });
    stored = { ...stored, revision: 2, designs: [{ ...stored.designs[0]!, regions: [{
      exit: { id: "exit.zoom", version: 1, durationFrames: 15 },
    }] }] };
    fireEvent.click(screen.getByRole("button", { name: "Reload library" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("changed"));
    expect(screen.getByRole("button", { name: "Save changes" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Review changed design" }));
    expect(screen.getByRole("dialog", { name: "Review saved design changes" }).textContent).toContain("Zoom out");
    fireEvent.click(screen.getByRole("button", { name: "Replace saved design" }));
    await waitFor(() => expect(stored.designs[0]!.regions[0]!.entrance?.id).toBe("entrance.fade"));
  });
});
