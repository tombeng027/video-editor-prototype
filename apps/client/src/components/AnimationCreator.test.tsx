// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEmptyProject } from "@ve/timeline-core";
import type { AnimationLibrary, Asset, Clip } from "@ve/schema";
import * as api from "../projectApi.js";
import { rememberImport } from "../presetImport.js";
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

describe("Motion Lab preset import", () => {
  afterEach(() => rememberImport(config.url, null));
  const candidate = { name: "Wave", layout: "whole" as const, regions: [{
    entrance: { id: "entrance.fade" as const, version: 1 as const, durationFrames: 15 },
    effects: { entrance: { shake: 50, tint: 75 }, exit: {} },
  }] };
  const saved = { ...candidate, name: "WAVE", id: "102b0c5c-9114-4bd2-8b90-2f5ed6ac4308" };
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  async function setup(readPreset: () => Promise<unknown>, count = 1) {
    vi.stubGlobal("veDesktop", { readPreset });
    vi.mocked(api.getAnimationLibrary).mockResolvedValue({ ok: true, data: {
      version: 1, revision: 8, lastOperationId: null,
      designs: Array.from({ length: count }, (_, i) => i ? { ...saved, id: crypto.randomUUID(), name: "Entry " + i } : saved),
    } });
    render(<AnimationCreator config={config} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Import preset" })).toHaveProperty("disabled", false));
    fireEvent.change(screen.getByLabelText("Design name"), { target: { value: "Unfinished" } });
    fireEvent.change(screen.getByLabelText("Picture layout"), { target: { value: "vertical" } });
    fireEvent.change(screen.getByLabelText("Preview frame"), { target: { value: "31" } });
    click("Import preset");
  }
  const accept = async () => {
    const button = await screen.findByRole("button", { name: "Add to library" });
    await waitFor(() => expect(button).toHaveProperty("disabled", false));
    fireEvent.click(button);
    return button;
  };
  const read = async () => ({ status: "ready", candidate });
  const success = () => vi.mocked(api.writeAnimationLibrary).mockImplementation(async (_, request) => ({
    ok: true, data: { version: 1, revision: request.expectedRevision + 1, lastOperationId: request.operationId, designs: request.designs },
  }));

  it("appends exactly once, keeps the draft and prompts before opening the imported design", async () => {
    let release!: () => void;
    const pause = new Promise<void>(resolve => { release = resolve; });
    vi.mocked(api.writeAnimationLibrary).mockImplementationOnce(async (_, request) => {
      await pause;
      return { ok: true, data: { version: 1, revision: 9, lastOperationId: request.operationId, designs: request.designs } };
    });
    await setup(read);
    const name = await screen.findByLabelText("Proposed library name");
    fireEvent.change(name, { target: { value: " New wave " } });
    const button = await accept();
    fireEvent.click(button);
    expect(screen.getByRole("button", { name: "Close review" })).toHaveProperty("disabled", true);
    fireEvent.keyDown(screen.getByRole("dialog", { name: "Review preset" }), { key: "Escape" });
    expect(api.writeAnimationLibrary).toHaveBeenCalledOnce();
    const request = vi.mocked(api.writeAnimationLibrary).mock.calls[0]![1];
    expect(request.expectedRevision).toBe(8);
    expect(request.designs).toEqual([saved, { ...candidate, name: "New wave", id: expect.any(String) }]);
    expect(request.designs[1]!.id).not.toBe(saved.id);
    expect(request.operationId).not.toBe(request.designs[1]!.id);
    await act(async () => release());
    await screen.findByText(/Added “New wave”/);
    expect(screen.getByLabelText("Design name")).toHaveProperty("value", "Unfinished");
    expect(screen.getByLabelText("Saved designs")).toHaveProperty("value", "");
    click("Open design");
    click("Keep draft");
    expect(screen.getByLabelText("Saved designs")).toHaveProperty("value", "");
    click("New wave");
    click("Load design");
    click("Discard draft and load");
    expect(screen.getByLabelText("Design name")).toHaveProperty("value", "New wave");
    expect(screen.getByLabelText("Tint · entrance duration")).toHaveProperty("value", "75");
    expect(api.getAnimationLibrary).toHaveBeenCalledOnce();
  });

  it("rechecks a conflict and requires confirmation of the new name and revision", async () => {
    success().mockResolvedValueOnce({ ok: false, code: "ANIMATION_LIBRARY_CONFLICT", message: "Changed" });
    await setup(read);
    await accept();
    await screen.findByText("Changed");
    const latest = { ...saved, name: "Wave (2)", id: crypto.randomUUID() };
    vi.mocked(api.getAnimationLibrary).mockResolvedValueOnce({ ok: true, data: {
      version: 1, revision: 9, lastOperationId: crypto.randomUUID(), designs: [saved, latest],
    } });
    click("Reload and review");
    await screen.findByText(/Library refreshed/);
    expect(api.writeAnimationLibrary).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Proposed library name")).toHaveProperty("value", "Wave (3)");
    await accept();
    await screen.findByRole("button", { name: "Open design" });
    const updated = vi.mocked(api.writeAnimationLibrary).mock.calls[1]![1];
    expect(updated.expectedRevision).toBe(9);
    expect(updated.designs.slice(0, 2)).toEqual([saved, latest]);
  });

  it("checks an uncertain write after closing review and never resubmits on mismatch or a lost read", async () => {
    const picker = vi.fn(read);
    vi.mocked(api.writeAnimationLibrary).mockResolvedValueOnce({ ok: false, code: "REQUEST_TIMEOUT", message: "Timeout" });
    await setup(picker);
    await accept();
    await screen.findByText(/Save unconfirmed for/);
    const attempt = vi.mocked(api.writeAnimationLibrary).mock.calls[0]![1];
    click("Close review");
    expect(screen.getByRole("button", { name: "Save as new" })).toHaveProperty("disabled", true);
    click("Check pending import");
    await screen.findByRole("button", { name: "Check library" });
    vi.mocked(api.getAnimationLibrary).mockResolvedValueOnce({ ok: false, code: "REQUEST_TIMEOUT", message: "Timeout" });
    click("Check library");
    await screen.findByText(/Could not read the library/);
    const data = { version: 1 as const, revision: 9, lastOperationId: attempt.operationId, designs: attempt.designs };
    vi.mocked(api.getAnimationLibrary).mockResolvedValueOnce({ ok: true, data: {
      ...data, designs: [saved, { ...attempt.designs[1]!, name: "Changed" }],
    } });
    click("Check library");
    await screen.findByText(/does not confirm/);
    expect(screen.queryByRole("button", { name: "Add to library" })).toBeNull();
    vi.mocked(api.getAnimationLibrary).mockResolvedValueOnce({ ok: true, data });
    click("Check library");
    await screen.findByRole("button", { name: "Open design" });
    click("Close review");
    expect(screen.getByLabelText("Design name")).toHaveProperty("value", "Unfinished");
    expect(api.writeAnimationLibrary).toHaveBeenCalledOnce();
    expect(picker).toHaveBeenCalledOnce();
  });

  it("reuses the same identifiers only on an explicit retry after an unchanged read", async () => {
    success().mockRejectedValueOnce(new Error("lost reply"));
    await setup(read);
    await accept();
    await screen.findByText(/Save unconfirmed for/);
    click("Check library");
    await screen.findByRole("button", { name: "Retry same import" });
    expect(api.writeAnimationLibrary).toHaveBeenCalledOnce();
    click("Retry same import");
    await screen.findByRole("button", { name: "Open design" });
    const calls = vi.mocked(api.writeAnimationLibrary).mock.calls;
    expect(calls[1]![1]).toEqual(calls[0]![1]);
  });

  it("reviews effects and name conflicts without changing draft, cursor, library or Undo", async () => {
    await setup(async () => ({ status: "ready", candidate }));
    const name = await screen.findByLabelText("Proposed library name");
    expect(name).toHaveProperty("value", "Wave (2)");
    expect(screen.getByText(/Shake 50% · Tint 75%/)).toBeDefined();
    fireEvent.change(name, { target: { value: " wave " } });
    expect(screen.getByText(/Choose a unique/)).toBeDefined();
    fireEvent.change(screen.getByLabelText("Sample frame"), { target: { value: "3" } });
    click("Next sample frame");
    expect(screen.getByLabelText("Sample frame")).toHaveProperty("value", "4");
    click("Loop sample");
    expect(screen.getByLabelText("Loop sample").getAttribute("aria-pressed")).toBe("true");
    fireEvent.change(screen.getByLabelText("Sample speed"), { target: { value: "2" } });
    click("Close review");
    expect(screen.getByLabelText("Design name")).toHaveProperty("value", "Unfinished");
    expect(screen.getByLabelText("Preview frame")).toHaveProperty("value", "31");
    expect(screen.getByLabelText("Picture layout")).toHaveProperty("value", "vertical");
    click("Undo design edit");
    expect(screen.getByLabelText("Picture layout")).toHaveProperty("value", "whole");
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
  });
  it("ignores late reads after dismissing and reopening review", async () => {
    let resolve!: (value: unknown) => void;
    const delayed = new Promise(done => { resolve = done; });
    await setup(vi.fn().mockReturnValueOnce(delayed).mockResolvedValue({ status: "ready", candidate }));
    click("Close review");
    click("Import preset");
    await screen.findByLabelText("Proposed library name");
    await act(async () => resolve({ status: "failed", code: "invalid-json" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText("Proposed library name")).toHaveProperty("value", "Wave (2)");
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
  });
  it("allows review when full without suggesting a replacement", async () => {
    await setup(async () => ({ status: "ready", candidate }), 200);
    expect((await screen.findByRole("alert")).textContent).toContain("200/200");
    expect(screen.queryByLabelText("Proposed library name")).toBeNull();
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
  });
  it("keeps picker cancellation quiet and rejects unsupported versions without writes", async () => {
    await setup(vi.fn().mockResolvedValueOnce({ status: "cancelled" }).mockResolvedValue({ status: "failed", code: "unsupported-version" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Review preset" })).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
    click("Import preset");
    expect((await screen.findByRole("alert")).textContent).toContain("unsupported");
    expect(screen.queryByLabelText("Sample frame")).toBeNull();
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
  });
});

describe("Motion Lab preset export", () => {
  const saved = { id: "102b0c5c-9114-4bd2-8b90-2f5ed6ac4308", name: "Arrival", layout: "whole" as const, regions: [{}] };
  const other = { ...saved, id: "102b0c5c-9114-4bd2-8b90-2f5ed6ac4309", name: "Other" };
  const library: AnimationLibrary = { version: 1, revision: 2, lastOperationId: null, designs: [saved, other] };
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  async function openDraft() {
    const exportPreset = vi.fn().mockResolvedValue({ status: "saved", filename: "output.ubeanim" });
    vi.stubGlobal("veDesktop", { exportPreset });
    vi.mocked(api.getAnimationLibrary).mockResolvedValue({ ok: true, data: library });
    render(<AnimationCreator config={config} onClose={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Export preset" })).toHaveProperty("disabled", true);
    fireEvent.click(await screen.findByRole("button", { name: saved.name }));
    click("Load design");
    fireEvent.change(screen.getByLabelText("Design name"), { target: { value: "Edited" } });
    return exportPreset;
  }

  it("can cancel or export the original without replacing the draft", async () => {
    const exportPreset = await openDraft();
    click("Export preset");
    click("Cancel");
    expect(exportPreset).not.toHaveBeenCalled();
    click("Export preset");
    click("Export saved version");
    await screen.findByText(/output.ubeanim/);
    expect(exportPreset).toHaveBeenCalledWith(saved);
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Design name")).toHaveProperty("value", "Edited");
  });

  it("exports a different selection without loading it, including native cancellation", async () => {
    const exportPreset = await openDraft();
    exportPreset.mockResolvedValueOnce({ status: "cancelled" });
    click("Other");
    click("Export preset");
    await screen.findByText("Export canceled.");
    expect(exportPreset).toHaveBeenCalledWith(other);
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Design name")).toHaveProperty("value", "Edited");
  });

  it("exports only the confirmed updated version after Save first", async () => {
    const exportPreset = await openDraft();
    vi.mocked(api.writeAnimationLibrary).mockImplementationOnce(async (_, request) => ({
      ok: true, data: { ...library, designs: request.designs, revision: 3, lastOperationId: request.operationId },
    }));
    click("Export preset");
    click("Save first");
    await screen.findByText(/Design saved locally.*output.ubeanim/);
    expect(exportPreset).toHaveBeenCalledExactlyOnceWith({ ...saved, name: "Edited" });
  });

  it.each(["rejected", "timeout", "mismatch"])("stops before the picker on a %s save", async outcome => {
    const exportPreset = await openDraft();
    vi.mocked(api.writeAnimationLibrary).mockResolvedValueOnce(outcome === "mismatch"
      ? { ok: true, data: library }
      : { ok: false, code: outcome === "timeout" ? "REQUEST_TIMEOUT" : "INVALID_ANIMATION_LIBRARY", message: "Failed" });
    click("Export preset");
    click("Save first");
    await screen.findByRole("alert");
    expect(exportPreset).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Design name")).toHaveProperty("value", "Edited");
  });
});

describe("Motion Lab prototype", () => {
  it("keeps complementary controls transient, independently gated and scoped to each region", () => {
    const view = render(<AnimationCreator experiment config={config} onClose={vi.fn()} showTransparencyPrototype />);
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
    view.rerender(<AnimationCreator config={config} onClose={vi.fn()} experiment showTransparencyPrototype={false} />);
    expect(screen.queryByRole("slider", { name: /Entrance shake/ })).toBeNull();
    expect(view.container.querySelector("filter")).not.toBeNull();
    view.rerender(<AnimationCreator config={config} onClose={vi.fn()} experiment showTransparencyPrototype />);
    expect(complementSlider("entrance", "shake").getAttribute("aria-valuenow")).toBe("50");
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
    view.unmount();
    render(<AnimationCreator config={config} onClose={vi.fn()} showTransparencyPrototype />);
    expect(screen.queryByRole("checkbox", { name: "Complementary animation experiment" })).toBeNull();
  });

  it("uses independent shared bars with reachable phase handles and phase-relative bounds", () => {
    const view = render(<AnimationCreator experiment config={config} onClose={vi.fn()} showTransparencyPrototype />);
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

  it("isolates the synthetic session from the next selected clip preview", () => {
    const view = render(<AnimationCreator config={config} onClose={vi.fn()} experiment showTransparencyPrototype />);
    expect(screen.getByRole("combobox", { name: "Preview picture" })).toHaveProperty("disabled", true);
    view.unmount();
    render(<AnimationCreator config={config} onClose={vi.fn()} clipPreview={selection()} showTransparencyPrototype />);
    expect(screen.queryByText(/Synthetic sample only/)).toBeNull();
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
    const view = render(<AnimationCreator experiment config={config} onClose={vi.fn()} showTransparencyPrototype />);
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
    render(<AnimationCreator experiment config={config} onClose={vi.fn()} showTransparencyPrototype />);
    fireEvent.click(screen.getByRole("button", { name: "Export synthetic sample" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Synthetic export failed (HTTP 500)");
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
  });

  it("exports only transient sample settings and downloads the returned video", async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(["sample"], { type: "video/mp4" }) });
    vi.stubGlobal("fetch", request);
    vi.stubGlobal("URL", { createObjectURL: vi.fn().mockReturnValue("blob:sample"), revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(<AnimationCreator experiment config={config} onClose={vi.fn()} showTransparencyPrototype />);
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
    render(<AnimationCreator experiment config={config} onClose={vi.fn()} showTransparencyPrototype />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Save as new" })).toHaveProperty("disabled", false));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance" }), { target: { value: "entrance.fade" } });
    setComplement("tint", "entrance", 50);
    fireEvent.change(screen.getByRole("textbox", { name: "Design name" }), { target: { value: "Base only" } });
    fireEvent.click(screen.getByRole("button", { name: "Save as new" }));
    await waitFor(() => expect(api.writeAnimationLibrary).toHaveBeenCalledOnce());
    const saved = vi.mocked(api.writeAnimationLibrary).mock.calls[0]![1].designs[0]!;
    expect(saved.regions).toEqual([{ entrance: { id: "entrance.fade", version: 1, durationFrames: 15 } }]);
  });

  it("saves edited direction, fade, easing and distance in a Motion Lab design", async () => {
    vi.mocked(api.writeAnimationLibrary).mockImplementation(async (_config, request) => ({
      ok: true, data: { version: 1, revision: 1, lastOperationId: request.operationId, designs: request.designs },
    }));
    render(<AnimationCreator config={config} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Save as new" })).toHaveProperty("disabled", false));
    const choose = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    choose("Entrance", "entrance.slide");
    choose("Slide from", "bottom-right");
    choose("Entrance easing", "ease-out");
    const travel = screen.getByLabelText("Entrance distance (%)");
    fireEvent.pointerDown(travel);
    choose("Entrance distance (%)", "80");
    choose("Entrance distance (%)", "65");
    fireEvent.pointerUp(travel);
    fireEvent.click(screen.getByLabelText("Undo design edit"));
    expect((travel as HTMLInputElement).value).toBe("100");
    fireEvent.click(screen.getByLabelText("Redo design edit"));
    choose("Exit", "exit.fade");
    choose("Ending opacity (%)", "35");
    choose("Design name", "Travel");
    fireEvent.click(screen.getByRole("button", { name: "Save as new" }));
    await waitFor(() => expect(api.writeAnimationLibrary).toHaveBeenCalledOnce());
    expect(vi.mocked(api.writeAnimationLibrary).mock.calls[0]![1].designs[0]!.regions).toEqual([{
      entrance: { id: "entrance.slide", version: 2, durationFrames: 15, distancePercent: 65, direction: "bottom-right", easing: "ease-out" },
      exit: { id: "exit.fade", version: 2, durationFrames: 15, opacityPercent: 35 },
    }]);
  });

  it("keeps independent entrance and exit choices per region and resets them on layout changes", () => {
    render(<AnimationCreator config={config} onClose={vi.fn()} />);
    expect(screen.getByText(/Saving a design leaves your timeline unchanged/)).toBeDefined();
    const library = screen.getByRole("region", { name: "Custom animation library" });
    expect(library.textContent).toMatch(/Properties → Animations → Custom animations.*Apply animations/);
    expect(library.textContent).toContain("Clips keep their own copies");
    fireEvent.change(screen.getByRole("combobox", { name: "Picture layout" }), { target: { value: "quarters" } });
    expect(within(screen.getByRole("group", { name: "Sample animation preview" })).getAllByRole("button")).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Select region 2" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance" }), { target: { value: "entrance.slide" } });
    fireEvent.click(screen.getByRole("button", { name: "Select region 4" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Exit" }), { target: { value: "exit.fade" } });
    fireEvent.click(screen.getByRole("button", { name: "Select region 2" }));
    expect((screen.getByRole("combobox", { name: "Entrance" }) as HTMLSelectElement).value).toBe("entrance.slide");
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

  it("keeps saved effects with the phase through copy, reset, removal and local history", () => {
    render(<AnimationCreator config={config} onClose={vi.fn()} />);
    const choose = (name: string, value: string) =>
      fireEvent.change(screen.getByRole("combobox", { name }), { target: { value } });
    const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
    expect(screen.queryByLabelText("Add effect")).toBeNull();
    choose("Picture layout", "vertical");
    choose("Entrance", "entrance.fade");
    choose("Add effect", "entrance.tint");
    choose("Tint · entrance duration", "50");
    expect(screen.getByText("Unsaved changes")).toBeDefined();
    click("Copy to all");
    click("Select region 2");
    expect(screen.getByLabelText("Tint · entrance duration")).toHaveProperty("value", "50");
    click("Reset region");
    expect(screen.queryByLabelText("Add effect")).toBeNull();
    click("Undo design edit");
    choose("Entrance", "none");
    choose("Entrance", "entrance.zoom");
    expect(screen.queryByLabelText("Tint · entrance duration")).toBeNull();
    click("Undo design edit");
    click("Undo design edit");
    expect(screen.getByLabelText("Tint · entrance duration")).toHaveProperty("value", "50");
    click("Remove Tint · entrance");
    click("Select region 1");
    expect(screen.getByLabelText("Tint · entrance duration")).toHaveProperty("value", "50");
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
  });

  it("keeps region history local and restores a cleared layout in one step", () => {
    render(<AnimationCreator config={config} onClose={vi.fn()} />);
    const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
    const layout = screen.getByLabelText("Picture layout");
    const entrance = screen.getByLabelText("Entrance") as HTMLSelectElement;
    fireEvent.change(layout, { target: { value: "vertical" } });
    fireEvent.change(entrance, { target: { value: "entrance.fade" } });
    click("Copy to all");
    click("Select region 2");
    expect(entrance.value).toBe("entrance.fade");
    click("Reset region");
    expect(entrance.value).toBe("none");
    click("Undo design edit");
    expect(entrance.value).toBe("entrance.fade");
    click("Redo design edit");
    expect(entrance.value).toBe("none");
    fireEvent.change(layout, { target: { value: "whole" } });
    click("Clear choices and change layout");
    click("Undo design edit");
    expect(layout).toHaveProperty("value", "vertical");
    click("Select region 1");
    expect(entrance.value).toBe("entrance.fade");
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
  });

  it("loops at preview speed, pauses when scrubbing and steps within sample bounds", () => {
    let pending: FrameRequestCallback | undefined;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { pending = cb; return 1; });
    vi.stubGlobal("cancelAnimationFrame", () => { pending = undefined; });
    render(<AnimationCreator config={config} onClose={vi.fn()} />);
    const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
    const position = screen.getByLabelText("Preview frame");
    fireEvent.change(screen.getByLabelText("Preview speed"), { target: { value: "2" } });
    click("Loop");
    click("Play preview");
    act(() => pending!(0));
    act(() => pending!(1750));
    expect(position).toHaveProperty("value", "15");
    fireEvent.change(position, { target: { value: "88" } });
    expect(pending).toBeUndefined();
    click("Next preview frame");
    expect(position).toHaveProperty("value", "89");
    expect(screen.getByRole("button", { name: "Next preview frame" })).toHaveProperty("disabled", true);
    click("Previous preview frame");
    expect(position).toHaveProperty("value", "88");
    expect(screen.getByRole("button", { name: "Undo design edit" })).toHaveProperty("disabled", true);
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
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance" }), { target: { value: "entrance.slide" } });
    const pieces = view.container.querySelectorAll<HTMLElement>(".animation-sample-piece");
    expect(pieces[1]!.style.transform).toContain("translate(-200%");
    fireEvent.click(screen.getByRole("button", { name: "Play preview" }));
    tick(0);
    tick(250);
    expect(pieces[1]!.style.transform).not.toContain("translate(-200%");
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
    expect(pieces[1]!.style.transform).toContain("translate(-200%");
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
    expect(screen.getByText(/checkerboard shows transparency in this still frame/)).toBeDefined();
    view.rerender(<AnimationCreator {...props} showTransparencyPrototype />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Preview transparent regions (experiment)" }));
    loadImage();
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 640, 360);
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close Motion Lab" }));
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
    fireEvent.change(screen.getByLabelText("Add effect"), { target: { value: "entrance.tint" } });
    fireEvent.change(screen.getByLabelText("Add effect"), { target: { value: "entrance.shake" } });
    fireEvent.change(screen.getByLabelText("Tint · entrance duration"), { target: { value: "75" } });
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
    expect(screen.getByLabelText("Tint · entrance duration")).toHaveProperty("value", "75");
    expect(screen.getByLabelText("Shake · entrance duration")).toHaveProperty("value", "100");
    expect(screen.getByText("No unsaved changes")).toBeDefined();
    fireEvent.change(screen.getByLabelText("Tint · entrance duration"), { target: { value: "50" } });
    expect(screen.getByText("Unsaved changes")).toBeDefined();
    fireEvent.change(screen.getByRole("textbox", { name: "Design name" }), { target: { value: "Renamed" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(stored.designs[0]!.name).toBe("Renamed"));
    expect(stored.designs[0]!.regions[1]?.effects?.entrance.tint).toBe(50);
    fireEvent.click(screen.getByRole("button", { name: "Delete design" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm design deletion" }));
    await waitFor(() => expect(stored.designs).toHaveLength(0));
    expect(screen.getByRole("textbox", { name: "Design name" })).toHaveProperty("value", "Renamed");
    expect(screen.getByRole("combobox", { name: "Entrance" })).toHaveProperty("value", "entrance.fade");
  });

  it("keeps a rejected effect draft editable without a misleading reload loop", async () => {
    vi.mocked(api.writeAnimationLibrary).mockResolvedValueOnce({
      ok: false, code: "INVALID_ANIMATION_LIBRARY", message: "The design library is invalid. No designs were changed.",
    });
    render(<AnimationCreator config={config} onClose={vi.fn()} />);
    const save = screen.getByRole("button", { name: "Save as new" });
    await waitFor(() => expect(save).toHaveProperty("disabled", false));
    fireEvent.change(screen.getByLabelText("Design name"), { target: { value: "Draft" } });
    fireEvent.change(screen.getByLabelText("Entrance"), { target: { value: "entrance.zoom" } });
    fireEvent.change(screen.getByLabelText("Add effect"), { target: { value: "entrance.tint" } });
    fireEvent.click(save);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("restart");
    expect(alert.textContent).not.toMatch(/not confirmed|reload the library/i);
    expect(screen.getByLabelText("Tint · entrance duration")).toHaveProperty("value", "100");
    expect(screen.getByLabelText("Design name")).toHaveProperty("value", "Draft");
    expect(save).toHaveProperty("disabled", false);
    expect(api.writeAnimationLibrary).toHaveBeenCalledTimes(1);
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
    await waitFor(() => expect(screen.getByRole("button", { name: "Close Motion Lab" })).toHaveProperty("disabled", false));
    fireEvent.click(screen.getByRole("button", { name: "Close Motion Lab" }));
    expect(close).not.toHaveBeenCalled();
    const confirmation = screen.getByRole("dialog", { name: "Discard unsaved changes" });
    expect(document.activeElement).toBe(within(confirmation).getByRole("button", { name: "Keep editing" }));
    fireEvent(confirmation, new Event("cancel", { bubbles: true, cancelable: true }));
    expect(screen.queryByRole("dialog", { name: "Discard unsaved changes" })).toBeNull();
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close Motion Lab" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard changes and close" }));
    expect(close).toHaveBeenCalledOnce();
  });

  it.each(["entrance.fade", "entrance.slide-left"] as const)("shows a loaded %s at rest and plays the full entrance unless scrubbed", async id => {
    const saved = { id: "00000000-0000-4000-8000-000000000001", name: "Arrival", layout: "whole" as const,
      regions: [{ entrance: { id, version: 1 as const, durationFrames: 15 } }] };
    vi.mocked(api.getAnimationLibrary).mockResolvedValue({ ok: true, data: {
      version: 1, revision: 1, lastOperationId: null, designs: [saved],
    } });
    const view = render(<AnimationCreator config={config} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Arrival" }));
    const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
    const frame = screen.getByLabelText("Preview frame");
    click("Load design");
    const piece = view.container.querySelector<HTMLElement>(".animation-sample-piece")!;
    expect(piece.style.opacity).toBe("1");
    expect(piece.style.transform).toBe("translate(0%, 0%) scale(1)");
    expect(frame).toHaveProperty("value", "15");
    click("Play preview");
    expect(frame).toHaveProperty("value", "0");
    click("Pause preview");
    click("Load design");
    fireEvent.change(frame, { target: { value: "27" } });
    click("Play preview");
    expect(frame).toHaveProperty("value", "27");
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
