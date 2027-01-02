import { ControlHints } from "./ControlHints.js";
import { toStoredProject } from "@ve/schema";
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Project, ProjectResponse } from "@ve/schema";
import { applyCommands, createEmptyProject } from "@ve/timeline-core";
import type { HealthResult } from "../engine.js";
import type { DesktopBridge } from "../desktop.js";
import * as api from "../projectApi.js";
import { Modal } from "./Modal.js";
import { NewProjectDialog } from "./NewProjectDialog.js";
import { Landing } from "./Landing.js";
import { Editor } from "./Editor.js";
import { ExportDialog as ExportDialogComponent } from "./ExportDialog.js";
import { App } from "../App.js";
import { DEFAULT_ZOOM, framesToPx, pxToFrame } from "../timelineMath.js";
import { ASSET_DRAG_TYPE } from "../assets.js";
import { newTextClip, newTextTrack } from "../textOps.js";
import { replaceRichText, selectRichText } from "./richTextTestUtils.js";

const proxyHook = vi.hoisted(() => ({ onDone: undefined as (() => void) | undefined,
  refresh: vi.fn<() => Promise<boolean>>() }));

vi.mock("../projectApi.js", async (importOriginal) => ({
  diagnosticMessage: (await importOriginal<typeof import("../projectApi.js")>()).diagnosticMessage,
  createProject: vi.fn(), getDefaultFolder: vi.fn(), listRecent: vi.fn(), openProject: vi.fn(),
  getMediaStatus: vi.fn(), getProxyStates: vi.fn(), getProject: vi.fn(), getProjectOperation: vi.fn(), getCommandOperation: vi.fn(), sendCommands: vi.fn(),
  startExport: vi.fn(), getExport: vi.fn(), cancelExport: vi.fn(),
  exportTicket: vi.fn(), openExportReview: vi.fn(), closeExportReview: vi.fn(), reviewExport: vi.fn(), startReviewedExport: vi.fn(),
  closeProject: vi.fn(), importFiles: vi.fn(),
  updatePreviewJob: vi.fn(),
  getUnknownEditErrors: vi.fn(), recordUnknownEditError: vi.fn(),
  getAnimationLibrary: vi.fn(), writeAnimationLibrary: vi.fn(),
}));
vi.mock("../useHealth.js", () => ({ useHealth: () => health }));
vi.mock("../useProxyStatus.js", () => ({
  useProxyStatus: (_config: unknown, onDone: () => void) => {
    proxyHook.onDone = onDone;
    return {
      states: new Map(), error: null, refreshing: false, refresh: proxyHook.refresh,
    };
  },
}));
vi.mock("./Preview.js", async (importOriginal) => {
  const { PreviewExperiments } = await importOriginal<typeof import("./Preview.js")>();
  const { PreviewText } = await import("./PreviewText.js");
  return { PreviewExperiments, Preview: ({ project, clock, textControls, experiments, regionalPreview }: ComponentProps<typeof import("./Preview.js").Preview>) =>
    <div data-end-frame={experiments.endFrame} data-conservative-end-frame={experiments.conservativeEndFrame}
      data-motion={project.tracks[0]?.clips[0]?.regionalAnimation?.name ?? ""}
      data-segments={experiments.segments} data-timings={experiments.timings} data-regional-design={regionalPreview?.design.name ?? ""}>
      Preview fixture<PreviewText project={project} clock={clock} controls={textControls} />
    </div> };
});

const config = { url: "http://engine", token: "test" };
const health: HealthResult = { state: "ok", health: { ok: true, version: "test", components: [] } };
const response = {
  folder: "C:\\Samples\\Demo", recoveredFromBackup: false,
  project: createEmptyProject({ id: "p", name: "Demo", fps: { num: 30, den: 1 }, width: 640, height: 360 }),
} satisfies ProjectResponse;
function ExportDialog(props: { config: typeof config; onClose: () => void }) {
  return <ExportDialogComponent {...props} projectSettings={response.project.settings} />;
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}
function bridge(value: DesktopBridge | undefined) {
  Object.defineProperty(window, "veDesktop", { configurable: true, value });
}

function addAssetAction(assetName = "Video") {
  fireEvent.contextMenu(screen.getByRole("listitem", { name: assetName }));
  return screen.getByRole("menuitem", { name: `Add ${assetName} to timeline` });
}

function clipboardProject(): typeof response.project {
  const project = structuredClone(response.project);
  project.assets = [{ id: "copy-media", name: "Still", kind: "image", mediaMode: "reference",
    sourcePath: "C:\\still.png", contentHash: "fixture", durationFrames: 60, fps: null,
    width: 640, height: 360, hasAudio: false, proxyPath: null }];
  project.tracks = [{ id: "copy-track", kind: "video", order: 0, muted: false, locked: false, clips: [{
    id: "copy-source", assetId: "copy-media", timelineStart: 0, sourceIn: 0, sourceOut: 60, speed: 1, audioLinked: true,
  }] }];
  return project;
}

beforeEach(() => {
  vi.resetAllMocks();
  proxyHook.refresh.mockResolvedValue(true);
  bridge(undefined);
  localStorage.clear();
  vi.mocked(api.getDefaultFolder).mockResolvedValue({ ok: true, data: { folder: "C:\\Samples" } });
  vi.mocked(api.listRecent).mockResolvedValue({ ok: true, data: { projects: [
    { folder: "C:\\Recent", name: "Recent", openedAt: "", exists: true },
  ] } });
  vi.mocked(api.getMediaStatus).mockResolvedValue({ ok: true, data: { projectId: response.project.id, offline: [] } });
  vi.mocked(api.getExport).mockResolvedValue({ ok: true, data: { state: "running", percent: 10 } });
  vi.mocked(api.exportTicket).mockResolvedValue({ ok: true, data: { generation: 1, sequence: 1 } });
  vi.mocked(api.openExportReview).mockResolvedValue({ ok: true, data: { dialogId: "dialog" } });
  vi.mocked(api.reviewExport).mockImplementation(async (_, dialogId, revision) => ({
    ok: true, data: { dialogId, revision, token: "review", blocked: false, totalFrames: 60,
      captionCount: 0, outputFps: response.project.settings.fps, missed: [] },
  }));
  vi.mocked(api.getUnknownEditErrors).mockResolvedValue({ ok: true, data: { records: [], capacityReached: false } });
  vi.mocked(api.recordUnknownEditError).mockResolvedValue({ ok: true, data: { records: [], capacityReached: false } });
  vi.mocked(api.getAnimationLibrary).mockResolvedValue({ ok: true, data: { version: 1, revision: 0, lastOperationId: null, designs: [] } });
  // jsdom has no native modal/top-layer implementation; browser smoke verifies inertness.
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value: vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    }) },
    close: { configurable: true, value: vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute("open");
    }) },
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  bridge(undefined);
});

describe("shared modal input policy", () => {
  it("moves secondary editor commands into one keyboard menu without duplicating actions", () => {
    let fit: (() => void) | undefined;
    vi.stubGlobal("ResizeObserver", class {
      constructor(private callback: ResizeObserverCallback) {}
      observe(target: Element) {
        if (target.classList.contains("shell-secondary")) fit = () => this.callback([], this as ResizeObserver);
      }
      disconnect() {}
      unobserve() {}
    });
    try {
      const view = render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
      const slot = view.container.querySelector(".shell-secondary")!;
      let width = 90;
      Object.defineProperty(slot, "clientWidth", { get: () => width });
      Object.defineProperty(slot.querySelector(".shell-labels"), "offsetWidth", { value: 530 });
      act(() => fit!());
      const menu = screen.getByRole("button", { name: "Application menu" });
      expect(screen.queryByRole("button", { name: "Settings" })).toBeNull();
      for (const name of ["← Projects", "Undo", "Redo", "Export"]) {
        expect(within(screen.getByRole("banner")).getByRole("button", { name })).toBeDefined();
      }
      fireEvent.keyDown(menu, { key: "ArrowUp" });
      expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Help" }));
      fireEvent.keyDown(document.activeElement!, { key: "ArrowUp" });
      expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Settings" }));
      fireEvent.keyDown(document.activeElement!, { key: "Escape" });
      expect(document.activeElement).toBe(menu);
      fireEvent.keyDown(menu, { key: "Enter" });
      fireEvent.click(screen.getByRole("menuitem", { name: "Settings" }));
      expect(screen.getByRole("dialog")).toBeDefined();
      expect(screen.queryByRole("menu")).toBeNull();
      fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true }));
      width = 600;
      act(() => fit!());
      expect(screen.getByRole("button", { name: "Settings" })).toBeDefined();
      expect(screen.queryByRole("button", { name: "Application menu" })).toBeNull();
      expect(api.sendCommands).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });

  it("keeps editors mounted across layouts and restores independent drawer backgrounds after Peek", () => {
    let resize: (width: number, height: number) => void = () => { throw Error("workspace not observed"); };
    vi.stubGlobal("ResizeObserver", class {
      constructor(private callback: ResizeObserverCallback) {}
      observe(target: Element) {
        if (target.classList.contains("workspace")) resize = (width, height) =>
          this.callback([{ target, contentRect: { width, height } } as ResizeObserverEntry], this as ResizeObserver);
      }
      disconnect() {}
      unobserve() {}
    });
    try {
      const view = render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
      const toggle = (side: string) => fireEvent.click(document.getElementById("toggle-" + side)!);
      const properties = screen.getByLabelText("Properties");
      const assets = screen.getByLabelText("Assets");
      const preview = screen.getByLabelText("Preview");
      toggle("Assets");
      act(() => resize(960, 580));
      expect(view.container.querySelector(".workspace-compact")).toBeTruthy();
      expect(view.container.querySelector(".workspace-compact > .compact-switches #toggle-Assets")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Collapse side panel" })).toBeDefined();
      expect(assets.closest("[hidden]")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Text & Subtitles" }));
      expect(assets.closest("[hidden]")).toBeTruthy();
      expect(screen.getByLabelText("Text entries").closest(".text-browser")).toBeTruthy();
      toggle("Assets");
      expect(screen.queryByLabelText("Text entries")).toBeNull();
      expect(assets.closest("[hidden]")).toBeNull();
      toggle("Properties");
      expect(assets.closest("[hidden]")).toBeTruthy();
      act(() => resize(680, 870));
      expect(properties.closest("[hidden]")).toBeTruthy();
      toggle("Properties");
      const slider = screen.getByLabelText<HTMLInputElement>("Properties background opacity");
      expect(slider.value).toBe("85");
      fireEvent.change(slider, { target: { value: "60" } });
      const eye = screen.getByLabelText("Hold to peek behind Properties");
      const panel = document.getElementById("workspace-Properties")!;
      fireEvent.keyDown(eye, { key: " " });
      expect(panel.style.opacity).toBe("0");
      fireEvent.blur(window);
      expect(panel.style.opacity).toBe("1");
      fireEvent.keyDown(eye, { key: "Enter" });
      fireEvent.keyUp(eye, { key: "Enter" });
      expect(panel.style.opacity).toBe("1");
      toggle("Assets");
      expect(screen.getByLabelText<HTMLInputElement>("Assets background opacity").value).toBe("95");
      expect(JSON.parse(localStorage.getItem("ve.drawer-opacity.v1")!)).toEqual({ Assets: 95, Properties: 60 });
      fireEvent.keyDown(document.body, { key: "Escape" });
      expect(assets.closest("[hidden]")).toBeTruthy();
      act(() => resize(1440, 800));
      expect(assets.closest("[hidden]")).toBeTruthy();
      expect(screen.getByLabelText("Properties")).toBe(properties);
      expect(screen.getByLabelText("Preview")).toBe(preview);
      fireEvent.click(screen.getByText("Reset layout"));
      expect(screen.getByLabelText("Assets")).toBe(assets);
      expect(JSON.parse(localStorage.getItem("ve.drawer-opacity.v1")!).Properties).toBe(85);
      expect(api.sendCommands).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });

  it("opens and closes the Motion Lab without sending a project edit", () => {
    render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Motion Lab" }));
    expect(screen.getByRole("dialog", { name: "Motion Lab" })).toBeDefined();
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance" }), { target: { value: "entrance.fade" } });
    fireEvent.click(screen.getByRole("button", { name: "Close Motion Lab" }));
    fireEvent.click(screen.getByRole("button", { name: "Discard changes and close" }));
    expect(screen.queryByRole("dialog", { name: "Motion Lab" })).toBeNull();
    expect(api.sendCommands).not.toHaveBeenCalled();
  });

  it.each([false, true])("reports unapplied properties without hiding backup state (recovered %s)", (recoveredFromBackup) => {
    const view = render(<Editor config={config} project={clipboardProject()} folder={response.folder} health={health}
      recoveredFromBackup={recoveredFromBackup} onClose={vi.fn()} />);
    fireEvent.contextMenu(view.container.querySelector('[data-clip-id="copy-source"]')!);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    const status = view.container.querySelector(".topbar [role=status]")!;
    fireEvent.click(screen.getByText("Appearance", { selector: "summary" }));
    const opacity = screen.getByRole("spinbutton", { name: "Opacity (%)" });
    fireEvent.change(opacity, { target: { value: "150" } });
    fireEvent.blur(opacity);
    expect(status.textContent).toBe(recoveredFromBackup ? "Backup loaded" : "Change not applied");
    expect(view.container.querySelector(".property-warning")?.textContent).toContain("Appearance");
    fireEvent.change(opacity, { target: { value: "100" } });
    expect(status.textContent).toBe(recoveredFromBackup ? "Backup loaded" : "Editing properties");
    fireEvent.blur(opacity);
    expect(status.textContent).toBe(recoveredFromBackup ? "Backup loaded" : "Autosaved");
    expect(view.container.querySelector(".property-warning")).toBeNull();
    expect(api.sendCommands).not.toHaveBeenCalled();
  });

  it("uses the sample by default and isolates the developer still preview", () => {
    const view = render(<Editor config={config} project={clipboardProject()} folder={response.folder} health={health} onClose={vi.fn()} />);
    const content = view.container.querySelector<HTMLElement>(".tl-content")!;
    Object.defineProperty(content, "setPointerCapture", { configurable: true, value: vi.fn() });
    fireEvent(content, new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 220 }));
    fireEvent(content, new MouseEvent("pointerup", { bubbles: true, button: 0, clientX: 220 }));
    fireEvent.pointerDown(content.querySelector('[data-clip-id="copy-source"]')!, { button: 0, clientX: 220, pointerId: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Motion Lab" }));
    const dialog = screen.getByRole("dialog", { name: "Motion Lab" });
    expect(within(dialog).queryByLabelText("Preview picture")).toBeNull();
    expect(within(dialog).getByRole("group", { name: "Sample animation preview" })).toBeDefined();
    expect(dialog.querySelector("img")).toBeNull();
    expect(within(dialog).queryByRole("checkbox", { name: "Preview transparent regions (experiment)" })).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close Motion Lab" }));
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Developer" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show developer tools", checked: false }));
    fireEvent.click(screen.getByRole("button", { name: "Close settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Developer tools" }));
    fireEvent.click(screen.getByRole("button", { name: "Open Pop sample" }));
    const pop = within(screen.getByRole("dialog", { name: "Pop sample" }));
    expect(pop.getByText(/70% of resting size/)).toBeDefined();
    fireEvent.change(pop.getByLabelText("Overshoot"), { target: { value: "12" } });
    expect(pop.getByText(/112% of resting size/)).toBeDefined();
    fireEvent.click(pop.getByRole("button", { name: "Exit" }));
    expect(pop.getByText(/100% of resting size/)).toBeDefined();
    fireEvent.click(pop.getByRole("button", { name: "Close" }));
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Open Bounce sample" }));
    const bounce = within(screen.getByRole("dialog", { name: "Bounce sample" }));
    expect(bounce.getByText(/20% above rest/)).toBeDefined();
    expect(bounce.queryByRole("button", { name: "Exit" })).toBeNull();
    fireEvent.change(bounce.getByLabelText("Bounce frame"), { target: { value: "12" } });
    expect(bounce.getByText(/6% above rest/)).toBeDefined();
    expect(bounce.getByLabelText("Bounciness")).toHaveProperty("value", "50");
    fireEvent.change(bounce.getByLabelText("Bounciness"), { target: { value: "100" } });
    expect(bounce.getByText(/5 rebounds/)).toBeDefined();
    expect(bounce.getByText(/16% above rest/)).toBeDefined();
    fireEvent.change(bounce.getByLabelText("Bounciness"), { target: { value: "0" } });
    expect(bounce.getByText(/0 rebounds/)).toBeDefined();
    expect(bounce.getByText(/· 0% above rest/)).toBeDefined();
    fireEvent.change(bounce.getByLabelText("Drop height"), { target: { value: "40" } });
    expect(bounce.getByText(/40% above rest/)).toBeDefined();
    fireEvent.click(bounce.getByRole("button", { name: "Close" }));
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Open Shake and Tint sample" }));
    const sample = screen.getByRole("dialog", { name: "Motion Lab" });
    expect(within(sample).getByText(/Synthetic sample only/)).toBeDefined();
    expect(sample.querySelector("img")).toBeNull();
    fireEvent.click(within(sample).getByRole("button", { name: "Close Motion Lab" }));
    expect(screen.queryByText(/Synthetic sample only/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Motion Lab" }));
    expect(screen.queryByText(/Synthetic sample only/)).toBeNull();
    expect(within(screen.getByRole("dialog", { name: "Motion Lab" }))
      .getByRole("checkbox", { name: "Preview transparent regions (experiment)" })).toBeDefined();
    expect(api.sendCommands).not.toHaveBeenCalled();
  });

  it("previews a custom animation from Properties and clears it without editing the project", async () => {
    const project = clipboardProject();
    const before = structuredClone(project);
    vi.mocked(api.getAnimationLibrary).mockResolvedValue({ ok: true, data: { version: 1, revision: 1, lastOperationId: null,
      designs: [{ id: "00000000-0000-4000-8000-000000000001", name: "Two parts", layout: "vertical",
        regions: [{ entrance: { id: "entrance.fade", version: 1, durationFrames: 15 } }, {}] }] } });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const content = view.container.querySelector<HTMLElement>(".tl-content")!;
    Object.defineProperty(content, "setPointerCapture", { configurable: true, value: vi.fn() });
    fireEvent.pointerDown(content.querySelector('[data-clip-id="copy-source"]')!, { button: 0, pointerId: 1 });
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    fireEvent.change(screen.getByLabelText("Animation type"), { target: { value: "custom" } });
    const option = await screen.findByRole("option", { name: "Two parts" });
    fireEvent.change(screen.getByLabelText("Custom design"), { target: { value: option.getAttribute("value") } });
    fireEvent.click(screen.getByRole("button", { name: "Preview entrance" }));
    expect(view.container.querySelector('[data-motion="Two parts"]')).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "End preview" }));
    expect(view.container.querySelector('[data-motion="Two parts"]')).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Preview entrance" }));
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    expect(view.container.querySelector('[data-motion="Two parts"]')).toBeNull();
    expect(project).toEqual(before);
    expect(api.sendCommands).not.toHaveBeenCalled();
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
  });

  it("tries Bounce on the selected clip without editing the project", () => {
    const project = clipboardProject();
    const before = structuredClone(project);
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const content = view.container.querySelector<HTMLElement>(".tl-content")!;
    Object.defineProperty(content, "setPointerCapture", { configurable: true, value: vi.fn() });
    fireEvent.pointerDown(content.querySelector('[data-clip-id="copy-source"]')!, { button: 0, pointerId: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Developer" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show developer tools", checked: false }));
    fireEvent.click(screen.getByRole("button", { name: "Close settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Developer tools" }));
    fireEvent.click(screen.getByRole("button", { name: "Open Bounce sample" }));
    fireEvent.click(screen.getByRole("button", { name: "Try on selected clip" }));
    expect(view.container.querySelector('[data-regional-design="Bounce"]')).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clear regional preview" }));
    expect(view.container.querySelector('[data-regional-design=""]')).not.toBeNull();
    expect(project).toEqual(before);
    expect(api.sendCommands).not.toHaveBeenCalled();
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
  });

  it("previews a saved regional design temporarily without editing the project", async () => {
    const project = clipboardProject();
    const before = structuredClone(project);
    vi.mocked(api.getAnimationLibrary).mockResolvedValue({ ok: true, data: { version: 1, revision: 1, lastOperationId: null,
      designs: [{ id: "00000000-0000-4000-8000-000000000001", name: "Two parts", layout: "vertical",
        regions: [{ entrance: { id: "entrance.fade", version: 1, durationFrames: 15 } }, {}] }] } });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const content = view.container.querySelector<HTMLElement>(".tl-content")!;
    Object.defineProperty(content, "setPointerCapture", { configurable: true, value: vi.fn() });
    fireEvent.pointerDown(content.querySelector('[data-clip-id="copy-source"]')!, { button: 0, pointerId: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Developer" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show developer tools", checked: false }));
    fireEvent.click(screen.getByRole("button", { name: "Close settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Developer tools" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Experimental final-frame preparation" }));
    const controls = screen.getByRole("region", { name: "Regional animation experiment" });
    fireEvent.click(within(controls).getByRole("button", { name: "Load saved designs" }));
    await waitFor(() => expect(within(controls).getByRole("option", { name: "Two parts" })).toBeDefined());
    fireEvent.change(within(controls).getByRole("combobox", { name: "Design for regional preview" }), { target: {
      value: "00000000-0000-4000-8000-000000000001",
    } });
    fireEvent.click(within(controls).getByRole("button", { name: "Preview on selected clip" }));
    expect(screen.getByText(/Temporary regional preview: Two parts/).textContent).toContain("project and export are unchanged");
    const playbackExperiment = screen.getByRole("checkbox", { name: "Experimental final-frame preparation" });
    expect(playbackExperiment).toHaveProperty("disabled", true);
    expect(playbackExperiment).toHaveProperty("checked", false);
    expect(view.container.querySelector('[data-regional-design="Two parts"]')).not.toBeNull();
    expect(project).toEqual(before);
    expect(api.sendCommands).not.toHaveBeenCalled();
    expect(api.writeAnimationLibrary).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close developer tools" }));
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Developer" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show developer tools", checked: true }));
    fireEvent.click(screen.getByRole("button", { name: "Close settings" }));
    expect(view.container.querySelector('[data-regional-design="Two parts"]')).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Clear regional preview" }));
    expect(view.container.querySelector('[data-regional-design=""]')).not.toBeNull();
    view.unmount();
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    expect(screen.queryByText(/Temporary regional preview:/)).toBeNull();
  });

  it("opens settings from both screens and applies the saved import default without preventing an override", async () => {
    const landing = render(<Landing config={config} health={health} onOpened={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.change(screen.getByRole("combobox", { name: "When importing media" }), { target: { value: "copy" } });
    expect(localStorage.getItem("ve.import-default.v1")).toBe("copy");
    fireEvent.click(screen.getByRole("button", { name: "Close settings" }));
    landing.unmount();

    vi.mocked(api.importFiles).mockResolvedValue({ ok: true, data: { project: response.project, imported: [], failed: [] } });
    render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const copy = screen.getByRole("checkbox", { name: "Copy files into the project" }) as HTMLInputElement;
    expect(copy.checked).toBe(true);
    fireEvent.click(copy);
    fireEvent.change(screen.getByRole("textbox", { name: "File path" }), { target: { value: "C:\\sample.mp4" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Import" })));
    expect(api.importFiles).toHaveBeenCalledWith(config, expect.objectContaining({ mode: "reference" }));
    expect(localStorage.getItem("ve.import-default.v1")).toBe("copy");
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.change(screen.getByRole("combobox", { name: "When importing media" }), { target: { value: "reference" } });
    fireEvent.change(screen.getByRole("combobox", { name: "When importing media" }), { target: { value: "copy" } });
    expect(copy.checked).toBe(true);
  });

  it("keeps the developer switch synchronized with Help and the editor", () => {
    render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Developer" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show developer tools", checked: false }));
    fireEvent.click(screen.getByRole("button", { name: "Close settings" }));
    expect(screen.getByRole("button", { name: "Developer tools" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Help" }));
    fireEvent.click(screen.getByRole("tab", { name: "Errors & troubleshooting" }));
    expect(screen.getByRole("switch", { name: "Show developer tools", checked: true })).toBeDefined();
  });

  it("applies the follow default only when a project is opened and keeps session changes temporary", () => {
    const props = { config, project: response.project, folder: response.folder, health, onClose: vi.fn() };
    const view = render(<Editor {...props} />);
    expect(screen.getByRole("button", { name: "Follow playhead" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Timeline" }));
    fireEvent.click(screen.getByRole("switch", { name: "Follow playhead by default", checked: true }));
    expect(localStorage.getItem("ve.follow-playhead-default.v1")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Close settings" }));
    expect(screen.getByRole("button", { name: "Follow playhead" }).getAttribute("aria-pressed")).toBe("true");
    view.unmount();
    render(<Editor {...props} />);
    const follow = screen.getByRole("button", { name: "Follow playhead" });
    expect(follow.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(follow);
    expect(follow.getAttribute("aria-pressed")).toBe("true");
    expect(localStorage.getItem("ve.follow-playhead-default.v1")).toBe("false");
  });

  it("keeps subtitle selection, add, rename and lock on the chosen row", async () => {
    const project = toStoredProject(clipboardProject());
    project.dialogueTracks = ["A", "B"].map((id, order) => ({
      id, name: "Speaker " + id, order, locked: false, burn: true, srt: true,
      cues: [{ id: "line-" + id, text: "Words " + id, start: 10, end: 70 }],
    }));
    let saved = project;
    vi.mocked(api.sendCommands).mockImplementation(async (_, commands) => {
      const command = commands[0]!;
      if (command.type === "ChangeDialogueTrack") {
        const change = command.change;
        saved = { ...saved, dialogueTracks: saved.dialogueTracks.map(row => row.id !== command.trackId ? row
          : change.action === "lock" ? { ...row, locked: change.locked }
          : change.action === "rename" ? { ...row, name: change.name } : row) };
        return { ok: true, data: { project: saved, inverse: [] } };
      }
      const result = applyCommands(saved, commands);
      if (!result.ok) throw new Error(result.error.message);
      saved = toStoredProject(result.project);
      return { ok: true, data: { project: saved, inverse: result.inverse } };
    });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const row = (name: string) => within(screen.getByLabelText("Manage subtitle track " + name).closest<HTMLElement>(".subtitle-row")!);
    fireEvent.click(row("Speaker B").getByText("Words B"));
    const editor = screen.getByRole("form", { name: "Subtitle editor" });
    expect(within(editor).getByLabelText("Subtitle text")).toHaveProperty("value", "Words B");
    expect(within(editor).getByText("Timing").parentElement).toHaveProperty("open", false);
    fireEvent.click(screen.getByText("Text & Subtitles"));
    expect(screen.getByLabelText("Subtitle destination")).toHaveProperty("value", "B");
    fireEvent.click(screen.getByText("Close list"));
    fireEvent.click(row("Speaker A").getByText("+ Subtitle"));
    fireEvent.change(screen.getByLabelText("Subtitle text"), { target: { value: "New words" } });
    fireEvent.click(screen.getByText("Add subtitle"));
    await waitFor(() => expect(row("Speaker A").getByText("New words")).toBeTruthy());
    const input = screen.getByLabelText("Name for Speaker B subtitle track");
    fireEvent.change(input, { target: { value: "Narrator" } });
    fireEvent.click(row("Speaker B").getByText("Rename"));
    await screen.findByLabelText("Manage subtitle track Narrator");
    fireEvent.click(row("Narrator").getByLabelText("Lock"));
    await waitFor(() => expect(row("Narrator").getByText("+ Subtitle")).toHaveProperty("disabled", true));
    expect(row("Speaker A").getByText("+ Subtitle")).toHaveProperty("disabled", false);
    expect(saved.dialogueTracks.map(r => [r.name, r.locked, r.cues.length])).toEqual([["Speaker A", false, 2], ["Narrator", true, 1]]);
  });

  it("requires explicit confirmation for populated text and subtitle tracks", async () => {
    const project = toStoredProject(clipboardProject());
    project.textTracks = [{ ...newTextTrack(project), name: "Credits", clips: [newTextClip(project, 0)] }];
    project.dialogueTracks = [{ id: "d", name: "Speech", locked: false, order: 0, burn: true, srt: true,
      cues: [{ id: "first", text: "First", start: 0, end: 90 }] }];
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(screen.getByLabelText("Manage Credits text track"));
    fireEvent.click(screen.getByText("Delete text track…"));
    const confirm = screen.getByRole("dialog", { name: "Delete track" });
    expect(document.activeElement).toBe(within(confirm).getByText("Cancel"));
    fireEvent.click(within(confirm).getByText("Cancel"));
    fireEvent.click(screen.getByLabelText("Manage subtitle track Speech"));
    fireEvent.click(screen.getByText("Delete subtitle track…"));
    const subtitle = screen.getByRole("dialog", { name: "Delete track" });
    expect(document.activeElement).toBe(within(subtitle).getByText("Cancel"));
    expect(api.sendCommands).not.toHaveBeenCalled();
    vi.mocked(api.sendCommands).mockResolvedValueOnce({ ok: true, data: { project: { ...project, dialogueTracks: [] }, inverse: [] } });
    fireEvent.click(within(subtitle).getByText("Delete track"));
    await waitFor(() => expect(api.sendCommands).toHaveBeenCalledOnce());
    expect(vi.mocked(api.sendCommands).mock.calls[0]![1]).toEqual([{
      type: "DeleteTimedTextTrack", kind: "subtitle", trackId: "d", count: 1, projectId: project.id, updatedAt: project.updatedAt,
    }]);
  });

  it("moves an overlapping subtitle with its residuals and cancels interrupted trims", async () => {
    const project = toStoredProject(clipboardProject());
    project.dialogueTracks = [{ id: "d", name: "Speech", locked: false, order: 0, burn: true, srt: true,
      cues: [{ id: "first", text: "First", start: 0, end: 90 },
        { id: "second", text: "Second", start: 15, end: 75, startOffset: 1, endOffset: -1 }] }];
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const timeline = within(screen.getByLabelText("Timeline"));
    const move = timeline.getByRole("button", { name: "Second" });
    const trim = timeline.getByRole("button", { name: "Trim subtitle end: Second" });
    move.parentElement!.setPointerCapture = vi.fn();
    const down = { button: 0, pointerId: 2, clientX: 100 };
    const up = { ...down, clientX: 140 };
    fireEvent.pointerDown(trim, down);
    fireEvent.pointerMove(trim, up);
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.pointerUp(trim, up);
    fireEvent.pointerDown(move, down);
    fireEvent.lostPointerCapture(move);
    fireEvent.pointerUp(move, up);
    expect(api.sendCommands).not.toHaveBeenCalled();
    vi.mocked(api.sendCommands).mockImplementationOnce(async (_, commands) => {
      const result = applyCommands(project, commands);
      if (!result.ok) throw new Error(result.error.message);
      return { ok: true, data: { project: result.project, inverse: result.inverse } };
    });
    fireEvent.pointerDown(move, down);
    fireEvent.pointerMove(move, up);
    fireEvent.pointerUp(move, up);
    await waitFor(() => expect(api.sendCommands).toHaveBeenCalledOnce());
    const command = vi.mocked(api.sendCommands).mock.calls[0]![1][0]!;
    if (command.type !== "EditDialogueCue") throw new Error("Expected subtitle edit");
    expect(command.cue).toMatchObject({ id: "second", startOffset: 1, endOffset: -1 });
    expect(command.cue.start).toBeGreaterThan(15);
    expect(command.cue.end - command.cue.start).toBe(60);
    const current = applyCommands(project, [command]);
    if (!current.ok) throw new Error(current.error.message);
    vi.mocked(api.sendCommands).mockImplementationOnce(async (_, commands) => {
      const result = applyCommands(current.project, commands);
      if (!result.ok) throw new Error(result.error.message);
      return { ok: true, data: { project: result.project, inverse: result.inverse } };
    });
    const endHandle = await timeline.findByRole("button", { name: "Trim subtitle end: Second" });
    fireEvent.pointerDown(endHandle, down);
    fireEvent.pointerUp(endHandle, up);
    await waitFor(() => expect(api.sendCommands).toHaveBeenCalledTimes(2));
    const trimmed = vi.mocked(api.sendCommands).mock.calls[1]![1][0]!;
    if (trimmed.type !== "EditDialogueCue") throw new Error("Expected subtitle trim");
    expect(trimmed.cue.startOffset).toBe(1);
    expect(trimmed.cue.endOffset).toBeUndefined();
    expect(trimmed.cue.end).toBeGreaterThan(command.cue.end);
  });

  it("selects overlapping subtitles in the timeline and deletes only the selected cue", async () => {
    const project = toStoredProject(clipboardProject());
    project.dialogueTracks = [{ id: "d", name: "Speech", locked: false, order: 0, burn: true, srt: true,
      cues: [{ id: "first", text: "First", start: 0, end: 30 }, { id: "second", text: "Second", start: 15, end: 45 }] }];
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    vi.mocked(api.sendCommands).mockImplementationOnce(async (_, commands) => {
      const result = applyCommands(project, commands);
      if (!result.ok) throw new Error(result.error.message);
      return { ok: true, data: { project: result.project, inverse: result.inverse } };
    });
    const timeline = screen.getByLabelText("Timeline");
    const properties = screen.getByLabelText("Properties");
    expect(screen.getByLabelText("Import SRT once")).toBeDefined();
    expect(within(properties).queryByText("Import SRT")).toBeNull();
    expect(within(properties).queryByText("Text list")).toBeNull();
    const assets = within(screen.getByLabelText("Assets"));
    expect(assets.getByRole("button", { name: "Add SRT" })).toBeDefined();
    const pick = vi.spyOn(assets.getByLabelText("Import SRT once"), "click").mockImplementation(() => undefined);
    fireEvent.click(assets.getByRole("button", { name: "SRT options" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Import once/ }));
    expect(pick).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Add track" }));
    expect(screen.getAllByRole("menuitem").map(b => b.textContent)).toEqual(["Visual", "Audio", "Text"]);
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    fireEvent.click(within(timeline).getByRole("button", { name: "Second" }));
    expect(within(properties).getByLabelText("Subtitle text")).toHaveProperty("value", "Second");
    expect(view.container.querySelector(".timeline .caption-workspace")).toBeNull();
    fireEvent.click(within(timeline).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(vi.mocked(api.sendCommands).mock.calls[0]?.[1]).toEqual([
      { type: "RemoveDialogueCue", trackId: "d", cueId: "second" },
    ]));
    await waitFor(() => expect(within(timeline).queryByText("Second")).toBeNull());
    expect(within(timeline).getByText("First")).toBeTruthy();
  });

  it("toggles dialogue overlaps immediately across projects without changing selection or speaker labels", () => {
    const project = toStoredProject(clipboardProject());
    project.speakers = [{ id: "jo", name: "Jo" }];
    project.dialogueTracks = [{ id: "d", name: "Dialogue", locked: false, order: 0, burn: true, srt: true,
      cues: [{ id: "first", text: "First", speakerId: "jo", start: 0, end: 30 },
        { id: "second", text: "Second", start: 15, end: 45 }] }];
    const props = { config, project, folder: response.folder, health, onClose: vi.fn() };
    const toggle = (checked: boolean) => {
      fireEvent.click(screen.getByRole("button", { name: "Settings" }));
      fireEvent.click(screen.getByRole("button", { name: "Timeline" }));
      fireEvent.click(screen.getByRole("switch", { name: "Show subtitle overlaps", checked }));
      fireEvent.click(screen.getByRole("button", { name: "Close settings" }));
    };
    const view = render(<Editor {...props} />);
    fireEvent.click(screen.getByText("Text & Subtitles"));
    fireEvent.click(within(screen.getByLabelText("Text entries")).getByText("First"));
    expect(screen.getAllByLabelText("Overlapping dialogue")).toHaveLength(2);
    expect(screen.getByText(/for 500 ms/)).toBeTruthy();
    toggle(true);
    expect(screen.queryByLabelText("Overlapping dialogue")).toBeNull();
    expect(screen.queryByText(/for 500 ms/)).toBeNull();
    expect(screen.getAllByLabelText("Speaker unconfirmed")).toHaveLength(2);
    expect((screen.getByLabelText("Subtitle text") as HTMLTextAreaElement).value).toBe("First");
    view.unmount();
    render(<Editor {...props} project={{ ...project, id: "different" }} />);
    fireEvent.click(screen.getByText("Text & Subtitles"));
    expect(screen.queryByLabelText("Overlapping dialogue")).toBeNull();
    toggle(false);
    expect(screen.getAllByLabelText("Overlapping dialogue")).toHaveLength(2);
    expect(api.sendCommands).not.toHaveBeenCalled();
  });

  it("keeps dialogue overlaps visible when saving the preference fails", () => {
    render(<Landing config={config} health={health} onOpened={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Timeline" }));
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Full"); });
    fireEvent.click(screen.getByRole("switch", { name: "Show subtitle overlaps" }));
    expect(screen.getByRole("alert").textContent).toContain("Could not save the overlap preference");
    expect(screen.getByRole("switch", { name: "Show subtitle overlaps", checked: true })).toBeTruthy();
  });

  it("reports invalid or unsaved follow defaults", () => {
    localStorage.setItem("ve.follow-playhead-default.v1", "invalid");
    render(<Landing config={config} health={health} onOpened={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Timeline" }));
    expect(screen.getByRole("alert").textContent).toContain("default is invalid");
    fireEvent.click(screen.getByRole("button", { name: "Save selected default again" }));
    expect(localStorage.getItem("ve.follow-playhead-default.v1")).toBe("true");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Full", "QuotaExceededError"); });
    fireEvent.click(screen.getByRole("switch", { name: "Follow playhead by default", checked: true }));
    expect(screen.getByRole("alert").textContent).toContain("could not be saved");
    expect(screen.getByRole("switch", { name: "Follow playhead by default", checked: true })).toBeDefined();
    expect(localStorage.getItem("ve.follow-playhead-default.v1")).toBe("true");
  });

  it("keeps the mode of an in-flight import when the default changes", async () => {
    const pending = deferred<Awaited<ReturnType<typeof api.importFiles>>>();
    vi.mocked(api.importFiles).mockReturnValueOnce(pending.promise);
    render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.change(screen.getByRole("textbox", { name: "File path" }), { target: { value: "C:\\sample.mp4" } });
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(api.importFiles).toHaveBeenCalledWith(config, expect.objectContaining({ mode: "reference" }));
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.change(screen.getByRole("combobox", { name: "When importing media" }), { target: { value: "copy" } });
    await act(async () => pending.resolve({ ok: true, data: { project: response.project, imported: [], failed: [] } }));
    fireEvent.click(screen.getByRole("button", { name: "Close settings" }));
    expect((screen.getByRole("checkbox", { name: "Copy files into the project" }) as HTMLInputElement).checked).toBe(true);
    expect(api.importFiles).toHaveBeenCalledOnce();
  });

  it("warns in Assets when the saved import default is invalid", () => {
    localStorage.setItem("ve.import-default.v1", "invalid");
    render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
    expect(screen.getByRole("alert").textContent).toContain("import default is invalid");
    expect((screen.getByRole("checkbox", { name: "Copy files into the project" }) as HTMLInputElement).checked).toBe(false);
  });

  it("reports invalid or unsaved import defaults without claiming they were saved", () => {
    localStorage.setItem("ve.import-default.v1", "invalid");
    render(<Landing config={config} health={health} onOpened={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(screen.getByRole("alert").textContent).toContain("invalid");
    fireEvent.click(screen.getByRole("button", { name: "Save selected default again" }));
    expect(localStorage.getItem("ve.import-default.v1")).toBe("reference");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Full", "QuotaExceededError"); });
    fireEvent.change(screen.getByRole("combobox", { name: "When importing media" }), { target: { value: "copy" } });
    expect(screen.getByRole("alert").textContent).toContain("could not be saved");
    expect((screen.getByRole("combobox", { name: "When importing media" }) as HTMLSelectElement).value).toBe("reference");
    expect(localStorage.getItem("ve.import-default.v1")).toBe("reference");
  });

  it.each(["applied", "rejected", "reconciled"])("records a submitted animation and its actual result (%s)", async result => {
    const project = clipboardProject();
    vi.mocked(api.sendCommands).mockImplementationOnce(async (_config, commands) => {
      if (result === "rejected") return { ok: false, code: "INVALID_REQUEST", outcome: "not-applied", message: "private reason" };
      const applied = applyCommands(project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      const data = { project: applied.project, inverse: applied.inverse };
      if (result === "applied") return { ok: true, data };
      vi.mocked(api.getCommandOperation).mockImplementationOnce(async (_config, attemptId) => ({
        ok: true, data: { state: "done", attemptId, response: data },
      }));
      return { ok: false, code: "NETWORK", message: "private reason" };
    });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
    click("Help");
    fireEvent.click(screen.getByRole("tab", { name: "Errors & troubleshooting" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show developer tools" }));
    click("Close help");
    click("Developer tools");
    fireEvent.click(screen.getByRole("tab", { name: "Recorder" }));
    click("Start recording");
    const content = view.container.querySelector<HTMLElement>(".tl-content")!;
    Object.defineProperty(content, "setPointerCapture", { configurable: true, value: vi.fn() });
    fireEvent.pointerDown(content.querySelector('[data-clip-id="copy-source"]')!, { button: 0, pointerId: 1 });
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    fireEvent.change(screen.getByLabelText("Entrance animation"), { target: { value: "entrance.slide" } });
    await act(async () => { click("Apply animations"); });
    expect(api.sendCommands).toHaveBeenCalledOnce();
    click("Stop and review");
    const report = (screen.getByLabelText("Diagnostic summary") as HTMLTextAreaElement).value;
    expect(report).not.toMatch(/private reason|copy-source|copy-media|still[.]png/);
    const events = report.split("\n").slice(1).map(line => JSON.parse(line).event);
    expect(events).toMatchObject([
      { kind: "select", clip: 1 },
      { kind: "animation", clip: 1, operation: 1, settings: { entrance: { id: "entrance.slide" } } },
      ...(result === "reconciled" ? [{ kind: "outcome", operation: 1, result: "unconfirmed" }] : []),
      { kind: "outcome", operation: 1, result: result === "rejected" ? "rejected" : "applied" },
    ]);
  }, 15000);

  it("records explicit markers across dock closure and keeps the report after clipboard denial", async () => {
    const onClose = vi.fn();
    render(<Editor config={config} project={clipboardProject()} folder={response.folder} health={health} onClose={onClose} />);
    const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
    const toggle = () => {
      click("Help");
      fireEvent.click(screen.getByRole("tab", { name: "Errors & troubleshooting" }));
      fireEvent.click(screen.getByRole("switch", { name: "Show developer tools" }));
      click("Close help");
    };
    toggle();
    click("Developer tools");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Experiments" }), { key: "ArrowRight" });
    fireEvent.keyDown(screen.getByRole("tab", { name: "Console" }), { key: "ArrowRight" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Recorder" }));
    expect(screen.queryByRole("button", { name: "Stop recording" })).toBeNull();
    click("Start recording");
    click("Close developer tools");
    click("Add marker");
    click("Stop recording");
    click("Developer tools");
    const summary = () => (screen.getByLabelText("Diagnostic summary") as HTMLTextAreaElement).value;
    const original = summary();
    expect(JSON.parse(original.split("\n")[1]!).event.kind).toBe("marker");
    expect(original).not.toContain(response.folder);
    const writeText = vi.fn().mockRejectedValue(new Error("private detail"));
    const previous = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    try {
      click("Copy summary");
      await screen.findByText(/Could not copy/);
      expect(writeText).toHaveBeenCalledWith(original);
      expect(summary()).toBe(original);
      expect(screen.queryByText(/private detail/)).toBeNull();
    } finally {
      if (previous) Object.defineProperty(navigator, "clipboard", previous);
      else Reflect.deleteProperty(navigator, "clipboard");
    }
    click("Clear recording");
    click("Keep recording data");
    expect(summary()).toBe(original);
    click("Clear recording");
    click("Confirm clear");
    click("Start recording");
    toggle();
    toggle();
    expect(screen.queryByRole("button", { name: "Stop recording" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Recorder" }));
    expect(summary().split("\n")).toHaveLength(1);
    click(/Projects/);
    await screen.findByRole("dialog", { name: "Review recording" });
    click("Stay in project");
    expect(onClose).not.toHaveBeenCalled();
    click(/Projects/);
    fireEvent.click(await screen.findByRole("button", { name: "Discard and leave" }));
    expect(onClose).toHaveBeenCalledOnce();
  }, 15000);

  it("keeps development preview experiments outside Preview and preserves their session behavior", () => {
    const props = { config, project: clipboardProject(), folder: response.folder, health, onClose: vi.fn() };
    const view = render(<Editor {...props} />);
    expect(screen.queryByRole("button", { name: "Developer tools" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Help" }));
    fireEvent.click(screen.getByRole("tab", { name: "Errors & troubleshooting" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show developer tools" }));
    fireEvent.click(screen.getByRole("button", { name: "Close help" }));
    const toolsButton = screen.getByRole("button", { name: "Developer tools" });
    expect(toolsButton.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toolsButton);
    const panel = screen.getByRole("region", { name: "Developer tools" });
    expect(screen.getByRole("region", { name: "Preview" }).contains(panel)).toBe(false);
    expect(screen.getByRole("tab", { name: "Experiments" }).getAttribute("aria-selected")).toBe("true");
    const finalFrame = screen.getByLabelText("Experimental final-frame preparation") as HTMLInputElement;
    const conservative = screen.getByLabelText("Conservative final-frame candidate") as HTMLInputElement;
    const segments = screen.getByLabelText("Experimental short-segment preview") as HTMLInputElement;
    const warmPlayback = screen.getByLabelText("Experimental playback-source preparation") as HTMLInputElement;
    expect(finalFrame.checked).toBe(false);
    expect(conservative.checked).toBe(false);
    expect(segments.checked).toBe(false);
    expect(warmPlayback.checked).toBe(false);
    expect(warmPlayback.disabled).toBe(true);
    expect((screen.getByLabelText("Preview timing trace") as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByLabelText("Preview timing trace"));
    fireEvent.click(finalFrame);
    fireEvent.click(segments);
    expect(conservative.disabled).toBe(true);
    const preview = screen.getByText("Preview fixture");
    expect(preview.getAttribute("data-end-frame")).toBe("true");
    expect(preview.getAttribute("data-segments")).toBe("true");
    expect(preview.getAttribute("data-timings")).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: "Console" }));
    expect(screen.getByRole("tabpanel", { name: "Console" }).textContent).toContain("Local preview diagnostics");
    fireEvent.keyDown(screen.getByRole("tab", { name: "Console" }), { key: "ArrowLeft" });
    expect(screen.getByRole("tab", { name: "Experiments" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Close developer tools" }));
    expect(toolsButton.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toolsButton);
    expect(finalFrame.checked).toBe(true);
    expect(segments.checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(segments.disabled).toBe(true);
    expect(finalFrame.disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(segments.disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Help" }));
    fireEvent.click(screen.getByRole("tab", { name: "Errors & troubleshooting" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show developer tools" }));
    fireEvent.click(screen.getByRole("button", { name: "Close help" }));
    expect(screen.queryByRole("button", { name: "Developer tools" })).toBeNull();
    expect(preview.getAttribute("data-timings")).toBe("true");
    expect(preview.getAttribute("data-end-frame")).toBe("true");
    expect(preview.getAttribute("data-segments")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Help" }));
    fireEvent.click(screen.getByRole("tab", { name: "Errors & troubleshooting" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show developer tools" }));
    fireEvent.click(screen.getByRole("button", { name: "Close help" }));
    expect(screen.getByRole("tab", { name: "Experiments" })).toBeDefined();
    expect((screen.getByLabelText("Experimental final-frame preparation") as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText("Experimental short-segment preview") as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByLabelText("Experimental final-frame preparation"));
    expect((screen.getByLabelText("Conservative final-frame candidate") as HTMLInputElement).disabled).toBe(false);
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    expect(preview.getAttribute("data-conservative-end-frame")).toBe("true");
    expect(preview.getAttribute("data-segments")).toBe("true");
    expect((screen.getByLabelText("Experimental final-frame preparation") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText("Experimental short-segment preview") as HTMLInputElement).disabled).toBe(false);
    expect((screen.getByLabelText("Experimental playback-source preparation") as HTMLInputElement).disabled).toBe(false);
    fireEvent.click(screen.getByLabelText("Experimental playback-source preparation"));
    expect((screen.getByLabelText("Experimental playback-source preparation") as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    expect(preview.getAttribute("data-segments")).toBe("false");
    expect((screen.getByLabelText("Experimental playback-source preparation") as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    expect(preview.getAttribute("data-segments")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Help" }));
    fireEvent.click(screen.getByRole("tab", { name: "Errors & troubleshooting" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show developer tools" }));
    fireEvent.click(screen.getByRole("button", { name: "Close help" }));
    expect(screen.queryByRole("button", { name: "Developer tools" })).toBeNull();
    expect(preview.getAttribute("data-conservative-end-frame")).toBe("true");
    view.unmount();
    render(<Editor {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Help" }));
    fireEvent.click(screen.getByRole("tab", { name: "Errors & troubleshooting" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show developer tools" }));
    fireEvent.click(screen.getByRole("button", { name: "Close help" }));
    fireEvent.click(screen.getByRole("button", { name: "Developer tools" }));
    expect((screen.getByLabelText("Experimental final-frame preparation") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText("Conservative final-frame candidate") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText("Preview timing trace") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText("Experimental short-segment preview") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText("Experimental playback-source preparation") as HTMLInputElement).checked).toBe(false);
  });

  it("keeps follow-ups available without exposing experiments or the console in release builds", () => {
    vi.stubEnv("DEV", false);
    try {
      render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
      fireEvent.click(screen.getByRole("button", { name: "Help" }));
      fireEvent.click(screen.getByRole("tab", { name: "Errors & troubleshooting" }));
      fireEvent.click(screen.getByRole("switch", { name: "Show developer tools" }));
      fireEvent.click(screen.getByRole("button", { name: "Close help" }));
      fireEvent.click(screen.getByRole("button", { name: "Developer tools" }));
      expect(screen.getByRole("tab", { name: "Follow-ups" })).toBeDefined();
      expect(screen.getByRole("button", { name: "Load local follow-ups" })).toBeDefined();
      expect(screen.queryByRole("tab", { name: "Experiments" })).toBeNull();
      expect(screen.queryByRole("tab", { name: "Console" })).toBeNull();
      expect(screen.queryByRole("tab", { name: "Recorder" })).toBeNull();
    } finally { vi.unstubAllEnvs(); }
  });

  it("creates editable text tracks, saves text on blur and formatting directly, and restores exact text through Undo/Redo", async () => {
    let project = structuredClone(response.project);
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      const applied = applyCommands(project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      project = applied.project;
      return { ok: true, data: { project, inverse: applied.inverse } };
    });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Add track" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Text" }));
    fireEvent.click(await screen.findByRole("button", { name: "+ Text" }));
    const text = await screen.findByLabelText("Text content");
    const original = structuredClone(project.textTracks);
    replaceRichText(text, "Hello\nworld");
    selectRichText(text);
    fireEvent.click(screen.getByRole("button", { name: "Bold" }));
    fireEvent.click(screen.getByRole("button", { name: "Italic" }));
    expect(project.textTracks).toEqual(original);
    const calls = vi.mocked(api.sendCommands).mock.calls.length;
    fireEvent.keyDown(text, { key: "v", code: "KeyV", ctrlKey: true });
    expect(api.sendCommands).toHaveBeenCalledTimes(calls);
    expect(screen.queryByRole("button", { name: "Apply text" })).toBeNull();
    fireEvent.blur(text);
    await waitFor(() => expect(project.textTracks[0]!.clips[0]).toMatchObject({
      text: "Hello\nworld",
      runs: [{ text: "Hello\nworld", bold: true, italic: true }],
    }));
    const edited = structuredClone(project.textTracks);
    await waitFor(() => expect(screen.getByRole("button", { name: "Undo" })).toHaveProperty("disabled", false));
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(project.textTracks).toEqual(original));
    await waitFor(() => expect(screen.getByRole("button", { name: "Redo" })).toHaveProperty("disabled", false));
    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    await waitFor(() => expect(project.textTracks).toEqual(edited));
    await waitFor(() => expect(screen.getByLabelText("Text content").textContent).toBe("Helloworld"));
    replaceRichText(screen.getByLabelText("Text content"), "Discard this");
    fireEvent.keyDown(screen.getByLabelText("Text content"), { key: "Escape" });
    expect(screen.getByLabelText("Text content").textContent).toBe("Helloworld");
    expect(project.textTracks).toEqual(edited);
    await act(async () => { fireEvent.change(screen.getByLabelText("Font"), { target: { value: "Georgia" } }); });
    fireEvent.change(screen.getByLabelText("Font size"), { target: { value: "48" } });
    await act(async () => { fireEvent.blur(screen.getByLabelText("Font size")); });
    await act(async () => { fireEvent.change(screen.getByLabelText("Text color"), { target: { value: "#ff0000" } }); });
    for (const label of ["Enable text outline", "Enable text shadow", "Enable text background"]) {
      await act(async () => { fireEvent.click(screen.getByLabelText(label)); });
    }
    expect(project.textTracks[0]!.clips[0]).toMatchObject({
      text: "Hello\nworld", runs: edited[0]!.clips[0]!.runs,
      style: { fontFamily: "Georgia", fontSize: 48, color: "#ff0000",
        outline: expect.anything(), shadow: expect.anything(), background: expect.anything() },
    });
    expect(screen.getByRole("button", { name: "Export" })).toHaveProperty("disabled", false);
  });
  it.each([280, 520])("keeps Text expansion temporary for a %i px timeline across toggles and reopen", height => {
    localStorage.setItem("ve.layout.v1", JSON.stringify({ timelineHeight: height }));
    const open = () => render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const view = open();
    const timeline = () => screen.getByLabelText("Timeline").style.height;
    const expand = () => fireEvent.click(screen.getByText("Text & Subtitles"));
    expand();
    expect(timeline()).toBe(height + "px");
    fireEvent.click(screen.getByText("Close list"));
    expect(timeline()).toBe(height + "px");
    expand();
    view.unmount();
    open();
    expect(timeline()).toBe(height + "px");
    expect(api.sendCommands).not.toHaveBeenCalled();
  });

  it("resizes the displayed Text height, saves manual changes and honors Reset layout", () => {
    render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const height = () => screen.getByLabelText("Timeline").style.height;
    const splitter = screen.getByLabelText("Resize timeline");
    fireEvent.click(screen.getByText("Text & Subtitles"));
    fireEvent.keyDown(splitter, { key: "ArrowDown" });
    expect(height()).toBe("270px");
    fireEvent.click(screen.getByText("Close list"));
    expect(height()).toBe("270px");
    fireEvent.click(screen.getByText("Text & Subtitles"));
    Object.defineProperty(splitter, "setPointerCapture", { value: vi.fn() });
    fireEvent.pointerDown(splitter, { pointerId: 1, clientY: 100 });
    fireEvent.pointerMove(splitter, { pointerId: 1, clientY: 70 });
    expect(height()).toBe("300px");
    fireEvent.pointerMove(splitter, { pointerId: 1, clientY: 100 });
    expect(height()).toBe("270px");
    fireEvent.pointerMove(splitter, { pointerId: 1, clientY: 70 });
    fireEvent.pointerUp(splitter, { pointerId: 1, clientY: 70 });
    fireEvent.click(screen.getByText("Close list"));
    expect(height()).toBe("300px");
    expect(JSON.parse(localStorage.getItem("ve.layout.v1")!).timelineHeight).toBe(300);
    fireEvent.click(screen.getByText("Reset layout"));
    fireEvent.click(screen.getByText("Text & Subtitles"));
    expect(height()).toBe("280px");
    fireEvent.click(screen.getByText("Reset layout"));
    expect(height()).toBe("280px");
    expect(screen.queryByText("Close list")).toBeNull();
    expect(screen.getByLabelText("Assets").closest("[hidden]")).toBeNull();
  });

  it("lists Text entries together in time order and routes each selection without writing", async () => {
    const project = structuredClone(response.project);
    project.textTracks = [{ ...newTextTrack(project), name: "Credits", locked: true, visible: false,
      clips: [{ ...newTextClip(project, 30), text: "End card" }] }];
    project.captionCues = [{ id: "first", start: 0, end: 10, text: "Opening" },
      { id: "next", start: 30, end: 45, text: "Closing" }];
    const user = userEvent.setup();
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Text & Subtitles" }));
    const entries = within(screen.getByRole("group", { name: "Text entries" })).getAllByRole("button");
    expect(entries).toHaveLength(3);
    expect(entries[0]!.textContent).toMatch(/Subtitle.*Opening/);
    expect(entries[1]!.textContent).toMatch(/Text.*Credits.*Hidden.*Locked.*End card/);
    expect(entries[2]!.textContent).toMatch(/Subtitle.*Closing/);
    await user.click(entries[1]!);
    expect(entries[1]!.getAttribute("aria-pressed")).toBe("true");
    const editor = screen.getByLabelText("Text content");
    expect(screen.getByLabelText("Text properties").contains(editor)).toBe(true);
    for (const name of ["Typography", "Background", "Outline", "Shadow", "Timing", "Placement"]) {
      const summary = screen.getByText(name, { selector: "summary" });
      const section = summary.closest("details")!;
      const initial = section.open;
      await user.click(summary);
      expect(section.open).toBe(!initial);
      expect(screen.getByLabelText("Text content")).toBe(editor);
    }
    expect(editor.getAttribute("contenteditable")).toBe("false");
    expect(screen.getByLabelText("Font size").matches(":disabled")).toBe(true);
    await user.click(entries[0]!);
    expect(screen.getByLabelText("Caption text")).toHaveProperty("value", "Opening");
    expect(entries[1]!.getAttribute("aria-pressed")).toBe("false");
    expect(entries[0]!.getAttribute("aria-pressed")).toBe("true");
    expect(api.sendCommands).not.toHaveBeenCalled();
  });

  it("hands off Title and Dialogue only after the previous edit is confirmed", async () => {
    let project = structuredClone(response.project);
    const title = newTextClip(project, 0);
    project.textTracks = [{ ...newTextTrack(project), clips: [title] }];
    project.captionCues = [{ id: "cue", start: 1, end: 15, text: "Dialogue" }];
    let release!: () => void;
    const gate = () => new Promise<void>(resolve => { release = resolve; });
    let pending = gate();
    vi.mocked(api.sendCommands).mockImplementation(async (_, commands) => {
      await pending;
      const result = applyCommands(project, commands);
      if (!result.ok) throw new Error(result.error.message);
      project = result.project;
      return { ok: true, data: { project, inverse: result.inverse } };
    });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const selectTitle = () => fireEvent.click(within(view.getByLabelText("Text entries")).getByRole("button", { name: /Text/ }));
    fireEvent.click(screen.getByRole("button", { name: "Text & Subtitles" }));
    selectTitle();
    const cue = screen.getByRole("button", { name: "Select caption: Dialogue" });
    const size = screen.getByLabelText("Font size");
    fireEvent.change(size, { target: { value: "401" } });
    fireEvent.click(cue);
    expect(screen.queryByLabelText("Caption text")).toBeNull();
    expect(api.sendCommands).not.toHaveBeenCalled();
    fireEvent.change(size, { target: { value: "78" } });
    fireEvent.click(cue);
    expect(api.sendCommands).toHaveBeenCalledOnce();
    expect(screen.queryByLabelText("Caption text")).toBeNull();
    await act(async () => { release(); await pending; });
    expect(screen.queryByLabelText("Font size")).toBeNull();
    const field = screen.getByLabelText("Caption text");
    fireEvent.change(field, { target: { value: "" } });
    selectTitle();
    expect(screen.queryByLabelText("Font size")).toBeNull();
    expect(api.sendCommands).toHaveBeenCalledOnce();
    pending = gate();
    fireEvent.change(field, { target: { value: "Edited dialogue" } });
    selectTitle();
    expect(api.sendCommands).toHaveBeenCalledTimes(2);
    expect(screen.queryByLabelText("Font size")).toBeNull();
    await act(async () => { release(); await pending; });
    expect(screen.getByLabelText("Font size")).toHaveProperty("value", "78");
    expect(screen.queryByLabelText("Caption text")).toBeNull();
    expect(project.captionCues[0]!.text).toBe("Edited dialogue");
    expect(project.textTracks[0]!.clips[0]!.text).toBe(title.text);
  });

  it("keeps the Title draft on a failed Dialogue switch and requires an explicit recovery", async () => {
    const project = structuredClone(response.project);
    project.textTracks = [{ ...newTextTrack(project), clips: [newTextClip(project, 0)] }];
    project.captionCues = [{ id: "saved", text: "Saved line", start: 1, end: 15 }];
    vi.mocked(api.sendCommands).mockResolvedValueOnce({
      ok: false, code: "SAVE_FAILED", message: "Disk full.", outcome: "not-applied",
    });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Text & Subtitles" }));
    fireEvent.keyDown(view.container.querySelector("[data-clip-id]")!, { key: "Enter" });
    const size = screen.getByLabelText("Font size");
    await user.click(size);
    fireEvent.change(size, { target: { value: "78" } });
    const cue = within(screen.getByLabelText("Text entries")).getByRole("button", { name: /Saved line/ });
    await user.click(cue);
    const discard = await screen.findByRole("button", { name: "Discard unsaved text changes" });
    await user.click(cue);
    expect(screen.queryByLabelText("Caption text")).toBeNull();
    expect(size).toHaveProperty("value", "78");
    await user.click(discard);
    await user.click(cue);
    expect(screen.getByLabelText("Caption text")).toHaveProperty("value", "Saved line");
    expect(api.sendCommands).toHaveBeenCalledOnce();
  });

  it("hands off a title to a locked Dialogue row for reading and back without editing", () => {
    const original = structuredClone(response.project);
    original.textTracks = [{ ...newTextTrack(original), clips: [newTextClip(original, 0)] }];
    original.captionCues = [{ id: "read", text: "Locked line", start: 0, end: 15 }];
    const project = toStoredProject(original);
    project.dialogueTracks[0]!.locked = true;
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const selectTitle = () => fireEvent.keyDown(view.container.querySelector("[data-clip-id]")!, { key: "Enter" });
    selectTitle();
    fireEvent.click(screen.getByRole("button", { name: "Text & Subtitles" }));
    fireEvent.click(within(screen.getByLabelText("Text entries")).getByRole("button", { name: /Locked line/ }));
    expect(screen.getByLabelText("Subtitle text")).toHaveProperty("readOnly", true);
    expect(screen.queryByLabelText("Font size")).toBeNull();
    selectTitle();
    expect(screen.queryByLabelText("Subtitle text")).toBeNull();
    expect(screen.getByLabelText("Font size")).toBeDefined();
    expect(api.sendCommands).not.toHaveBeenCalled();
  });

  it("keeps a new caption draft until explicit Add or Cancel before selecting a title", () => {
    const project = structuredClone(response.project);
    project.textTracks = [{ ...newTextTrack(project), clips: [newTextClip(project, 0)] }];
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const selectTitle = () => fireEvent.keyDown(view.container.querySelector("[data-clip-id]")!, { key: "Enter" });
    selectTitle();
    fireEvent.click(screen.getByRole("button", { name: "Text & Subtitles" }));
    fireEvent.click(screen.getByRole("button", { name: "New caption at playhead" }));
    fireEvent.change(screen.getByLabelText("Caption text"), { target: { value: "Unsaved" } });
    selectTitle();
    expect(screen.queryByLabelText("Font size")).toBeNull();
    expect(screen.getByLabelText("Caption text")).toHaveProperty("value", "Unsaved");
    expect(api.sendCommands).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel draft" }));
    selectTitle();
    expect(screen.getByLabelText("Font size")).toBeDefined();
  });

  it("protects Text Properties when switching clips and waits for the confirmed edit", async () => {
    let project = structuredClone(response.project);
    const source = newTextClip(project, 0), other = { ...newTextClip(project, 120), text: "Other" };
    project.textTracks = [{ ...newTextTrack(project), clips: [source, other] }];
    let confirm!: () => void;
    const pending = new Promise<void>(resolve => { confirm = resolve; });
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      await pending;
      const applied = applyCommands(project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      project = applied.project;
      return { ok: true, data: { project, inverse: applied.inverse } };
    });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const select = (id: string) => fireEvent.keyDown(view.container.querySelector('[data-clip-id="' + id + '"]')!, { key: "Enter" });
    select(source.id);
    const size = screen.getByLabelText("Font size");
    fireEvent.change(size, { target: { value: "401" } });
    select(other.id);
    expect(screen.getByText("Change not applied")).toBeDefined();
    expect(screen.getByRole("button", { name: "Export" })).toHaveProperty("disabled", true);
    expect(api.sendCommands).not.toHaveBeenCalled();
    fireEvent.change(size, { target: { value: "78" } });
    expect(screen.getByText("Editing text")).toBeDefined();
    select(other.id);
    expect(api.sendCommands).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Text content").textContent).toBe(source.text);
    await act(async () => { confirm(); await pending; });
    expect(screen.getByLabelText("Text content").textContent).toBe("Other");
    select(source.id);
    expect(screen.getByLabelText("Font size")).toHaveProperty("value", "78");
  });

  it("retains a rejected Text draft across blur and selection until explicit discard", async () => {
    const project = structuredClone(response.project);
    const source = newTextClip(project, 0), other = { ...newTextClip(project, 120), text: "Other" };
    project.textTracks = [{ ...newTextTrack(project), clips: [source, other] }];
    vi.mocked(api.sendCommands).mockResolvedValueOnce({
      ok: false, code: "SAVE_FAILED", message: "Disk full.", outcome: "not-applied",
    });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const select = (id: string) => fireEvent.keyDown(view.container.querySelector('[data-clip-id="' + id + '"]')!, { key: "Enter" });
    select(source.id);
    const size = screen.getByLabelText("Font size");
    fireEvent.change(size, { target: { value: "78" } });
    fireEvent.blur(size);
    select(other.id);
    const discard = await screen.findByRole("button", { name: "Discard unsaved text changes" });
    select(other.id);
    expect(screen.getByLabelText("Text content").textContent).toBe(source.text);
    expect(screen.getByLabelText("Font size")).toHaveProperty("value", "78");
    expect(screen.getByRole("button", { name: "Undo" })).toHaveProperty("disabled", true);
    fireEvent.click(discard);
    select(other.id);
    expect(screen.getByLabelText("Text content").textContent).toBe("Other");
    expect(api.sendCommands).toHaveBeenCalledOnce();
  });

  it("saves canvas text as one confirmed Undo/Redo step and keeps typing shortcuts inside the textbox", async () => {
    let project = structuredClone(response.project);
    const source = newTextClip(project, 0);
    project.textTracks = [{ ...newTextTrack(project), clips: [source] }];
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      const applied = applyCommands(project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      project = applied.project;
      return { ok: true, data: { project, inverse: applied.inverse } };
    });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(view.container.querySelector(`[data-clip-id="${source.id}"]`)!);
    fireEvent.doubleClick(view.container.querySelector(".preview-text-box")!);
    const input = screen.getByRole("textbox", { name: "Edit text on canvas" });
    expect(within(screen.getByRole("region", { name: "Text properties" })).getByRole("button", { name: "Bold" }).matches(":disabled")).toBe(true);
    for (const key of [" ", "s", "Delete", "ArrowRight"]) fireEvent.keyDown(input, { key });
    fireEvent.keyDown(input, { key: "v", ctrlKey: true });
    fireEvent.keyDown(input, { key: "z", ctrlKey: true });
    expect(api.sendCommands).not.toHaveBeenCalled();
    replaceRichText(input, "Typed on canvas\nLiteral <b>text</b>");
    selectRichText(input, 0, 5);
    await act(async () => { fireEvent.click(within(view.container.querySelector<HTMLElement>(".text-canvas-input")!).getByRole("button", { name: "Bold" })); });
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
    await waitFor(() => expect(project.textTracks[0]!.clips[0]!.text).toBe("Typed on canvas\nLiteral <b>text</b>"));
    expect(project.textTracks[0]!.clips[0]!.runs).toEqual([
      { text: "Typed", bold: true, italic: false }, { text: " on canvas\nLiteral <b>text</b>", bold: false, italic: false },
    ]);
    const edited = structuredClone(project.textTracks[0]!.clips[0]);
    expect(api.sendCommands).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole("button", { name: "Undo" })).toHaveProperty("disabled", false));
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(project.textTracks[0]!.clips[0]).toEqual(source));
    await waitFor(() => expect(screen.getByRole("button", { name: "Redo" })).toHaveProperty("disabled", false));
    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    await waitFor(() => expect(project.textTracks[0]!.clips[0]).toEqual(edited));
  });
  it("copies text without rippling media, cancels conflicts or adds a text track as one selected Undo/Redo step", async () => {
    let project = clipboardProject();
    const source = newTextClip(project, 0);
    project.textTracks = [{ ...newTextTrack(project), id: "titles", visible: false, clips: [source] }];
    const before = structuredClone(project);
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      const applied = applyCommands(project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      project = applied.project;
      return { ok: true, data: { project, inverse: applied.inverse } };
    });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.contextMenu(view.container.querySelector(`[data-clip-id="${source.id}"]`)!);
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy clip" }));
    fireEvent.keyDown(window, { key: "v", code: "KeyV", ctrlKey: true });
    fireEvent.click(within(screen.getByRole("dialog", { name: "Paste conflict" })).getByRole("button", { name: "Cancel" }));
    expect(api.sendCommands).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Paste clip" }));
    fireEvent.click(screen.getByRole("button", { name: "Paste on a new track" }));
    await waitFor(() => expect(project.textTracks).toHaveLength(2));
    expect(project.tracks).toEqual(before.tracks);
    expect(project.textTracks[0]).toEqual(before.textTracks[0]);
    const copy = project.textTracks[1]!.clips[0]!;
    expect(copy).toEqual({ ...source, id: copy.id });
    expect(copy.id).not.toBe(source.id);
    expect(project.textTracks[1]!.visible).toBe(false);
    expect(view.container.querySelector(`[data-clip-id="${copy.id}"]`)?.classList.contains("selected")).toBe(true);
    await waitFor(() => expect(screen.getByRole("button", { name: "Undo" })).toHaveProperty("disabled", false));
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(project.textTracks).toEqual(before.textTracks));
    await waitFor(() => expect(screen.getByRole("button", { name: "Redo" })).toHaveProperty("disabled", false));
    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    await waitFor(() => expect(project.textTracks).toHaveLength(2));
  });
  it("preserves advanced Dialogue without offering single-lane actions", () => {
    const project = toStoredProject(clipboardProject());
    project.speakers = [{ id: "jo", name: "Jo" }];
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(screen.getByText("Text & Subtitles"));
    expect(screen.getByText(/Preview stacks subtitles/)).toBeTruthy();
    expect(screen.getByLabelText("Import SRT once")).toBeDefined();
    expect(screen.queryByText("New caption at playhead")).toBeNull();
    expect(screen.getByRole("button", { name: "Export" }).hasAttribute("disabled")).toBe(false);
  });
  it("replaces SRT captions as one confirmed Undo/Redo step and blocks media shortcuts during confirmation", async () => {
    let project = clipboardProject();
    project.captionCues = [{ id: "old", start: 0, end: 30, text: "Old caption" }];
    const before = structuredClone(project);
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      const applied = applyCommands(project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      project = applied.project;
      return { ok: true, data: { project, inverse: applied.inverse } };
    });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.contextMenu(view.container.querySelector('[data-clip-id="copy-source"]')!);
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy clip" }));
    fireEvent.click(screen.getByRole("button", { name: "Text & Subtitles" }));
    const file = new File([], "captions.srt");
    Object.defineProperty(file, "arrayBuffer", {
      value: async () => new TextEncoder().encode("1\n00:00:01,000 --> 00:00:02,000\nImported").buffer,
    });
    fireEvent.change(screen.getByLabelText("Import SRT file"), { target: { files: [file] } });
    await screen.findByRole("dialog", { name: "Replace captions" });
    fireEvent.keyDown(window, { key: "Delete" });
    fireEvent.keyDown(window, { key: "v", ctrlKey: true });
    expect(api.sendCommands).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Replace captions" }));
    await waitFor(() => expect(project.captionCues[0]?.text).toBe("Imported"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Undo" })).toHaveProperty("disabled", false));
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(project.captionCues).toEqual(before.captionCues));
    await waitFor(() => expect(screen.getByRole("button", { name: "Redo" })).toHaveProperty("disabled", false));
    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    await waitFor(() => expect(project.captionCues[0]?.text).toBe("Imported"));
    expect(project.tracks).toEqual(before.tracks);
  });

  it("pastes from a locked clip onto the selected overlay using the toolbar", async () => {
    const project = clipboardProject();
    project.tracks[0]!.locked = true;
    project.tracks.push({ id: "destination", kind: "overlay", order: 1, muted: false, locked: false, clips: [] });
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      const result = applyCommands(project, commands);
      if (!result.ok) throw new Error(result.error.message);
      return { ok: true, data: { project: result.project, inverse: result.inverse } };
    });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.contextMenu(view.container.querySelector('[data-clip-id="copy-source"]')!);
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy clip" }));
    fireEvent.click(screen.getByRole("button", { name: /Select overlay track/ }));
    fireEvent.click(screen.getByRole("button", { name: "Paste clip" }));
    await waitFor(() => expect(view.container.querySelector('[data-track-id="destination"] .tl-clip.selected')).toBeTruthy());
    expect(vi.mocked(api.sendCommands).mock.calls[0]![1]).toMatchObject([{ type: "AddClip", trackId: "destination" }]);
  });

  it("pastes at the playhead, blocks duplicate attempts and selects the copy after receipt confirmation", async () => {
    const project = clipboardProject();
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      const applied = applyCommands(project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      vi.mocked(api.getCommandOperation).mockImplementation(async (_config, attemptId) => ({ ok: true, data: {
        state: "done", attemptId,
        response: { project: applied.project, inverse: applied.inverse },
      } })).mockImplementationOnce(async (_config, attemptId) => ({ ok: true, data: {
        state: "pending", attemptId,
      } }));
      return { ok: false, code: "REQUEST_TIMEOUT", message: "Timed out." };
    });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.contextMenu(view.container.querySelector('[data-clip-id="copy-source"]')!);
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy clip" }));
    const content = view.container.querySelector(".tl-content")!;
    Object.defineProperty(content, "setPointerCapture", { configurable: true, value: vi.fn() });
    const event = new MouseEvent("pointerdown", { bubbles: true, button: 0,
      clientX: 160 + framesToPx(60, project.settings.fps, DEFAULT_ZOOM) });
    Object.defineProperty(event, "pointerId", { value: 1 });
    fireEvent(content, event);
    fireEvent.pointerUp(content);
    const timecode = screen.getByLabelText("Playhead time").textContent;
    fireEvent.keyDown(window, { key: "v", code: "KeyV", ctrlKey: true });
    await screen.findByRole("button", { name: "Check whether edit saved" });
    fireEvent.keyDown(window, { key: "v", code: "KeyV", ctrlKey: true });
    expect(api.sendCommands).toHaveBeenCalledOnce();
    const commands = vi.mocked(api.sendCommands).mock.calls[0]![1];
    expect(commands).toMatchObject([{ type: "AddClip", trackId: "copy-track", ripple: false,
      clip: { timelineStart: 60, sourceIn: 0, sourceOut: 60 } }]);
    fireEvent.click(screen.getByRole("button", { name: "Check whether edit saved" }));
    await waitFor(() => expect(view.container.querySelectorAll(".tl-clip")).toHaveLength(2));
    const copy = commands[0];
    if (copy?.type !== "AddClip") throw new Error("Expected a single paste command.");
    expect(view.container.querySelector(`[data-clip-id="${copy.clip.id}"]`)?.classList.contains("selected")).toBe(true);
    expect(screen.getByLabelText("Playhead time").textContent).toBe(timecode);
    expect(api.sendCommands).toHaveBeenCalledOnce();
  });

  it("cancels a Text paste conflict without edits and restores the whole new row with one Undo/Redo", async () => {
    let project = structuredClone(response.project);
    const source = newTextClip(project, 0);
    project.textTracks = [{ ...newTextTrack(project), clips: [source] }];
    const before = structuredClone(project);
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      const applied = applyCommands(project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      project = applied.project;
      return { ok: true, data: { project, inverse: applied.inverse } };
    });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.keyDown(view.container.querySelector('[data-clip-id="' + source.id + '"]')!, { key: "Enter" });
    fireEvent.keyDown(window, { key: "c", code: "KeyC", ctrlKey: true });
    fireEvent.keyDown(window, { key: "v", code: "KeyV", ctrlKey: true });
    const dialog = screen.getByRole("dialog", { name: "Paste conflict" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(api.sendCommands).not.toHaveBeenCalled();
    expect(project).toEqual(before);
    const button = (name: string) => screen.getByRole("button", { name });
    expect(button("Undo")).toHaveProperty("disabled", true);
    fireEvent.click(button("Paste clip"));
    fireEvent.click(button("Paste on a new track"));
    await waitFor(() => expect(button("Undo")).toHaveProperty("disabled", false));
    expect(api.sendCommands).toHaveBeenCalledTimes(1);
    expect(vi.mocked(api.sendCommands).mock.calls[0]![1]).toMatchObject([
      { type: "AddTextTrack" }, { type: "AddTextClip", clip: { timelineStart: 0, text: source.text } },
    ]);
    const pasted = structuredClone(project);
    expect(pasted.textTracks).toHaveLength(2);
    expect(pasted.textTracks[0]).toEqual(before.textTracks[0]);
    fireEvent.click(button("Undo"));
    await waitFor(() => expect(button("Redo")).toHaveProperty("disabled", false));
    expect(project).toEqual(before);
    fireEvent.click(button("Redo"));
    await waitFor(() => expect(project).toEqual(pasted));
    expect(api.sendCommands).toHaveBeenCalledTimes(3);
  });

  it("cancels overlaps without edits or confirms a new-track paste as one Undo/Redo step", async () => {
    let project = clipboardProject();
    const before = structuredClone(project.tracks);
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      const applied = applyCommands(project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      project = applied.project;
      return { ok: true, data: { project, inverse: applied.inverse } };
    });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.contextMenu(view.container.querySelector('[data-clip-id="copy-source"]')!);
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy clip" }));
    fireEvent.keyDown(window, { key: "v", code: "KeyV", ctrlKey: true });
    const dialog = screen.getByRole("dialog", { name: "Paste conflict" });
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Cancel" }));
    fireEvent.keyDown(window, { key: "Delete", code: "Delete" });
    fireEvent.keyDown(window, { key: "v", code: "KeyV", ctrlKey: true });
    expect(api.sendCommands).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(project.tracks).toEqual(before);
    fireEvent.click(screen.getByRole("button", { name: "Paste clip" }));
    fireEvent.click(screen.getByRole("button", { name: "Paste on a new track" }));
    await waitFor(() => expect(project.tracks).toHaveLength(2));
    expect(vi.mocked(api.sendCommands).mock.calls[0]![1]).toMatchObject([
      { type: "AddTrack", track: { kind: "overlay" } }, { type: "AddClip", ripple: false, clip: { timelineStart: 0 } },
    ]);
    expect(project.tracks[0]).toEqual(before[0]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Undo" })).toHaveProperty("disabled", false));
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(project.tracks).toEqual(before));
    await waitFor(() => expect(screen.getByRole("button", { name: "Redo" })).toHaveProperty("disabled", false));
    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    await waitFor(() => expect(project.tracks).toHaveLength(2));
    expect(project.tracks[0]).toEqual(before[0]);
  });

  it.each([false, true])("scopes migration information to each open session (dismissed: %s)", async (dismiss) => {
    const migration = { code: "PROJECT_MIGRATED", message: "Loaded legacy project in memory." };
    const recentWarning = { code: "RECENT_UPDATE_FAILED", message: "Recent list could not be updated." };
    const migrated = { ...response, warnings: [migration, recentWarning] };
    const other = { ...response, folder: "C:\\Samples\\Other",
      project: { ...response.project, id: "other", name: "Other" } };
    vi.mocked(api.openProject)
      .mockResolvedValueOnce({ ok: true, data: migrated })
      .mockResolvedValueOnce({ ok: true, data: other })
      .mockResolvedValueOnce({ ok: true, data: migrated });
    vi.mocked(api.closeProject).mockResolvedValue({ ok: true, data: { ok: true } });
    render(<App />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Recent/ }));
    const notice = (await screen.findByText("Project format information: Demo")).closest<HTMLElement>("[role=status]")!;
    expect(notice.classList.contains("error")).toBe(false);
    expect(within(notice).getByText(migration.message)).toBeDefined();
    if (dismiss) {
      await user.click(screen.getByRole("button", { name: "Dismiss migration notice" }));
      expect(screen.queryByText(migration.message)).toBeNull();
      expect(screen.getByText(`[${recentWarning.code}] ${recentWarning.message}`)).toBeDefined();
    }
    await user.click(screen.getByRole("button", { name: "← Projects" }));
    await user.click(await screen.findByRole("button", { name: /Recent/ }));
    await screen.findByText("Other", { selector: "strong" });
    expect(screen.queryByText(migration.message)).toBeNull();
    expect(screen.queryByRole("button", { name: "Dismiss migration notice" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "← Projects" }));
    await user.click(await screen.findByRole("button", { name: /Recent/ }));
    expect(await screen.findByText(migration.message)).toBeDefined();
    expect(screen.getByRole("button", { name: "Dismiss migration notice" })).toBeDefined();
  });

  it("checks existing caption edits before exporting or leaving the project", async () => {
    let project = structuredClone(response.project);
    project.captionCues = [{ id: "one", start: 0, end: 30, text: "Saved" }];
    project.textTracks = [{ ...newTextTrack(project), clips: [newTextClip(project, 0)] }];
    const close = vi.fn();
    let confirm!: () => void;
    const pending = new Promise<void>(resolve => { confirm = resolve; });
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      await pending;
      const result = applyCommands(project, commands);
      if (!result.ok) throw new Error(result.error.message);
      project = result.project;
      return { ok: true, data: { project, inverse: result.inverse } };
    });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={close} />);
    fireEvent.click(screen.getByText("Text & Subtitles"));
    fireEvent.click(screen.getByRole("button", { name: "Select caption: Saved" }));
    const text = screen.getByLabelText("Caption text");
    fireEvent.change(text, { target: { value: " " } });
    const download = screen.getByRole("button", { name: "Export" });
    const leave = screen.getByRole("button", { name: /Projects/ });
    expect(download).toHaveProperty("disabled", true);
    expect(leave).toHaveProperty("disabled", true);
    fireEvent.change(text, { target: { value: "Final" } });
    fireEvent.click(download);
    expect(api.sendCommands).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(async () => { confirm(); await pending; });
    await screen.findByText(/Captions are not included in the video unless Burn in captions/);
    expect(project.captionCues[0]?.text).toBe("Final");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.change(text, { target: { value: "Before leaving" } });
    await act(async () => { fireEvent.click(leave); });
    expect(close).toHaveBeenCalledOnce();
    expect(project.captionCues[0]?.text).toBe("Before leaving");
  });

  it("saves caption UI edits through confirmed history without touching the selected media clip", async () => {
    let project = structuredClone(response.project);
    project.assets = [{
      id: "caption-media", name: "Caption still", kind: "image", mediaMode: "reference", sourcePath: "C:\\still.png",
      contentHash: "fixture", durationFrames: 90, fps: null, width: 640, height: 360, hasAudio: false, proxyPath: null,
    }];
    project.tracks = [{ id: "caption-track", kind: "video", order: 0, muted: false, locked: false, clips: [{
      id: "caption-clip", assetId: "caption-media", timelineStart: 0, sourceIn: 0, sourceOut: 90, speed: 1, audioLinked: true,
    }] }];
    const originalTracks = structuredClone(project.tracks);
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      const applied = applyCommands(project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      project = applied.project;
      return { ok: true, data: { project, inverse: applied.inverse } };
    });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const content = view.container.querySelector(".tl-content")!;
    Object.defineProperty(content, "setPointerCapture", { configurable: true, value: vi.fn() });
    fireEvent.pointerDown(view.container.querySelector(".tl-clip")!, { button: 0, clientX: 10, pointerId: 1 });
    fireEvent.pointerCancel(content);
    fireEvent.click(screen.getByRole("button", { name: "Text & Subtitles" }));
    fireEvent.click(screen.getByRole("button", { name: "New caption at playhead" }));
    const waitForCaptionReady = () => waitFor(() => {
      expect((screen.getByRole("button", { name: "Delete caption" }) as HTMLButtonElement).disabled).toBe(false);
    });
    fireEvent.change(screen.getByLabelText("Caption text"), { target: { value: "Manual caption" } });
    expect(api.sendCommands).not.toHaveBeenCalled();
    fireEvent.submit(screen.getByRole("form", { name: "Caption editor" }));
    await waitFor(() => expect(screen.getByText("1 cue")).toBeDefined());
    await waitForCaptionReady();
    fireEvent.keyDown(screen.getByRole("button", { name: "Delete caption" }), { key: "Delete" });
    fireEvent.keyDown(screen.getByRole("button", { name: "Split caption" }), { key: "s" });
    expect(api.sendCommands).toHaveBeenCalledOnce();
    fireEvent.change(screen.getByLabelText("Caption text"), { target: { value: "Edited caption" } });
    expect(screen.getByText("Editing caption")).toBeDefined();
    expect(project.captionCues[0]?.text).toBe("Manual caption");
    fireEvent.click(screen.getByRole("button", { name: "Close list" }));
    await screen.findByRole("button", { name: "Text & Subtitles" });
    fireEvent.click(screen.getByRole("button", { name: "Text & Subtitles" }));
    await waitFor(() => expect(project.captionCues[0]?.text).toBe("Edited caption"));
    await waitForCaptionReady();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.getByLabelText("Caption text")).toHaveProperty("value", "Manual caption"));
    await waitForCaptionReady();
    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    await waitFor(() => expect(screen.getByLabelText("Caption text")).toHaveProperty("value", "Edited caption"));
    await waitForCaptionReady();
    fireEvent.click(screen.getByRole("button", { name: "Delete caption" }));
    await waitFor(() => expect(screen.getByText("0 cues")).toBeDefined());
    await waitFor(() => expect((screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.getByText("1 cue")).toBeDefined());
    expect(project.tracks).toEqual(originalTracks);
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    expect(screen.getByText(/Captions are not included in the video unless Burn in captions is enabled/)).toBeDefined();
  });
  it("saves grouped crop fields through confirmed commands and Undo/Redo while preserving other clip edits", async () => {
    let project = structuredClone(response.project);
    project.assets = [{
      id: "crop-media", name: "Crop still", kind: "image", mediaMode: "reference", sourcePath: "C:\\still.png",
      contentHash: "fixture", durationFrames: 90, fps: null, width: 640, height: 360, hasAudio: false, proxyPath: null,
    }];
    project.tracks = [{ id: "crop-track", kind: "video", order: 0, muted: false, locked: false, clips: [{
      id: "crop-clip", assetId: "crop-media", timelineStart: 0, sourceIn: 0, sourceOut: 90, speed: 1, audioLinked: true,
      transform: { x: 0.6, y: 0.4, scale: 0.8, opacity: 0.7 },
      zoomRanges: [{ id: "zoom-1", version: 1, startPercent: 0, endPercent: 100, startScale: 1, endScale: 2,
        easing: "smoothstep", focus: { x: 0.5, y: 0.5 } }],
    }] }];
    const original = structuredClone(project.tracks[0]!.clips[0]!);
    project.tracks[0]!.clips.push({ ...original, id: "second-crop", timelineStart: 90 });
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      const applied = applyCommands(project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      project = applied.project;
      return { ok: true, data: { project, inverse: applied.inverse } };
    });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const timeline = view.container.querySelector(".tl-content")!;
    Object.defineProperty(timeline, "setPointerCapture", { configurable: true, value: vi.fn() });
    fireEvent.pointerDown(view.container.querySelector(".tl-clip")!, { button: 0, clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerCancel(timeline);
    fireEvent.click(screen.getByText("Crop", { selector: "summary" }));
    fireEvent.change(screen.getByLabelText("Crop left (%)"), { target: { value: "25" } });
    expect(api.sendCommands).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    const top = screen.getByLabelText("Crop top (%)");
    fireEvent.blur(screen.getByLabelText("Crop left (%)"), { relatedTarget: top });
    fireEvent.change(top, { target: { value: "12" } });
    expect(api.sendCommands).not.toHaveBeenCalled();
    fireEvent.keyDown(top, { key: "Enter" });
    await waitFor(() => expect(project.tracks[0]!.clips[0]!.crop?.left).toBe(0.25));
    expect(screen.getByRole("button", { name: "Play" })).toBeDefined();
    expect(vi.mocked(api.sendCommands).mock.calls[0]![1]).toEqual([{ type: "SetClipCrop", clipId: "crop-clip",
      crop: { left: 0.25, top: 0.12, right: 0, bottom: 0 } }]);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(project.tracks[0]!.clips[0]).toEqual(original));
    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    await waitFor(() => expect(project.tracks[0]!.clips[0]!.crop?.left).toBe(0.25));
    expect(project.tracks[0]!.clips[0]).toMatchObject(original);
    fireEvent.click(screen.getByRole("button", { name: "Reset crop" }));
    await waitFor(() => expect(project.tracks[0]!.clips[0]).toEqual(original));
    const switchClip = () => {
      fireEvent.pointerDown(view.container.querySelector('[data-clip-id="second-crop"]')!, { button: 0, clientX: 400, clientY: 10, pointerId: 2 });
      fireEvent.pointerCancel(timeline);
    };
    const left = screen.getByLabelText("Crop left (%)");
    fireEvent.change(left, { target: { value: "94" } });
    switchClip();
    expect(screen.getByRole("button", { name: "Export" })).toHaveProperty("disabled", true);
    expect(left).toHaveProperty("value", "94");
    expect(view.container.querySelector(".tl-clip.selected")?.getAttribute("data-clip-id")).toBe("crop-clip");
    fireEvent.change(left, { target: { value: "18" } });
    switchClip();
    await waitFor(() => expect(view.container.querySelector(".tl-clip.selected")?.getAttribute("data-clip-id")).toBe("second-crop"));
    expect(project.tracks[0]!.clips[0]!.crop?.left).toBe(0.18);
    expect(project.tracks[0]!.clips[1]!.crop).toBeUndefined();
  });
  it("changes canvas aspect through confirmed history and updates export dimensions", async () => {
    let project = structuredClone(response.project);
    project.assets = [{
      id: "aspect-media", name: "Still", kind: "image", mediaMode: "reference", sourcePath: "C:\\still.png",
      contentHash: "fixture", durationFrames: 90, fps: null, width: 640, height: 360, hasAudio: false, proxyPath: null,
    }];
    project.tracks = [{ id: "aspect-track", kind: "video", order: 0, muted: false, locked: false, clips: [{
      id: "aspect-clip", assetId: "aspect-media", timelineStart: 0, sourceIn: 0, sourceOut: 90, speed: 1, audioLinked: true,
    }] }];
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      const applied = applyCommands(project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      project = applied.project;
      return { ok: true, data: { project, inverse: applied.inverse } };
    });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const select = screen.getByRole("combobox", { name: "Canvas aspect ratio" }) as HTMLSelectElement;
    expect(select.value).toBe("16:9");
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    fireEvent.change(select, { target: { value: "9:16" } });
    await waitFor(() => expect(select.value).toBe("9:16"));
    expect(screen.getByRole("button", { name: "Play" })).toBeDefined();
    expect(project.settings).toMatchObject({ width: 360, height: 640 });
    expect(vi.mocked(api.sendCommands).mock.calls[0]![1]).toEqual([{ type: "SetProjectCanvas", width: 360, height: 640 }]);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(select.value).toBe("16:9"));
    expect(project.settings).toEqual(response.project.settings);
    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    await waitFor(() => expect(select.value).toBe("9:16"));
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    expect(screen.getByLabelText("Export settings summary").textContent).toContain("360 x 640");
  });

  it("keeps canvas aspect unchanged while pending, blocks duplicate changes, and disables it while closing", async () => {
    const pending = deferred<Awaited<ReturnType<typeof api.sendCommands>>>();
    vi.mocked(api.sendCommands).mockReturnValue(pending.promise);
    const view = render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const select = screen.getByRole("combobox", { name: "Canvas aspect ratio" }) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "1:1" } });
    expect(select.disabled).toBe(true);
    expect(select.value).toBe("16:9");
    fireEvent.change(select, { target: { value: "4:3" } });
    expect(api.sendCommands).toHaveBeenCalledTimes(1);
    await act(async () => pending.resolve({ ok: false, code: "INVALID_CANVAS_SIZE", message: "Invalid size.", outcome: "not-applied" }));
    expect(select.value).toBe("16:9");
    expect(screen.getByText("This canvas size is not supported")).toBeDefined();
    view.rerender(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} importEnabled={false} />);
    expect(select.disabled).toBe(true);
  });

  it("steps with arrows without saving and leaves form controls, splitters and modals alone", () => {
    const project: Project = { ...response.project, assets: [{
      id: "step-media", name: "Step fixture", kind: "image", mediaMode: "reference", sourcePath: "C:\\step.png",
      contentHash: "fixture", durationFrames: 90, fps: null, width: 64, height: 64, hasAudio: false, proxyPath: null,
    }], tracks: [{ id: "step-track", kind: "video", order: 0, muted: false, locked: false, clips: [{
      id: "step-clip", assetId: "step-media", timelineStart: 0, sourceIn: 0, sourceOut: 90, speed: 1, audioLinked: true,
    }] }] };
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const timecode = screen.getByLabelText("Playhead time");
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByRole("button", { name: "Play" })).toBeDefined();
    expect(timecode.textContent).toBe("00:00:00:01");
    fireEvent.keyDown(window, { key: "ArrowRight", repeat: true });
    expect(timecode.textContent).toBe("00:00:00:02");
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(timecode.textContent).toBe("00:00:00:01");
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Playback speed" }), { key: "ArrowRight" });
    fireEvent.keyDown(screen.getByRole("separator", { name: "Resize assets pane" }), { key: "ArrowRight" });
    expect(timecode.textContent).toBe("00:00:00:01");
    fireEvent.click(screen.getByRole("button", { name: "Help" }));
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(screen.getByRole("dialog", { name: "Help" }), { key: "ArrowLeft" });
    expect(timecode.textContent).toBe("00:00:00:01");
    fireEvent.click(screen.getByRole("button", { name: "Close help" }));
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(timecode.textContent).toBe("00:00:00:01");
    expect(api.sendCommands).not.toHaveBeenCalled();
  });

  it("preloads Recents during the launch minimum and skips it on returning Home", async () => {
    vi.useFakeTimers();
    const props = { config, onOpened: vi.fn() };
    vi.mocked(api.listRecent).mockResolvedValueOnce({ ok: true, data: { projects: [
      { folder: "C:\\Sample", name: "Sample", openedAt: "", exists: true },
    ] } });
    const view = render(<Landing {...props} health={null} />);
    await act(async () => vi.advanceTimersByTimeAsync(200));
    await act(async () => view.rerender(<Landing {...props} health={health} />));
    expect(api.listRecent).toHaveBeenCalledTimes(1);
    await act(async () => vi.advanceTimersByTimeAsync(599));
    expect(screen.getByRole("status").textContent).toContain("Preparing workspace");
    expect(screen.queryByRole("button", { name: /Sample/ })).toBeNull();
    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(screen.getByRole("button", { name: /Sample/ })).toBeDefined();
    expect(api.listRecent).toHaveBeenCalledTimes(1);
    view.unmount();
    await act(async () => render(<Landing {...props} health={health} />));
    expect(screen.getByRole("button", { name: "Create new project" })).toBeDefined();
    expect(screen.getByRole("main").classList.contains("startup-reveal")).toBe(false);
  });

  it("waits for slow health without adding a second delay", async () => {
    vi.useFakeTimers();
    const props = { config, onOpened: vi.fn() };
    const view = render(<Landing {...props} health={null} />);
    await act(async () => vi.advanceTimersByTimeAsync(1500));
    expect(screen.getByRole("status").textContent).toContain("Checking the editing engine");
    expect(api.listRecent).not.toHaveBeenCalled();
    vi.mocked(api.listRecent).mockResolvedValueOnce({ ok: true, data: { projects: [] } });
    await act(async () => view.rerender(<Landing {...props} health={health} />));
    expect(screen.getByRole("button", { name: "Create new project" })).toBeDefined();
  });

  it("bypasses the launch minimum on error and recovers without replaying it", async () => {
    vi.useFakeTimers();
    const props = { config, onOpened: vi.fn() };
    const view = render(<Landing {...props} health={null} />);
    expect(screen.getByRole("status").textContent).toContain("Checking the editing engine");
    expect(api.listRecent).not.toHaveBeenCalled();
    view.rerender(<Landing {...props} health={{ state: "error", message: "Offline" }} />);
    expect(screen.queryByText(/Checking the editing engine/)).toBeNull();
    expect(screen.getByText(/Engine: Offline/)).toBeDefined();
    expect(screen.getByRole("button", { name: "Create new project" }).hasAttribute("disabled")).toBe(true);
    expect(api.listRecent).not.toHaveBeenCalled();
    vi.mocked(api.listRecent).mockResolvedValueOnce({ ok: true, data: { projects: [] } });
    await act(async () => view.rerender(<Landing {...props} health={health} />));
    expect(screen.getByRole("button", { name: "Create new project" }).hasAttribute("disabled")).toBe(false);
    expect(api.listRecent).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Checking the editing engine/)).toBeNull();
  });

  it("navigates Settings by keyboard and preserves an unsaved size only within this dialog", async () => {
    const save = vi.fn();
    bridge({ getWindowPreference: async () => ({ mode: "remember", width: 1440, height: 900 }),
      setWindowPreference: save });
    await act(async () => render(<Landing config={config} health={health} onOpened={vi.fn()} />));
    const button = (name: string) => screen.getByRole("button", { name });
    fireEvent.click(button("Settings"));
    fireEvent.keyDown(button("Media"), { key: "End" });
    expect(document.activeElement).toBe(button("Developer"));
    fireEvent.keyDown(button("Developer"), { key: "ArrowUp" });
    expect(document.activeElement).toBe(button("Storage"));
    expect(await screen.findByText("C:\\Samples")).toBeDefined();
    fireEvent.keyDown(button("Storage"), { key: "ArrowUp" });
    expect(document.activeElement).toBe(button("Appearance"));
    fireEvent.change(await screen.findByLabelText("Startup window"), { target: { value: "custom" } });
    fireEvent.change(screen.getByLabelText("Width (px)"), { target: { value: "1010" } });
    fireEvent.keyDown(button("Appearance"), { key: "Home" });
    expect(document.activeElement).toBe(button("Media"));
    expect(screen.getByText(/Custom window size unsaved/)).toBeDefined();
    fireEvent.click(button("Appearance"));
    expect(screen.getByLabelText("Width (px)")).toHaveProperty("value", "1010");
    fireEvent.click(button("Close settings"));
    fireEvent.click(button("Settings"));
    fireEvent.click(button("Appearance"));
    expect(await screen.findByLabelText("Startup window")).toHaveProperty("value", "remember");
    expect(save).not.toHaveBeenCalled();
  });

  it("validates startup sizes, persists a custom window and restores the last saved mode on failure", async () => {
    const save = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    bridge({ getWindowPreference: async () => ({ mode: "remember", width: 1440, height: 900 }),
      setWindowPreference: save });
    await act(async () => render(<Landing config={config} health={health} onOpened={vi.fn()} />));
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    const mode = await screen.findByLabelText("Startup window") as HTMLSelectElement;
    const theme = screen.getByRole("combobox", { name: "Theme" });
    expect(within(theme).getAllByRole("option").map(option => option.textContent))
      .toEqual(["Ube Dark", "Ube Light", "Follow system"]);
    expect(within(screen.getByRole("group", { name: "Accent color" })).getAllByRole("button")).toHaveLength(6);
    expect(mode.value).toBe("remember");
    fireEvent.change(mode, { target: { value: "custom" } });
    const width = screen.getByLabelText("Width (px)");
    fireEvent.change(width, { target: { value: "599" } });
    const submit = screen.getByRole("button", { name: "Save custom size" });
    expect(submit.hasAttribute("disabled")).toBe(true);
    expect(save).not.toHaveBeenCalled();
    fireEvent.change(width, { target: { value: "1024" } });
    await act(async () => fireEvent.click(submit));
    expect(save).toHaveBeenCalledWith({ mode: "custom", width: 1024, height: 900 });
    expect(screen.getByText("Saved for the next launch.")).toBeDefined();
    await act(async () => fireEvent.change(mode, { target: { value: "automatic" } }));
    expect(mode.value).toBe("custom");
    expect(screen.getByRole("alert").textContent).toContain("Could not save");
  });

  it("opens Help from Projects even offline without starting project operations", () => {
    render(<Landing config={config} health={null} onOpened={vi.fn()} />);
    screen.getByRole("button", { name: "Help" }).focus();
    fireEvent.click(screen.getByRole("button", { name: "Help" }));
    expect(screen.getByRole("dialog", { name: "Help" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Close help" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Help" }));
    expect(api.openProject).not.toHaveBeenCalled();
    expect(api.sendCommands).not.toHaveBeenCalled();
  });

  it("opens editor Help without mutating the project and suppresses background edit/playback shortcuts", () => {
    const project: Project = { ...response.project, assets: [{
      id: "help-media", name: "Help fixture", kind: "image", mediaMode: "reference", sourcePath: "C:\\help.png",
      contentHash: "fixture", durationFrames: 900, fps: null, width: 64, height: 64, hasAudio: false, proxyPath: null,
    }], tracks: [{ id: "help-track", kind: "video", order: 0, muted: false, locked: false, clips: [{
      id: "help-clip", assetId: "help-media", timelineStart: 0, sourceIn: 0, sourceOut: 900, speed: 1, audioLinked: true,
    }] }] };
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    screen.getByRole("button", { name: "Help" }).focus();
    fireEvent.click(screen.getByRole("button", { name: "Help" }));
    const dialog = screen.getByRole("dialog", { name: "Help" });
    for (const key of [" ", "s", "Delete", "z"]) {
      fireEvent.keyDown(dialog, { key, ctrlKey: key === "z" });
      fireEvent.keyDown(window, { key, ctrlKey: key === "z" });
    }
    expect(api.sendCommands).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Pause" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Close help" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeDefined();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Help" }));
  });

  it("explains a confirmed rejection without locking editing, checking an absent receipt or recording a known error", async () => {
    vi.mocked(api.sendCommands).mockResolvedValue({ ok: false, code: "INVALID_REQUEST",
      message: "Invalid command list.", outcome: "not-applied" });
    render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Add track" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Visual" }));
    await screen.findByText("The editor could not send this edit");
    expect(screen.getByRole("alert").textContent).toContain("Restart the app");
    expect(screen.getByRole("alert").textContent).toContain("The edit was not applied");
    expect(screen.queryByRole("button", { name: "Check whether edit saved" })).toBeNull();
    expect(screen.getByRole("button", { name: "← Projects" }).hasAttribute("disabled")).toBe(false);
    expect(api.getCommandOperation).not.toHaveBeenCalled();
    expect(api.recordUnknownEditError).not.toHaveBeenCalled();
    expect(screen.getByText("Autosaved")).toBeDefined();
  });

  it("records only sanitized unknown context and shows a persistent local development follow-up report", async () => {
    const diagnosticId = "00000000-0000-4000-8000-000000000022";
    const followUpId = "00000000-0000-4000-8000-000000000033";
    const occurrenceId = "00000000-0000-4000-8000-000000000044";
    vi.mocked(api.sendCommands).mockResolvedValue({ ok: false, code: "NEW_ENGINE_CASE",
      message: "Private C:\\Personal\\secret.mp4", outcome: "not-applied", diagnosticId });
    vi.mocked(api.getUnknownEditErrors).mockResolvedValue({ ok: true, data: { records: [{
      code: "NEW_ENGINE_CASE", stage: "submit", outcome: "not-applied", operation: "track-edit", diagnosticId,
      appVersion: "0.1.0", count: 3, fingerprint: "NEW_ENGINE_CASE:submit:not-applied:track-edit",
      firstSeen: "2026-11-03T11:00:00.000Z", lastSeen: "2026-11-03T11:00:00.000Z", task: "pending-catalog-update",
      followUpId, occurrences: [{ occurrenceId, seenAt: "2026-11-03T11:00:00.000Z", appVersion: "0.1.0", diagnosticId }],
    }], capacityReached: false } });
    render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Developer tools" })).toBeNull();
    expect(api.getUnknownEditErrors).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Add track" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Visual" }));
    await screen.findByText("This edit could not be applied");
    expect(api.recordUnknownEditError).toHaveBeenCalledExactlyOnceWith(config, {
      code: "NEW_ENGINE_CASE", stage: "submit", outcome: "not-applied", operation: "track-edit", diagnosticId,
    });
    expect(JSON.stringify(vi.mocked(api.recordUnknownEditError).mock.calls)).not.toContain("secret.mp4");
    expect(screen.queryByRole("button", { name: "Developer tools" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Help" }));
    fireEvent.click(screen.getByRole("tab", { name: "Errors & troubleshooting" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show developer tools" }));
    fireEvent.click(screen.getByRole("button", { name: "Close help" }));
    fireEvent.click(screen.getByRole("button", { name: "Developer tools" }));
    fireEvent.click(screen.getByRole("tab", { name: "Follow-ups" }));
    fireEvent.click(screen.getByRole("button", { name: "Load local follow-ups" }));
    const task = await screen.findByText(/Pending: investigate NEW_ENGINE_CASE/);
    fireEvent.click(task);
    expect(screen.getByText(followUpId)).toBeDefined();
    expect(screen.getByText(occurrenceId)).toBeDefined();
    expect(screen.getByText(/Showing 1 of 3 occurrences/)).toBeDefined();
    expect(screen.getByText(/No missing events have been reconstructed/)).toBeDefined();
    const report = screen.getByRole("textbox", { name: "Development task report (select and copy)" }) as HTMLTextAreaElement;
    expect(report.value).toContain("pending-catalog-update");
    expect(JSON.parse(report.value)).toMatchObject({ followUpId, occurrences: [{ occurrenceId, diagnosticId }] });
    expect(report.value).not.toContain("Personal");
    fireEvent.click(screen.getByRole("button", { name: "Help" }));
    fireEvent.click(screen.getByRole("tab", { name: "Errors & troubleshooting" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show developer tools" }));
    fireEvent.click(screen.getByRole("button", { name: "Close help" }));
    expect(screen.queryByRole("button", { name: "Developer tools" })).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("This edit could not be applied");
  });

  it("shows unknown-error recording failures without unlocking an unconfirmed edit or claiming it was recorded", async () => {
    vi.mocked(api.sendCommands).mockResolvedValue({ ok: false, code: "UNREACHABLE", message: "Offline." });
    vi.mocked(api.getCommandOperation).mockImplementation(async (_config, attemptId) => ({ ok: true, data: {
      state: "unknown", attemptId,
      error: { code: "NEW_ENGINE_CASE", message: "Not recorded." },
    } }));
    vi.mocked(api.recordUnknownEditError).mockResolvedValue({ ok: false, code: "ERROR_INBOX_FULL", message: "Full." });
    render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Add track" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Visual" }));
    await screen.findByText(/This unknown error could not be recorded for development/, { selector: "p.error" });
    expect(screen.getByRole("button", { name: "← Projects" }).hasAttribute("disabled")).toBe(true);
    expect(screen.queryByRole("button", { name: "Retry edit" })).toBeNull();
    expect(api.sendCommands).toHaveBeenCalledOnce();
  });

  it("keeps a different-project result and failed review load locked without adopting it or resending", async () => {
    vi.mocked(api.sendCommands).mockResolvedValue({ ok: false, code: "REQUEST_TIMEOUT", message: "Timed out." });
    vi.mocked(api.getCommandOperation).mockImplementation(async (_config, attemptId) => ({ ok: true, data: {
      state: "done", attemptId,
      response: { project: { ...response.project, id: "another" }, inverse: [] },
    } }));
    vi.mocked(api.getProject).mockResolvedValueOnce({ ok: false, code: "UNREACHABLE", message: "Offline." })
      .mockResolvedValueOnce({ ok: true, data: { ...response, folder: "C:\\Another" } });
    render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Add track" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Visual" }));
    await screen.findByText("A different project may now be open");
    fireEvent.click(screen.getByRole("button", { name: "Load saved project for review" }));
    await screen.findByText("The editor lost contact with the editing engine");
    fireEvent.click(screen.getByRole("button", { name: "Load saved project for review" }));
    await screen.findByText("A different project may now be open");
    expect(screen.queryByRole("button", { name: "I reviewed my last edit - continue editing" })).toBeNull();
    expect(screen.getByRole("button", { name: "← Projects" }).hasAttribute("disabled")).toBe(true);
    expect(api.sendCommands).toHaveBeenCalledOnce();
  });

  it("edits selected clip properties with autosave history, reset, speed and persistent resizing beside the assistant", async () => {
    let project: Project = { ...structuredClone(response.project), assets: [{
      id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
      contentHash: "fixture", durationFrames: 300, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: false, proxyPath: null,
    }], tracks: [{ id: "track", kind: "video", order: 0, muted: false, locked: false, clips: [
      { id: "c", assetId: "a", timelineStart: 0, sourceIn: 0, sourceOut: 90, speed: 1, audioLinked: true },
    ] }] };
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      const applied = applyCommands(project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      project = applied.project;
      return { ok: true, data: { project, inverse: applied.inverse } };
    });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const pane = screen.getByRole("region", { name: "Clip properties" });
    expect(within(pane).getByText(/Select a timeline clip/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Hide assistant" }));
    expect(pane).toBeDefined();
    const separator = screen.getByRole("separator", { name: "Resize properties pane" });
    fireEvent.keyDown(separator, { key: "ArrowLeft" });
    expect(JSON.parse(localStorage.getItem("ve.layout.v1")!).propertiesWidth).toBe(290);
    fireEvent.click(screen.getByRole("button", { name: "Show assistant" }));
    expect(screen.getByRole("region", { name: "AI Assistant" })).toBeDefined();
    expect(view.container.querySelector(".upper")!.children[4]).toBe(pane.closest("#workspace-Properties"));
    expect(screen.getByRole("region", { name: "Clip properties" })).toBe(pane);
    Object.defineProperty(HTMLElement.prototype, "setPointerCapture", { configurable: true, value: () => undefined });
    try {
      const event = new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 180 });
      Object.defineProperty(event, "pointerId", { value: 1 });
      fireEvent(view.container.querySelector('[data-clip-id="c"]')!, event);
      fireEvent.click(within(pane).getByText("Appearance", { selector: "summary" }));
      fireEvent.change(within(pane).getByRole("spinbutton", { name: "Zoom (%)" }), { target: { value: "150" } });
      fireEvent.submit(within(pane).getByRole("form", { name: "Clip appearance" }));
      await waitFor(() => expect(project.tracks[0]!.clips[0]!.transform?.scale).toBe(1.5));
      await waitFor(() => expect(screen.getByRole("button", { name: "Undo" }).hasAttribute("disabled")).toBe(false));
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
      await waitFor(() => expect(project.tracks[0]!.clips[0]!.transform).toBeUndefined());
      await waitFor(() => expect(screen.getByRole("button", { name: "Redo" }).hasAttribute("disabled")).toBe(false));
      fireEvent.click(screen.getByRole("button", { name: "Redo" }));
      await waitFor(() => expect(project.tracks[0]!.clips[0]!.transform?.scale).toBe(1.5));
      await waitFor(() => expect(pane.querySelector("fieldset")?.disabled).toBe(false));
      fireEvent.click(within(pane).getByText("Appearance", { selector: "summary" }));
      fireEvent.click(within(pane).getByRole("button", { name: "Reset appearance" }));
      await waitFor(() => expect(project.tracks[0]!.clips[0]!.transform).toBeUndefined());
      await waitFor(() => expect(pane.querySelector("fieldset")?.disabled).toBe(false));
      fireEvent.change(within(pane).getByRole("spinbutton", { name: "Clip speed (x)" }), { target: { value: "2" } });
      fireEvent.submit(within(pane).getByRole("form", { name: "Clip speed" }));
      await waitFor(() => expect(project.tracks[0]!.clips[0]!.speed).toBe(2));
      await waitFor(() => expect(screen.getByRole("button", { name: "Undo" }).hasAttribute("disabled")).toBe(false));
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
      await waitFor(() => expect(project.tracks[0]!.clips[0]!.speed).toBe(1));
      await waitFor(() => expect(screen.getByRole("button", { name: "Redo" }).hasAttribute("disabled")).toBe(false));
      fireEvent.click(screen.getByRole("button", { name: "Redo" }));
      await waitFor(() => expect(project.tracks[0]!.clips[0]!.speed).toBe(2));
      await waitFor(() => expect(pane.querySelector("fieldset")?.disabled).toBe(false));
      fireEvent.click(within(pane).getByText("Animations", { selector: "summary" }));
      fireEvent.change(within(pane).getByRole("combobox", { name: "Entrance animation" }), { target: { value: "entrance.zoom" } });
      fireEvent.change(within(pane).getByRole("combobox", { name: "Exit animation" }), { target: { value: "exit.fade" } });
      fireEvent.submit(within(pane).getByRole("form", { name: "Clip animations" }));
      await waitFor(() => expect(project.tracks[0]!.clips[0]!.animations).toEqual({
        entrance: { id: "entrance.zoom", version: 2, scalePercent: 0, durationPercent: 33.333333 },
        exit: { id: "exit.fade", version: 1, durationPercent: 33 },
      }));
      await waitFor(() => expect(screen.getByRole("button", { name: "Undo" }).hasAttribute("disabled")).toBe(false));
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
      await waitFor(() => expect(project.tracks[0]!.clips[0]!.animations).toBeUndefined());
      await waitFor(() => expect(screen.getByRole("button", { name: "Redo" }).hasAttribute("disabled")).toBe(false));
      fireEvent.click(screen.getByRole("button", { name: "Redo" }));
      await waitFor(() => expect(project.tracks[0]!.clips[0]!.animations?.exit?.id).toBe("exit.fade"));
      await waitFor(() => expect(pane.querySelector("fieldset")?.disabled).toBe(false));
      fireEvent.click(screen.getByRole("button", { name: "Lock track" }));
      await waitFor(() => expect(within(pane).getByText(/Unlock this track/)).toBeDefined());
      expect(pane.querySelector("fieldset")?.disabled).toBe(true);
    } finally { delete (HTMLElement.prototype as Partial<HTMLElement>).setPointerCapture; }
  });

  it("requests optimization for the current asset/project only on demand and prevents duplicate clicks", async () => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
      contentHash: "hash", durationFrames: 10800 * 30, fps: { num: 30, den: 1 }, width: 3840, height: 2160,
      hasAudio: false, proxyPath: null }];
    const pending = deferred<Awaited<ReturnType<typeof api.updatePreviewJob>>>();
    vi.mocked(api.updatePreviewJob).mockReturnValue(pending.promise);
    vi.mocked(api.getProject).mockResolvedValue({ ok: true, data: { ...response, project } });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    expect(api.updatePreviewJob).not.toHaveBeenCalled();
    fireEvent.contextMenu(screen.getByRole("listitem", { name: "Video" }));
    const prepare = screen.getByRole("menuitem", { name: "Prepare optimized preview" });
    fireEvent.click(prepare);
    fireEvent.click(prepare);
    expect(api.updatePreviewJob).toHaveBeenCalledExactlyOnceWith(config, {
      assetId: "a", action: "prepare", expectedProject: { id: project.id, folder: response.folder },
    });
    expect(screen.getByText(/Updating preview preparation/)).toBeDefined();
    await act(async () => pending.resolve({ ok: false, code: "REQUEST_TIMEOUT", message: "Timed out." }));
    expect(screen.getByRole("alert").textContent).toContain("Refresh preview status before");
    expect(api.updatePreviewJob).toHaveBeenCalledOnce();
    expect(api.getProject).toHaveBeenCalledWith(config);
  });

  it("explains disabled controls while a normal edit is saving without presenting it as an error", async () => {
    const result = deferred<Awaited<ReturnType<typeof api.sendCommands>>>();
    vi.mocked(api.sendCommands).mockReturnValue(result.promise);
    render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Add track" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Visual" }));
    expect(screen.getByText(/Saving your edit\./).closest('[role="status"]')?.className).toBe("muted");
    expect(screen.queryByText(/Command outcome is unresolved/)).toBeNull();
    expect(screen.getByText("Resolve the pending edit using the recovery controls before importing or changing assets.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Undo" }).dataset.hint).toBe("Resolve the pending edit before using Undo");
    expect(screen.getByRole("button", { name: "Add track" }).hasAttribute("disabled")).toBe(true);
    const applied = applyCommands(response.project, vi.mocked(api.sendCommands).mock.calls[0]![1]);
    if (!applied.ok) throw new Error(applied.error.message);
    await act(async () => result.resolve({ ok: true, data: { project: applied.project, inverse: applied.inverse } }));
    expect(screen.queryByText(/Saving your edit\./)).toBeNull();
    expect(screen.queryByText("Resolve the pending edit using the recovery controls before importing or changing assets.")).toBeNull();
    expect(screen.getByRole("button", { name: "Undo" }).hasAttribute("disabled")).toBe(false);
  });

  it("keeps uncertain preview requests gated through failed status refresh without locking timeline edits", async () => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
      contentHash: "hash", durationFrames: 60, fps: { num: 30, den: 1 }, width: 640, height: 360,
      hasAudio: false, proxyPath: null }];
    vi.mocked(api.updatePreviewJob).mockResolvedValueOnce({ ok: false, code: "REQUEST_TIMEOUT", message: "Timed out." });
    vi.mocked(api.getProject).mockResolvedValue({ ok: true, data: { ...response, project } });
    proxyHook.refresh.mockResolvedValueOnce(false).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.contextMenu(screen.getByRole("listitem", { name: "Video" }));
    await act(async () => fireEvent.click(screen.getByRole("menuitem", { name: "Prepare optimized preview" })));
    expect(screen.getByRole("alert").textContent).toContain("preview job's result is unconfirmed");
    fireEvent.contextMenu(screen.getByRole("listitem", { name: "Video" }));
    const prepare = screen.getByRole("menuitem", { name: "Prepare optimized preview" });
    expect(prepare.hasAttribute("disabled")).toBe(true);
    fireEvent.click(prepare);
    expect(api.updatePreviewJob).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Add track" }).hasAttribute("disabled")).toBe(false);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Refresh preview status" })));
    expect(screen.getByRole("menuitem", { name: "Prepare optimized preview" }).hasAttribute("disabled")).toBe(true);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Refresh preview status" })));
    expect(screen.getByRole("menuitem", { name: "Prepare optimized preview" }).hasAttribute("disabled")).toBe(false);
    expect(screen.queryByText(/New preview preparation and cancellation requests are paused/)).toBeNull();
    expect(api.updatePreviewJob).toHaveBeenCalledOnce();
    expect(api.recordUnknownEditError).not.toHaveBeenCalled();
  });

  it("renames and locks tracks through confirmed history with Undo and Redo", async () => {
    let project: Project = { ...response.project, tracks: [{
      id: "track", kind: "video" as const, order: 0, muted: false, locked: false, clips: [],
    }] };
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      const applied = applyCommands(project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      project = applied.project;
      return { ok: true, data: { project, inverse: applied.inverse } };
    });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Select video track 1" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Track name" }), { target: { value: "B-roll" } });
    fireEvent.click(screen.getByRole("button", { name: "Rename track" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Select video track 1" }).textContent).toBe("B-roll"));
    fireEvent.click(screen.getByRole("button", { name: "Lock track" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Unlock track" })).toBeDefined());
    expect(project.tracks[0]).toMatchObject({ name: "B-roll", locked: true });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Lock track" })).toBeDefined());
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Select video track 1" }).textContent).toBe("Video 1"));
    expect(project.tracks[0]).not.toHaveProperty("name");
    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Select video track 1" }).textContent).toBe("B-roll"));
    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Unlock track" })).toBeDefined());
    expect(project.tracks[0]).toMatchObject({ name: "B-roll", locked: true });
  });

  it("shows backup recovery persistently and only marks the recovered project saved after a confirmed edit", async () => {
    const result = deferred<Awaited<ReturnType<typeof api.sendCommands>>>();
    vi.mocked(api.sendCommands).mockReturnValue(result.promise);
    render(<Editor config={config} project={response.project} folder={response.folder}
      recoveredFromBackup health={health} onClose={vi.fn()} />);
    expect(screen.getByText("Backup loaded")).toBeDefined();
    expect(screen.getByText(/has not been saved to the main file yet/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Add track" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Visual" }));
    expect(screen.getByText("Saving…")).toBeDefined();
    expect(screen.queryByText("Autosaved")).toBeNull();
    const commands = vi.mocked(api.sendCommands).mock.calls[0]![1];
    const applied = applyCommands(response.project, commands);
    if (!applied.ok) throw new Error(applied.error.message);
    await act(async () => result.resolve({ ok: true, data: { project: applied.project, inverse: applied.inverse } }));
    expect(screen.getByText("Autosaved")).toBeDefined();
    expect(screen.getByText("Recovered from backup")).toBeDefined();
    expect(screen.getByText(/has now been autosaved to the main file/)).toBeDefined();
  });

  it("offers a single explicit retry for a confirmed failed save and records only the successful edit for Undo", async () => {
    vi.mocked(api.sendCommands).mockResolvedValueOnce({ ok: false, code: "SAVE_FAILED", message: "Disk full." });
    vi.mocked(api.getCommandOperation).mockImplementationOnce(async (_config, attemptId) => ({ ok: true, data: {
      state: "failed", attemptId,
      error: { code: "SAVE_FAILED", message: "Disk full." },
    } }));
    vi.mocked(api.sendCommands).mockImplementationOnce(async (_config, commands) => {
      const applied = applyCommands(response.project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      return { ok: true, data: { project: applied.project, inverse: applied.inverse } };
    });
    render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Add track" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Visual" }));
    await waitFor(() => expect(screen.getByText("Save failed")).toBeDefined());
    expect(screen.getByRole("alert").textContent).toContain("The edit was not applied");
    expect(screen.getByRole("button", { name: "Undo" }).hasAttribute("disabled")).toBe(true);
    expect(api.sendCommands).toHaveBeenCalledOnce();
    const retry = await screen.findByRole("button", { name: "Retry edit" });
    fireEvent.click(retry);
    fireEvent.click(retry);
    await waitFor(() => expect(screen.getByText("Autosaved")).toBeDefined());
    expect(api.sendCommands).toHaveBeenCalledTimes(2);
    expect(vi.mocked(api.sendCommands).mock.calls[1]![1]).toEqual(vi.mocked(api.sendCommands).mock.calls[0]![1]);
    expect(vi.mocked(api.sendCommands).mock.calls[1]![3]).not.toBe(vi.mocked(api.sendCommands).mock.calls[0]![3]);
    expect(screen.queryByRole("button", { name: "Retry edit" })).toBeNull();
    expect(screen.getByRole("button", { name: "Undo" }).hasAttribute("disabled")).toBe(false);
  });

  it("keeps an unknown save unconfirmed without offering a mutation retry", async () => {
    vi.mocked(api.sendCommands).mockResolvedValue({ ok: false, code: "REQUEST_TIMEOUT", message: "Timed out." });
    vi.mocked(api.getCommandOperation).mockResolvedValue({ ok: false, code: "UNREACHABLE", message: "Offline." });
    render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Add track" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Visual" }));
    await waitFor(() => expect(screen.getByText("Save unconfirmed")).toBeDefined());
    expect(screen.queryByText("Save failed")).toBeNull();
    expect(screen.queryByRole("button", { name: "Retry edit" })).toBeNull();
    expect(screen.getByRole("button", { name: "← Projects" }).hasAttribute("disabled")).toBe(true);
    expect(api.sendCommands).toHaveBeenCalledOnce();
  });

  it.each(["SAVE_FAILED", "SAVE_CLEANUP_FAILED"])("offers retry only after a later status check confirms %s", async (code) => {
    vi.mocked(api.sendCommands).mockResolvedValue({ ok: false, code: "REQUEST_TIMEOUT", message: "Timed out." });
    vi.mocked(api.getCommandOperation).mockResolvedValueOnce({ ok: false, code: "UNREACHABLE", message: "Offline." })
      .mockImplementationOnce(async (_config, attemptId) => ({ ok: true, data: { state: "failed",
        attemptId, error: { code, message: "Could not write project." } } }));
    render(<Editor config={config} project={response.project} folder={response.folder}
      recoveredFromBackup health={health} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Add track" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Visual" }));
    await waitFor(() => expect(screen.getByText("Save unconfirmed")).toBeDefined());
    expect(screen.queryByRole("button", { name: "Retry edit" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Check whether edit saved" }));
    await waitFor(() => expect(screen.getByText("Save failed")).toBeDefined());
    expect(screen.getByRole("button", { name: "Retry edit" })).toBeDefined();
    expect(screen.getByText(/has not been saved to the main file yet/)).toBeDefined();
    expect(api.sendCommands).toHaveBeenCalledOnce();
    expect(vi.mocked(api.getCommandOperation).mock.calls[0]![1])
      .toBe(vi.mocked(api.getCommandOperation).mock.calls[1]![1]);
  });

  it("does not label a rejected edit as a failed save", async () => {
    vi.mocked(api.sendCommands).mockResolvedValue({ ok: false, code: "NOT_FOUND", message: "Track missing." });
    vi.mocked(api.getCommandOperation).mockImplementation(async (_config, attemptId) => ({ ok: true, data: {
      state: "failed", attemptId,
      error: { code: "NOT_FOUND", message: "Track missing." },
    } }));
    render(<Editor config={config} project={response.project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Add track" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Visual" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("The edit was not applied"));
    expect(screen.getByText("Autosaved")).toBeDefined();
    expect(screen.queryByText("Save failed")).toBeNull();
    expect(screen.queryByRole("button", { name: "Retry edit" })).toBeNull();
  });

  it("relinks offline media through confirmed commands and refreshes offline status", async () => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Missing\\Video.mp4",
      contentHash: "hash", durationFrames: 120, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: false, proxyPath: null }];
    const warning = { code: "PROJECT_PREPARATION_FAILED",
      message: "The relink was saved, but background media reconciliation failed. Diagnostic ID: 00000000-0000-4000-8000-000000000022" };
    let relinked = false;
    vi.mocked(api.getMediaStatus).mockImplementation(async () => ({
      ok: true, data: { projectId: project.id, offline: relinked ? [] : [
        { assetId: "a", name: "Video", path: project.assets[0]!.sourcePath },
      ] },
    }));
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      expect(commands).toEqual([{ type: "RelinkAsset", assetId: "a", sourcePath: "C:\\Relocated\\Video.mp4" }]);
      const result = applyCommands(project, commands);
      if (!result.ok) throw new Error(result.error.message);
      relinked = true;
      return { ok: true, data: { project: result.project, inverse: result.inverse, warnings: [warning] } };
    });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("Offline")).toBeDefined());
    fireEvent.contextMenu(screen.getByRole("listitem", { name: "Video" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Relink Video" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Replacement path for Video" }), {
      target: { value: "C:\\Relocated\\Video.mp4" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Relink Video" }));
    await waitFor(() => expect(screen.queryByText("Offline")).toBeNull());
    expect(screen.getByText(warning.message, { exact: false })).toBeDefined();
    expect(api.sendCommands).toHaveBeenCalledOnce();
    expect(api.getMediaStatus).toHaveBeenCalledTimes(3);
  });

  it.each(["button", "drag"] as const)("adds an asset at the requested position and track via %s", async (method) => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
      contentHash: "hash", durationFrames: 120, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: false, proxyPath: null }];
    project.tracks = [
      { id: "base", kind: "video", order: 0, muted: false, locked: false, clips: [
        { id: "existing", assetId: "a", timelineStart: 0, sourceIn: 0, sourceOut: 120, speed: 1, audioLinked: true },
      ] },
      { id: "overlay", kind: "overlay", order: 1, muted: false, locked: false, clips: [
        { id: "neighbor", assetId: "a", timelineStart: 20, sourceIn: 10, sourceOut: 110, speed: 1, audioLinked: true },
      ] },
    ];
    let edited = project;
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      const result = applyCommands(edited, commands);
      if (!result.ok) throw new Error(result.error.message);
      edited = result.project;
      return { ok: true, data: { project: edited, inverse: result.inverse } };
    });
    Object.defineProperty(HTMLElement.prototype, "setPointerCapture", { configurable: true, value: () => undefined });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const content = document.querySelector(".tl-content")!;
    fireEvent(content, new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 220 }));
    fireEvent(content, new MouseEvent("pointerup", { bubbles: true, button: 0, clientX: 220 }));
    if (method === "button") {
      fireEvent.click(screen.getByRole("button", { name: "Select overlay track 1" }));
      fireEvent.click(addAssetAction());
    } else {
      fireEvent.click(screen.getByRole("button", { name: "Select video track 2" }));
      const dataTransfer = { types: [ASSET_DRAG_TYPE], getData: () => "a" };
      const event = new MouseEvent("drop", { bubbles: true, cancelable: true, clientX: 280 });
      Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
      fireEvent(document.querySelector('[data-track-id="overlay"]')!, event);
    }
    await waitFor(() => expect(api.sendCommands).toHaveBeenCalledOnce());
    const expectedFrame = pxToFrame((method === "button" ? 220 : 280) - 160, { num: 30, den: 1 }, DEFAULT_ZOOM);
    expect(vi.mocked(api.sendCommands).mock.calls[0]![1]).toMatchObject([{
      type: "AddClip", trackId: "overlay", clip: { timelineStart: expectedFrame }, ripple: true,
    }]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Undo" }).hasAttribute("disabled")).toBe(false));
    expect(edited.tracks[1]!.clips.find((clip) => clip.id === "neighbor")).toMatchObject({
      timelineStart: expectedFrame + 120, sourceIn: 10, sourceOut: 110,
    });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Redo" }).hasAttribute("disabled")).toBe(false));
    expect(edited).toEqual(project);
  });

  it("refreshes and retries asset placement when a stale track order is rejected", async () => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
      contentHash: "hash", durationFrames: 60, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: false, proxyPath: null }];
    project.tracks = [{ id: "audio", kind: "audio", order: 0, muted: false, locked: false, clips: [] }];
    const authoritative = {
      ...project,
      tracks: [...project.tracks, { id: "visual", kind: "video" as const, order: 1, muted: false, locked: false, clips: [] }],
    };
    vi.mocked(api.getProject).mockResolvedValue({
      ok: true, data: { folder: response.folder, recoveredFromBackup: false, project: authoritative },
    });
    vi.mocked(api.getCommandOperation).mockImplementation(async (_config, attemptId) => ({
      ok: true, data: {
        state: "failed",
        attemptId,
        error: { code: "DUPLICATE_ORDER", message: "Track order 1 is already in use." },
      },
    }));
    vi.mocked(api.sendCommands)
      .mockResolvedValueOnce({ ok: false, code: "COMMAND_FAILED", message: "Track order collision." })
      .mockImplementationOnce(async (_config, commands) => {
        expect(commands[0]).toMatchObject({ type: "AddTrack", track: { order: 2 } });
        const addTrack = commands.find((command) => command.type === "AddTrack");
        const addClip = commands.find((command) => command.type === "AddClip");
        if (addTrack?.type !== "AddTrack" || addClip?.type !== "AddClip") throw new Error("Expected track and clip additions.");
        const addedTrack = { ...addTrack.track, clips: [addClip.clip] };
        const updated = { ...authoritative, tracks: [...authoritative.tracks, addedTrack] };
        return {
          ok: true,
          data: {
            project: updated,
            inverse: [
              { type: "RemoveClip", clipId: addClip.clip.id },
              { type: "RemoveTrack", trackId: addTrack.track.id },
            ],
          },
        };
      });

    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(addAssetAction());
    await waitFor(() => expect(api.sendCommands).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole("button", { name: "Undo" }).hasAttribute("disabled")).toBe(false));
    expect(api.getProject).toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("undoes and redoes confirmed editor commands through engine inverses", async () => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
      contentHash: "hash", durationFrames: 60, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: false, proxyPath: null }];
    const track = { id: "track", kind: "video" as const, order: 0, muted: false, locked: false, clips: [] };
    project.tracks = [track];
    let edited = project;
    let addedClip: (typeof project.tracks)[number]["clips"][number] | undefined;
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      const command = commands[0]!;
      if (command.type === "AddClip") {
        addedClip = command.clip;
        edited = { ...project, tracks: [{ ...track, clips: [command.clip] }] };
        return { ok: true, data: { project: edited, inverse: [{ type: "RemoveClip", clipId: command.clip.id }] } };
      }
      if (command.type === "RemoveClip" && addedClip) {
        edited = project;
        return { ok: true, data: { project: edited, inverse: [{ type: "AddClip", trackId: track.id, clip: addedClip }] } };
      }
      throw new Error(`Unexpected history command: ${command.type}`);
    });

    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const undoButton = screen.getByRole("button", { name: "Undo" });
    const redoButton = screen.getByRole("button", { name: "Redo" });
    expect(undoButton.hasAttribute("disabled")).toBe(true);
    expect(redoButton.hasAttribute("disabled")).toBe(true);

    fireEvent.click(addAssetAction());
    await waitFor(() => expect(undoButton.hasAttribute("disabled")).toBe(false));
    fireEvent.click(undoButton);
    await waitFor(() => expect(redoButton.hasAttribute("disabled")).toBe(false));
    expect(api.sendCommands).toHaveBeenCalledTimes(2);
    expect(vi.mocked(api.sendCommands).mock.calls[1]![1]).toEqual([{ type: "RemoveClip", clipId: addedClip?.id }]);

    fireEvent.click(redoButton);
    await waitFor(() => expect(undoButton.hasAttribute("disabled")).toBe(false));
    expect(api.sendCommands).toHaveBeenCalledTimes(3);
    expect(vi.mocked(api.sendCommands).mock.calls[2]![1]).toEqual([
      { type: "AddClip", trackId: track.id, clip: addedClip },
    ]);
  });

  it("retains engine error codes and diagnostic IDs in actual editor command feedback", async () => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Fixture video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Synthetic.mp4",
      contentHash: "synthetic", durationFrames: 60, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: false, proxyPath: null }];
    const diagnosticId = "00000000-0000-4000-8000-000000000001";
    vi.mocked(api.sendCommands).mockResolvedValue({ ok: false, code: "ENGINE_UNEXPECTED_ERROR",
      message: `Check status before retrying. Diagnostic ID: ${diagnosticId}` });
    vi.mocked(api.getCommandOperation).mockImplementation(async (_config, attemptId) => ({
      ok: true, data: {
        state: "failed",
        attemptId,
        error: { code: "ENGINE_UNEXPECTED_ERROR", message: "Check status before retrying.", diagnosticId },
      },
    }));
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const addAction = addAssetAction("Fixture video");
    await act(async () => fireEvent.click(addAction));
    expect(screen.getByRole("alert").textContent).toContain("This edit could not be applied");
    expect(screen.getByRole("alert").textContent).toContain(`Diagnostic ID: ${diagnosticId}`);
    const selection = window.getSelection()!;
    selection.selectAllChildren(screen.getByRole("alert").querySelector("strong")!);
    expect(fireEvent.keyDown(document.body, { key: "c", ctrlKey: true })).toBe(true);
    selection.removeAllRanges();
    expect(fireEvent.keyDown(document.body, { key: "c", ctrlKey: true })).toBe(false);
    expect(api.sendCommands).toHaveBeenCalledTimes(1);
  });

  it("reconciles an ambiguous edit without resubmitting and unlocks only after confirmed completion", async () => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
      contentHash: "hash", durationFrames: 60, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: false, proxyPath: null }];
    const committed = structuredClone(project);
    committed.tracks = [{ id: "t", kind: "video", order: 0, muted: false, locked: false, clips: [
      { id: "c", assetId: "a", timelineStart: 0, sourceIn: 0, sourceOut: 60, speed: 1, audioLinked: true },
    ] }];
    vi.mocked(api.sendCommands).mockResolvedValue({ ok: false, code: "REQUEST_TIMEOUT", message: "Timed out." });
    const warning = { code: "PROJECT_PREPARATION_FAILED",
      message: "A background preparation warning was reported for this committed edit. Diagnostic ID: 00000000-0000-4000-8000-000000000023" };
    vi.mocked(api.getCommandOperation).mockImplementation(async (_config, attemptId) => ({
      ok: true, data: { state: "done", attemptId, response: { project: committed, inverse: [], warnings: [warning] } },
    }));
    vi.mocked(api.getCommandOperation).mockImplementationOnce(async (_config, attemptId) => ({ ok: true, data: {
      state: "pending", attemptId,
    } }));
    const onClose = vi.fn();
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={onClose} />);
    fireEvent.click(addAssetAction());

    await waitFor(() => expect(screen.getByRole("button", { name: "Check whether edit saved" })).toBeDefined());
    await waitFor(() => expect(api.getCommandOperation).toHaveBeenCalledOnce());
    expect(addAssetAction().hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "← Projects" }).hasAttribute("disabled")).toBe(true);
    expect(api.sendCommands).toHaveBeenCalledTimes(1);
    expect(vi.mocked(api.sendCommands).mock.calls[0]![3]).toMatch(/^[0-9a-f-]{36}$/i);

    fireEvent.click(screen.getByRole("button", { name: "Check whether edit saved" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Check whether edit saved" })).toBeNull());
    expect(api.getCommandOperation).toHaveBeenCalledWith(config, vi.mocked(api.sendCommands).mock.calls[0]![3]);
    expect(addAssetAction().hasAttribute("disabled")).toBe(false);
    expect(screen.getByText(warning.message, { exact: false })).toBeDefined();
    expect(onClose).not.toHaveBeenCalled();
    expect(api.sendCommands).toHaveBeenCalledTimes(1);
  });

  it("rejects command status for another attempt and recovers only on a matching receipt", async () => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
      contentHash: "hash", durationFrames: 60, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: false, proxyPath: null }];
    const committed = structuredClone(project);
    committed.tracks = [{ id: "t", kind: "video", order: 0, muted: false, locked: false, clips: [
      { id: "c", assetId: "a", timelineStart: 0, sourceIn: 0, sourceOut: 60, speed: 1, audioLinked: true },
    ] }];
    let requestedAttemptId = "";
    vi.mocked(api.sendCommands).mockImplementationOnce(async (_config, _commands, _fetch, attemptId) => {
      requestedAttemptId = attemptId!;
      return { ok: false, code: "REQUEST_TIMEOUT", message: "Timed out." };
    });
    let statusReads = 0;
    vi.mocked(api.getCommandOperation).mockImplementation(async (_config, attemptId) => {
      statusReads++;
      const otherAttemptId = attemptId === "00000000-0000-4000-8000-000000000002"
        ? "00000000-0000-4000-8000-000000000003"
        : "00000000-0000-4000-8000-000000000002";
      return { ok: true, data: { state: "done", attemptId: statusReads < 3 ? otherAttemptId : attemptId,
        response: { project: committed, inverse: [] } } };
    });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    fireEvent.click(addAssetAction());

    await waitFor(() => expect(screen.getByRole("button", { name: "Check whether edit saved" })).toBeDefined());
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("OPERATION_UNKNOWN"));
    expect(addAssetAction().hasAttribute("disabled")).toBe(true);

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check whether edit saved" })));
    expect(screen.getByRole("alert").textContent).toContain("OPERATION_UNKNOWN");
    expect(addAssetAction().hasAttribute("disabled")).toBe(true);
    expect(api.sendCommands).toHaveBeenCalledOnce();

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check whether edit saved" })));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Check whether edit saved" })).toBeNull());
    expect(addAssetAction().hasAttribute("disabled")).toBe(false);
    expect(api.getCommandOperation).toHaveBeenCalledTimes(3);
    expect(api.getCommandOperation).toHaveBeenCalledWith(config, requestedAttemptId);
    expect(api.sendCommands).toHaveBeenCalledOnce();
  });

  it("keeps an ambiguous edit locked after a failed status read and retries the same attempt", async () => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
      contentHash: "hash", durationFrames: 60, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: false, proxyPath: null }];
    const committed = structuredClone(project);
    committed.tracks = [{ id: "t", kind: "video", order: 0, muted: false, locked: false, clips: [
      { id: "c", assetId: "a", timelineStart: 0, sourceIn: 0, sourceOut: 60, speed: 1, audioLinked: true },
    ] }];
    vi.mocked(api.sendCommands).mockResolvedValue({ ok: false, code: "REQUEST_TIMEOUT", message: "Timed out." });
    vi.mocked(api.getCommandOperation)
      .mockResolvedValueOnce({ ok: false, code: "UNREACHABLE", message: "Engine offline." })
      .mockResolvedValueOnce({ ok: false, code: "UNREACHABLE", message: "Engine offline." })
      .mockImplementationOnce(async (_config, attemptId) => ({
        ok: true, data: { state: "done", attemptId,
          response: { project: committed, inverse: [] } },
      }));
    const onClose = vi.fn();
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={onClose} />);
    fireEvent.click(addAssetAction());
    await waitFor(() => expect(screen.getByRole("button", { name: "Load saved project for review" })).toBeDefined());
    const attemptId = vi.mocked(api.sendCommands).mock.calls[0]![3]!;

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check whether edit saved" })));
    expect(screen.getByRole("alert").textContent).toContain("lost contact");
    expect(screen.getByRole("alert").textContent).toContain("do not yet know");
    expect(addAssetAction().hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "← Projects" }).hasAttribute("disabled")).toBe(true);
    expect(api.sendCommands).toHaveBeenCalledOnce();

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check whether edit saved" })));
    expect(api.getCommandOperation).toHaveBeenNthCalledWith(3, config, attemptId);
    expect(addAssetAction().hasAttribute("disabled")).toBe(false);
    expect(screen.getByRole("button", { name: "← Projects" }).hasAttribute("disabled")).toBe(false);
    expect(api.sendCommands).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("requires refreshed project state and explicit confirmation for an unknown edit outcome", async () => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
      contentHash: "hash", durationFrames: 60, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: false, proxyPath: null }];
    vi.mocked(api.sendCommands).mockResolvedValue({ ok: false, code: "REQUEST_TIMEOUT", message: "Timed out." });
    const diagnosticId = "00000000-0000-4000-8000-000000000022";
    vi.mocked(api.getCommandOperation).mockImplementation(async (_config, attemptId) => ({
      ok: true, data: { state: "unknown", attemptId,
        error: { code: "ENGINE_UNEXPECTED_ERROR", message: "Outcome not recorded.", diagnosticId } },
    }));
    vi.mocked(api.getProject).mockResolvedValue({ ok: true, data: { ...response, project } });
    const onClose = vi.fn();
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={onClose} />);
    fireEvent.click(addAssetAction());
    await waitFor(() => expect(screen.getByRole("button", { name: "Load saved project for review" })).toBeDefined());

    fireEvent.click(screen.getByRole("button", { name: "Check whether edit saved" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Load saved project for review" })).toBeDefined());
    expect(screen.getByRole("alert").textContent).toContain(`Diagnostic ID: ${diagnosticId}`);
    fireEvent.click(screen.getByRole("button", { name: "Load saved project for review" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "I reviewed my last edit - continue editing" })).toBeDefined());
    expect(api.sendCommands).toHaveBeenCalledTimes(1);

    expect(screen.getByText(/Undo\/Redo history was cleared/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "I reviewed my last edit - continue editing" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "← Projects" }).hasAttribute("disabled")).toBe(false));
    expect(addAssetAction().hasAttribute("disabled")).toBe(false);
    expect(screen.getByRole("button", { name: "← Projects" }).hasAttribute("disabled")).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("contains forward/reverse Tab, blocks bubbling shortcuts and restores the opener", async () => {
    const user = userEvent.setup();
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    const close = vi.fn();
    const onKey = vi.fn();
    window.addEventListener("keydown", onKey);
    const view = render(<Modal label="Fixture" dismissible onClose={close}><button>First</button><button>Last</button></Modal>);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "First" }));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Last" }));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "First" }));
    await user.keyboard("s{Delete}{Escape}");
    expect(onKey).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(document.activeElement).toBe(opener);
    window.removeEventListener("keydown", onKey);
    opener.remove();
  });

  it("prevents both Escape and native cancel while nondismissible", async () => {
    const close = vi.fn();
    render(<Modal label="Busy" dismissible={false} onClose={close}><p>Waiting</p></Modal>);
    const dialog = screen.getByRole("dialog");
    expect(document.activeElement).toBe(dialog);
    await userEvent.setup().keyboard("{Tab}{Escape}");
    expect(document.activeElement).toBe(dialog);
    expect(fireEvent(dialog, new Event("cancel", { cancelable: true }))).toBe(false);
    expect(close).not.toHaveBeenCalled();
  });
});

describe("creation owns its pending interaction", () => {
  it("keeps canvas shortcuts and resolution in sync without changing the creation contract", async () => {
    const user = userEvent.setup();
    bridge({ pickFolder: async () => null });
    vi.mocked(api.createProject).mockResolvedValueOnce({ ok: true, data: response });
    const created = vi.fn();
    render(<NewProjectDialog config={config} onCreated={created} onCancel={vi.fn()} />);
    const location = await screen.findByDisplayValue("C:\\Samples");
    expect(document.activeElement).toBe(screen.getByLabelText("Name"));
    await user.click(screen.getByRole("button", { name: /Browse/ }));
    expect((location as HTMLInputElement).value).toBe("C:\\Samples");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Clip: 01" } });
    expect(screen.getByText("Project folder · C:\\Samples\\Clip- 01")).toBeDefined();
    const resolution = screen.getByLabelText("Resolution") as HTMLSelectElement;
    const landscape = screen.getByRole("button", { name: /Landscape/ });
    expect(landscape.getAttribute("aria-pressed")).toBe("true");
    await user.selectOptions(resolution, "2");
    await user.click(screen.getByRole("button", { name: /Portrait/ }));
    expect(resolution.selectedOptions[0]?.textContent).toContain("1080 × 1920");
    await user.selectOptions(resolution, "4");
    expect(screen.getByRole("button", { name: /Square/ }).getAttribute("aria-pressed")).toBe("true");
    await user.click(landscape);
    expect(resolution.selectedOptions[0]?.textContent).toContain("3840 × 2160");
    await user.selectOptions(screen.getByLabelText("Frame rate"), "3");
    await user.click(screen.getByRole("checkbox", { name: /Match frame rate/ }));
    expect(api.createProject).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Create" }));
    expect(api.createProject).toHaveBeenCalledExactlyOnceWith(config, {
      attemptId: expect.any(String), name: "Clip: 01", folder: "C:\\Samples\\Clip- 01",
      width: 3840, height: 2160, fps: { num: 30000, den: 1001 }, fpsFromFirstImport: true,
    });
    expect(created).toHaveBeenCalledExactlyOnceWith(response);
  });

  it("allows Projects navigation during media picking and discards selection while close is still pending", async () => {
    const picker = deferred<string[]>(), closed = deferred<Awaited<ReturnType<typeof api.closeProject>>>();
    bridge({ pickMedia: vi.fn().mockReturnValue(picker.promise) });
    vi.mocked(api.createProject).mockResolvedValue({ ok: true, data: response });
    vi.mocked(api.closeProject).mockReturnValue(closed.promise);
    render(<App />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Create new project" }));
    await waitFor(() => expect((screen.getByLabelText("Location") as HTMLInputElement).value).toBe("C:\\Samples"));
    await user.click(screen.getByRole("button", { name: "Create" }));
    await user.click(screen.getByRole("button", { name: "Import media" }));
    expect(screen.getByText(/Leaving this editor discards/)).toBeDefined();
    await user.click(screen.getByRole("button", { name: "← Projects" }));
    expect(screen.getByRole("dialog", { name: "Close project" })).toBeDefined();
    await act(async () => picker.resolve(["C:\\Late.mp4"]));
    expect(api.importFiles).not.toHaveBeenCalled();
    await act(async () => closed.resolve({ ok: true, data: { ok: true } }));
    expect(screen.getByRole("heading", { level: 1, name: "Ube Studio" })).toBeDefined();
  });

  it("restores focus to Create after cancelling the idle dialog", async () => {
    render(<Landing config={config} health={health} onOpened={vi.fn()} />);
    const user = userEvent.setup();
    const opener = screen.getByRole("button", { name: "Create new project" });
    await user.click(opener);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("locks fields, cancel and navigation, suppresses duplicate submit and adopts one committed result", async () => {
    const result = deferred<Awaited<ReturnType<typeof api.createProject>>>();
    vi.mocked(api.createProject).mockReturnValue(result.promise);
    const opened = vi.fn();
    const user = userEvent.setup();
    render(<Landing config={config} health={health} onOpened={opened} />);
    await screen.findByRole("button", { name: /Recent/ });
    await user.click(screen.getByRole("button", { name: "Create new project" }));
    const dialog = screen.getByRole("dialog");
    await waitFor(() => expect((screen.getByLabelText("Location") as HTMLInputElement).value).toBe("C:\\Samples"));
    await user.click(within(dialog).getByRole("button", { name: "Create" }));
    for (const control of dialog.querySelectorAll<HTMLInputElement>("input, select, button")) expect(control.matches(":disabled")).toBe(true);
    expect(within(dialog).getByRole("status").textContent).toContain("cannot be cancelled");
    fireEvent.submit(dialog.querySelector("form")!);
    fireEvent.click(screen.getByRole("button", { name: /Recent/ }));
    await user.keyboard("{Escape}");
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(screen.getByRole("dialog")).toBe(dialog);
    expect(api.openProject).not.toHaveBeenCalled();
    expect(api.createProject).toHaveBeenCalledTimes(1);
    const warnings = [{ code: "RECENT_UPDATE_FAILED", message: "Recent list warning" }];
    await act(async () => result.resolve({ ok: true, data: { ...response, warnings } }));
    expect(opened).toHaveBeenCalledExactlyOnceWith({ ...response, warnings });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("unlocks on coded failure for retry or cancel, but local validation never submits", async () => {
    const cancel = vi.fn();
    const user = userEvent.setup();
    vi.mocked(api.createProject).mockResolvedValue({ ok: false, code: "SAVE_FAILED", message: "Write denied" });
    render(<NewProjectDialog config={config} onCancel={cancel} onCreated={vi.fn()} />);
    await waitFor(() => expect((screen.getByLabelText("Location") as HTMLInputElement).value).toBe("C:\\Samples"));
    await user.clear(screen.getByLabelText("Name"));
    await user.click(screen.getByRole("button", { name: "Create" }));
    expect(api.createProject).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Name"), "Retry");
    await user.click(screen.getByRole("button", { name: "Create" }));
    expect(screen.getByRole("alert").textContent).toContain("[SAVE_FAILED]");
    expect((screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(false);
    await user.click(screen.getByRole("button", { name: "Create" }));
    expect(api.createProject).toHaveBeenCalledTimes(2);
    await user.keyboard("{Escape}");
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("locks during the native picker and surfaces picker rejection before allowing retry", async () => {
    const picker = deferred<string | null>();
    const pickFolder = vi.fn().mockReturnValue(picker.promise);
    bridge({ pickFolder });
    const cancel = vi.fn();
    const user = userEvent.setup();
    render(<NewProjectDialog config={config} onCancel={cancel} onCreated={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: /Browse/ }));
    expect((screen.getByRole("button", { name: "Create" }) as HTMLButtonElement).disabled).toBe(true);
    await user.keyboard("{Escape}");
    expect(cancel).not.toHaveBeenCalled();
    await act(async () => picker.resolve("C:\\Chosen"));
    expect((screen.getByLabelText("Location") as HTMLInputElement).value).toBe("C:\\Chosen");
    pickFolder.mockRejectedValueOnce(new Error("IPC unavailable"));
    await user.click(screen.getByRole("button", { name: /Browse/ }));
    expect(screen.getByRole("alert").textContent).toContain("[FOLDER_PICK_FAILED]");
    expect((screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("does not overwrite an explicitly cleared location with a delayed default", async () => {
    const defaults = deferred<Awaited<ReturnType<typeof api.getDefaultFolder>>>();
    vi.mocked(api.getDefaultFolder).mockReturnValue(defaults.promise);
    render(<NewProjectDialog config={config} onCancel={vi.fn()} onCreated={vi.fn()} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Location"), "manual");
    await user.clear(screen.getByLabelText("Location"));
    await act(async () => defaults.resolve({ ok: true, data: { folder: "C:\\Default" } }));
    expect((screen.getByLabelText("Location") as HTMLInputElement).value).toBe("");
  });

  it("preserves a manually entered location when the default request resolves late", async () => {
    const defaults = deferred<Awaited<ReturnType<typeof api.getDefaultFolder>>>();
    vi.mocked(api.getDefaultFolder).mockReturnValue(defaults.promise);
    render(<NewProjectDialog config={config} onCancel={vi.fn()} onCreated={vi.fn()} />);
    const location = screen.getByLabelText("Location") as HTMLInputElement;
    await userEvent.setup().type(location, "C:\\Chosen");
    await act(async () => defaults.resolve({ ok: true, data: { folder: "C:\\Default" } }));
    expect(location.value).toBe("C:\\Chosen");
  });

  it("ignores an older default-folder response after engine configuration changes", async () => {
    const oldDefault = deferred<Awaited<ReturnType<typeof api.getDefaultFolder>>>();
    vi.mocked(api.getDefaultFolder)
      .mockReturnValueOnce(oldDefault.promise)
      .mockResolvedValueOnce({ ok: true, data: { folder: "C:\\NewEngine" } });
    const view = render(<NewProjectDialog config={config} onCancel={vi.fn()} onCreated={vi.fn()} />);
    view.rerender(<NewProjectDialog config={{ url: "http://new-engine", token: "new-token" }}
      onCancel={vi.fn()} onCreated={vi.fn()} />);
    await waitFor(() => expect((screen.getByLabelText("Location") as HTMLInputElement).value).toBe("C:\\NewEngine"));
    await act(async () => oldDefault.resolve({ ok: true, data: { folder: "C:\\OldEngine" } }));
    expect((screen.getByLabelText("Location") as HTMLInputElement).value).toBe("C:\\NewEngine");
  });

  it("allows retry when the default project location request fails", async () => {
    vi.mocked(api.getDefaultFolder)
      .mockResolvedValueOnce({ ok: false, code: "REQUEST_TIMEOUT", message: "Timed out." })
      .mockResolvedValueOnce({ ok: true, data: { folder: "C:\\Recovered" } });
    render(<NewProjectDialog config={config} onCancel={vi.fn()} onCreated={vi.fn()} />);
    await screen.findByRole("button", { name: "Retry default location" });
    fireEvent.click(screen.getByRole("button", { name: "Retry default location" }));
    await waitFor(() => expect((screen.getByLabelText("Location") as HTMLInputElement).value).toBe("C:\\Recovered"));
    expect(api.getDefaultFolder).toHaveBeenCalledTimes(2);
  });

  it("keeps pending Recents distinct from an empty library", async () => {
    const request = deferred<Awaited<ReturnType<typeof api.listRecent>>>();
    vi.mocked(api.listRecent).mockReturnValueOnce(request.promise);
    render(<Landing config={config} health={health} onOpened={vi.fn()} />);
    expect(screen.getByText("Loading recent projects…")).toBeDefined();
    expect(screen.queryByText("No recent projects yet.")).toBeNull();
    await act(async () => request.resolve({ ok: true, data: { projects: [] } }));
    expect(screen.getByText("No recent projects yet.")).toBeDefined();
    expect(screen.queryByText("Loading recent projects…")).toBeNull();
  });

  it("returns focus after picker cancellation and opens an available card only once", async () => {
    const picker = deferred<string | null>();
    bridge({ pickFolder: () => picker.promise });
    const folder = "D:/" + "nested/".repeat(45) + "Cut";
    vi.mocked(api.listRecent).mockResolvedValueOnce({ ok: true, data: { projects: [
      { folder: "D:/Lost", name: "Lost", openedAt: "bad", exists: false },
      { folder, name: "Cut", openedAt: "2026-12-28T04:00:00Z", exists: true },
    ] } });
    const opened = deferred<Awaited<ReturnType<typeof api.openProject>>>();
    vi.mocked(api.openProject).mockReturnValueOnce(opened.promise);
    const onOpened = vi.fn();
    render(<Landing config={config} health={health} onOpened={onOpened} />);
    const lost = await screen.findByRole("button", { name: /Lost.*Unavailable/ });
    expect(lost.hasAttribute("disabled")).toBe(true);
    fireEvent.click(lost);
    const browse = screen.getByRole("button", { name: /Open project/ });
    fireEvent.click(browse);
    await act(async () => picker.resolve(null));
    expect(document.activeElement).toBe(browse);
    expect(api.openProject).not.toHaveBeenCalled();
    const card = screen.getByRole("button", { name: /Cut.*Opened/ });
    expect(card.querySelector("time")?.dateTime).toBe("2026-12-28T04:00:00Z");
    fireEvent.click(card);
    fireEvent.click(card);
    expect(api.openProject).toHaveBeenCalledExactlyOnceWith(config, folder, undefined, expect.any(String));
    await act(async () => opened.resolve({ ok: true, data: response }));
    expect(onOpened).toHaveBeenCalledExactlyOnceWith(response);
  });

  it("allows retry when the recent-project list request fails", async () => {
    vi.mocked(api.listRecent)
      .mockResolvedValueOnce({ ok: false, code: "REQUEST_TIMEOUT", message: "Timed out." })
      .mockResolvedValueOnce({ ok: true, data: { projects: [
        { folder: "C:\\Recovered", name: "Recovered", openedAt: "", exists: true },
      ] } });
    render(<Landing config={config} health={health} onOpened={vi.fn()} />);
    await screen.findByRole("button", { name: "Retry recent projects" });
    fireEvent.click(screen.getByRole("button", { name: "Retry recent projects" }));
    expect(screen.queryByText(/Checking the editing engine/)).toBeNull();
    await screen.findByRole("button", { name: /Recovered/ });
    expect(api.listRecent).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("ignores an older recent-project response after engine configuration changes", async () => {
    const oldRecent = deferred<Awaited<ReturnType<typeof api.listRecent>>>();
    vi.mocked(api.listRecent)
      .mockReturnValueOnce(oldRecent.promise)
      .mockResolvedValueOnce({ ok: true, data: { projects: [
        { folder: "C:\\NewEngine", name: "New engine project", openedAt: "", exists: true },
      ] } });
    const view = render(<Landing config={config} health={health} onOpened={vi.fn()} />);
    await waitFor(() => expect(api.listRecent).toHaveBeenCalledTimes(1));
    view.rerender(<Landing config={{ url: "http://new-engine", token: "new-token" }} health={health} onOpened={vi.fn()} />);
    await screen.findByRole("button", { name: /New engine project/ });
    await act(async () => oldRecent.resolve({ ok: true, data: { projects: [
      { folder: "C:\\OldEngine", name: "Old engine project", openedAt: "", exists: true },
    ] } }));
    expect(screen.getByRole("button", { name: /New engine project/ })).toBeDefined();
    expect(screen.queryByRole("button", { name: /Old engine project/ })).toBeNull();
  });

  it.each(["CORRUPT", "UNSUPPORTED_PROJECT_VERSION"])("locks landing navigation while choosing/opening, then unlocks on %s", async (code) => {
    const picker = deferred<string | null>();
    const opened = deferred<Awaited<ReturnType<typeof api.openProject>>>();
    bridge({ pickFolder: vi.fn().mockReturnValue(picker.promise) });
    vi.mocked(api.openProject).mockReturnValue(opened.promise);
    const user = userEvent.setup();
    render(<Landing config={config} health={health} onOpened={vi.fn()} />);
    await screen.findByRole("button", { name: /Recent/ });
    await user.click(screen.getByRole("button", { name: /Open project/ }));
    expect((screen.getByRole("button", { name: "Create new project" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Recent/ }));
    expect(api.openProject).not.toHaveBeenCalled();
    await act(async () => picker.resolve("C:\\Chosen"));
    expect(api.openProject).toHaveBeenCalledExactlyOnceWith(config, "C:\\Chosen", undefined, expect.any(String));
    await act(async () => opened.resolve({ ok: false, code, message: "Project cannot be opened" }));
    expect(screen.getByRole("alert").textContent).toContain(`[${code}]`);
    expect((screen.getByRole("button", { name: "Create new project" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("keeps uncertain create locked through pending/unknown status and adopts only the matching attempt", async () => {
    vi.mocked(api.createProject).mockResolvedValue({ ok: false, code: "REQUEST_TIMEOUT", message: "Response lost" });
    const onCreated = vi.fn(), cancel = vi.fn();
    render(<NewProjectDialog config={config} onCancel={cancel} onCreated={onCreated} />);
    await waitFor(() => expect((screen.getByLabelText("Location") as HTMLInputElement).value).toBe("C:\\Samples"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Create" })));
    const attemptId = vi.mocked(api.createProject).mock.calls[0]![1].attemptId!;
    const dialog = screen.getByRole("dialog");
    fireEvent.keyDown(dialog, { key: "Escape" });
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    fireEvent.submit(dialog.querySelector("form")!);
    expect(api.createProject).toHaveBeenCalledTimes(1);
    expect(cancel).not.toHaveBeenCalled();
    for (const result of [
      { ok: false as const, code: "OPERATION_UNKNOWN", message: "Not recorded" },
      { ok: true as const, data: { state: "pending" as const, attemptId } },
      { ok: true as const, data: { state: "done" as const, attemptId: "00000000-0000-4000-8000-000000000002", response } },
    ]) {
      vi.mocked(api.getProjectOperation).mockResolvedValueOnce(result);
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check project operation" })));
      expect((screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(true);
      expect(onCreated).not.toHaveBeenCalled();
    }
    const warnings = [{ code: "PROJECT_PREPARATION_FAILED", message: "Preparation incomplete" }];
    vi.mocked(api.getProjectOperation).mockResolvedValueOnce({ ok: true, data: { state: "done", attemptId, response: { ...response, warnings } } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check project operation" })));
    expect(onCreated).toHaveBeenCalledExactlyOnceWith({ ...response, warnings });
    expect(api.createProject).toHaveBeenCalledTimes(1);
    expect(api.getProjectOperation).toHaveBeenLastCalledWith(config, attemptId);
  });

  it("unlocks a confirmed failed create and uses a new attempt on explicit retry", async () => {
    vi.mocked(api.createProject).mockResolvedValue({ ok: false, code: "UNREACHABLE", message: "Connection lost" });
    render(<NewProjectDialog config={config} onCancel={vi.fn()} onCreated={vi.fn()} />);
    await waitFor(() => expect((screen.getByLabelText("Location") as HTMLInputElement).value).toBe("C:\\Samples"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Create" })));
    const attemptId = vi.mocked(api.createProject).mock.calls[0]![1].attemptId!;
    vi.mocked(api.getProjectOperation).mockResolvedValueOnce({ ok: true, data: { state: "failed", attemptId, error: { code: "PROJECT_OPERATION_FAILED", message: "Failed before opening" } } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check project operation" })));
    expect((screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole("alert").textContent).toContain("PROJECT_OPERATION_FAILED");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Create" })));
    expect(vi.mocked(api.createProject).mock.calls[1]![1].attemptId).not.toBe(attemptId);
  });

  it("displays a correlated diagnostic ID from failed operation status while allowing confirmed-failure recovery", async () => {
    vi.mocked(api.createProject).mockResolvedValue({ ok: false, code: "UNREACHABLE", message: "Response lost" });
    render(<NewProjectDialog config={config} onCancel={vi.fn()} onCreated={vi.fn()} />);
    await waitFor(() => expect((screen.getByLabelText("Location") as HTMLInputElement).value).toBe("C:\\Samples"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Create" })));
    const attemptId = vi.mocked(api.createProject).mock.calls[0]![1].attemptId!;
    const diagnosticId = "00000000-0000-4000-8000-000000000001";
    vi.mocked(api.getProjectOperation).mockResolvedValueOnce({ ok: true, data: { state: "failed", attemptId,
      error: { code: "PROJECT_OPERATION_FAILED", message: "Check local diagnostics", diagnosticId } } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check project operation" })));
    expect(screen.getByRole("alert").textContent).toContain(`[PROJECT_OPERATION_FAILED] Check local diagnostics Diagnostic ID: ${diagnosticId}`);
    expect((screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("locks uncertain open, guards duplicate checks and ignores a late check after unmount", async () => {
    vi.mocked(api.openProject).mockResolvedValue({ ok: false, code: "BAD_RESPONSE", message: "Invalid response" });
    const onOpened = vi.fn();
    const view = render(<Landing config={config} health={health} onOpened={onOpened} />);
    await screen.findByRole("button", { name: /Recent/ });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Recent/ })));
    const dialog = screen.getByRole("dialog", { name: "Open project" });
    fireEvent.keyDown(dialog, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Create new project" }));
    expect(screen.queryByRole("dialog", { name: "New project" })).toBeNull();
    const check = deferred<Awaited<ReturnType<typeof api.getProjectOperation>>>();
    vi.mocked(api.getProjectOperation).mockReturnValueOnce(check.promise);
    const button = screen.getByRole("button", { name: "Check project operation" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(api.getProjectOperation).toHaveBeenCalledTimes(1);
    view.unmount();
    const attemptId = vi.mocked(api.openProject).mock.calls[0]![3]!;
    await act(async () => check.resolve({ ok: true, data: { state: "done", attemptId, response } }));
    expect(onOpened).not.toHaveBeenCalled();
  });

  it("keeps changed-project status locked, then adopts a matching open result without another POST", async () => {
    vi.mocked(api.openProject).mockResolvedValue({ ok: false, code: "UNREACHABLE", message: "Lost response" });
    const onOpened = vi.fn();
    render(<Landing config={config} health={health} onOpened={onOpened} />);
    await screen.findByRole("button", { name: /Recent/ });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Recent/ })));
    vi.mocked(api.getProjectOperation).mockResolvedValueOnce({ ok: false, code: "PROJECT_CHANGED", message: "No longer active" });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check project operation" })));
    expect(screen.getByRole("alert").textContent).toContain("PROJECT_CHANGED");
    expect(onOpened).not.toHaveBeenCalled();
    const attemptId = vi.mocked(api.openProject).mock.calls[0]![3]!;
    vi.mocked(api.getProjectOperation).mockResolvedValueOnce({ ok: true, data: { state: "done", attemptId, response } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check project operation" })));
    expect(onOpened).toHaveBeenCalledExactlyOnceWith(response);
    expect(api.openProject).toHaveBeenCalledTimes(1);
  });
});

describe("export dialog input isolation", () => {
  function exportAttemptId() { return vi.mocked(api.startExport).mock.calls.at(-1)![1]!; }
  function correlatedStart(data: import("@ve/schema").ExportState) {
    vi.mocked(api.startExport).mockImplementationOnce(async (_config, attemptId) => ({ ok: true, data: { ...data, attemptId } }));
  }
  it("keeps burn-in opt-in and freezes its setting while an export is unconfirmed", async () => {
    vi.mocked(api.startExport).mockResolvedValue({ ok: false, code: "REQUEST_TIMEOUT", message: "Timed out" });
    render(<ExportDialogComponent config={config} projectSettings={response.project.settings} captionCount={2} onClose={vi.fn()} />);
    const burn = screen.getByRole("checkbox", { name: "Burn in captions" });
    expect(burn).toHaveProperty("checked", false);
    fireEvent.click(burn);
    expect(screen.getByText(/Later cues extend/)).toBeDefined();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
    expect(vi.mocked(api.startExport).mock.calls[0]![3]).toMatchObject({ burnCaptions: true });
    expect(burn.closest("fieldset")).toHaveProperty("disabled", true);
  });
  it("shows diagnostic IDs for failed background export states", async () => {
    const diagnosticId = "00000000-0000-4000-8000-000000000023";
    correlatedStart({
      state: "failed", percent: 0, code: "EXPORT_CLEANUP_FAILED",
      message: "Export cleanup failed. Check engine diagnostics using the diagnostic ID.", diagnosticId,
    });
    render(<ExportDialog config={config} onClose={vi.fn()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
    expect(screen.getByRole("alert").textContent).toContain(`Diagnostic ID: ${diagnosticId}`);
  });

  it("locks ambiguous export start until status identifies this attempt, not an earlier result", async () => {
    const close = vi.fn();
    vi.mocked(api.startExport).mockResolvedValue({ ok: false, code: "REQUEST_TIMEOUT", message: "Timed out" });
    render(<ExportDialog config={config} onClose={close} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
    const attemptId = vi.mocked(api.startExport).mock.calls[0]![1]!;
    const dialog = screen.getByRole("dialog");
    fireEvent.keyDown(dialog, { key: "Escape" });
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(close).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Export again" })).toBeNull();
    for (const data of [
      { state: "idle" as const, percent: 0 },
      { state: "done" as const, percent: 100, attemptId: "00000000-0000-4000-8000-000000000002" },
    ]) {
      vi.mocked(api.getExport).mockResolvedValueOnce({ ok: true, data });
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check export status" })));
      expect(screen.getByRole("alert").textContent).toContain("EXPORT_START_UNCONFIRMED");
      expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    }
    vi.mocked(api.getExport).mockResolvedValueOnce({ ok: true, data: { state: "done", percent: 100, attemptId, outputPath: "C:\\done.mp4" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check export status" })));
    expect(screen.getByRole("status").textContent).toContain("Export finished");
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(close).toHaveBeenCalledTimes(1);
    expect(api.startExport).toHaveBeenCalledTimes(1);
  });

  it("guards duplicate reconciliation, retains read errors and adopts a matching running attempt", async () => {
    vi.mocked(api.startExport).mockResolvedValue({ ok: false, code: "HTTP_500", message: "Unexpected failure" });
    render(<ExportDialog config={config} onClose={vi.fn()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
    const check = deferred<Awaited<ReturnType<typeof api.getExport>>>();
    vi.mocked(api.getExport).mockReturnValueOnce(check.promise);
    const button = screen.getByRole("button", { name: "Check export status" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(api.getExport).toHaveBeenCalledTimes(1);
    await act(async () => check.resolve({ ok: false, code: "UNREACHABLE", message: "Offline" }));
    expect(screen.getByRole("alert").textContent).toContain("[UNREACHABLE]");
    const attemptId = vi.mocked(api.startExport).mock.calls[0]![1]!;
    vi.mocked(api.getExport).mockResolvedValueOnce({ ok: true, data: { state: "running", percent: 5, attemptId } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check export status" })));
    expect(screen.getByRole("progressbar")).toBeDefined();
    expect(screen.getByRole("button", { name: "Cancel export" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("unlocks definitive export rejection without a status check", async () => {
    vi.mocked(api.startExport).mockResolvedValue({ ok: false, code: "OFFLINE_MEDIA", message: "Restore source" });
    const close = vi.fn();
    render(<ExportDialog config={config} onClose={close} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
    expect(screen.getByRole("alert").textContent).toContain("[OFFLINE_MEDIA]");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(close).toHaveBeenCalledTimes(1);
    expect(api.getExport).not.toHaveBeenCalled();
  });

  it("explains busy export and only adopts an earlier job after an explicit status check", async () => {
    vi.mocked(api.startExport).mockResolvedValueOnce({ ok: false, code: "EXPORT_BUSY", message: "Earlier render settling" });
    const activeId = "00000000-0000-4000-8000-000000000033";
    vi.mocked(api.getExport)
      .mockResolvedValueOnce({ ok: false, code: "UNREACHABLE", message: "offline" })
      .mockResolvedValueOnce({ ok: true, data: { state: "running", percent: 42, attemptId: activeId } });
    render(<ExportDialog config={config} onClose={vi.fn()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
    expect(screen.getByRole("alert").textContent).toContain("did not start a new render");
    expect(api.getExport).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check active export" })));
    expect(screen.getByRole("button", { name: "Check active export" })).toBeDefined();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check active export" })));
    expect(screen.getByRole("progressbar").getAttribute("value")).toBe("42");
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    expect(api.startExport).toHaveBeenCalledOnce();
    expect(api.recordUnknownEditError).not.toHaveBeenCalled();
  });

  it("rejects a mismatched immediate export result instead of showing an earlier completion", async () => {
    vi.mocked(api.startExport).mockResolvedValueOnce({ ok: true, data: { state: "done", percent: 100,
      attemptId: "00000000-0000-4000-8000-000000000033", outputPath: "C:\\earlier.mp4" } });
    render(<ExportDialog config={config} onClose={vi.fn()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
    expect(screen.queryByText("C:\\earlier.mp4")).toBeNull();
    expect(screen.getByRole("button", { name: "Check export status" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("BAD_RESPONSE");
    expect(api.startExport).toHaveBeenCalledOnce();
  });

  it("records unknown export failures without private details and exposes recording failure without unlocking", async () => {
    vi.mocked(api.startExport).mockResolvedValueOnce({ ok: false, code: "NEW_EXPORT_ERROR",
      message: "private token C:\\Secret\\output.mp4", diagnosticId: "00000000-0000-4000-8000-000000000022" });
    vi.mocked(api.recordUnknownEditError).mockResolvedValueOnce({ ok: false, code: "ERROR_INBOX_FULL", message: "Full" });
    render(<ExportDialog config={config} onClose={vi.fn()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
    expect(api.recordUnknownEditError).toHaveBeenCalledExactlyOnceWith(config, {
      code: "NEW_EXPORT_ERROR", stage: "submit", outcome: "unconfirmed", operation: "export-start",
      diagnosticId: "00000000-0000-4000-8000-000000000022",
    });
    expect(screen.getByText(/could not be recorded for development/)).toBeDefined();
    expect(screen.getByRole("alert", { name: "Export problem" }).querySelector("details")?.open).toBe(false);
    expect(screen.getByRole("alert", { name: "Export problem" }).querySelector("details")?.textContent).toContain("Secret");
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    expect(api.startExport).toHaveBeenCalledOnce();
  });

  it("uses a failed-render fallback and records generic background failures rather than guessing FFmpeg causes", async () => {
    correlatedStart({ state: "failed", percent: 0, code: "EXPORT_FAILED",
      message: "private C:\\Secret\\codec.mp4", diagnosticId: "00000000-0000-4000-8000-000000000022" });
    render(<ExportDialog config={config} onClose={vi.fn()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
    expect(screen.getByRole("alert").textContent).toContain("No verified finished file");
    expect(screen.getByRole("alert").textContent).not.toContain("edit was not applied");
    expect(api.recordUnknownEditError).toHaveBeenCalledExactlyOnceWith(config, {
      code: "EXPORT_FAILED", stage: "job", outcome: "failed", operation: "export",
      diagnosticId: "00000000-0000-4000-8000-000000000022",
    });
    expect(screen.getByRole("button", { name: "Close" })).toBeDefined();
  });

  it.each(["idle", "done"] as const)("keeps running export gated when polling returns a different or missing %s attempt", async (state) => {
    vi.useFakeTimers();
    await startRunning();
    vi.mocked(api.getExport).mockResolvedValueOnce({ ok: true, data: { state, percent: 0,
      ...(state === "done" ? { attemptId: "00000000-0000-4000-8000-000000000033", outputPath: "C:\\wrong.mp4" } : {}) } });
    await act(async () => vi.advanceTimersByTimeAsync(500));
    expect(screen.getByRole("alert").textContent).toContain("does not identify your export");
    expect(screen.queryByText("C:\\wrong.mp4")).toBeNull();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    expect(screen.getByRole("button", { name: "Cancel export" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "Retry status check" })).toBeDefined();
    expect(api.startExport).toHaveBeenCalledOnce();
  });

  it("requires a matching status after lost cancellation before allowing another cancel", async () => {
    vi.useFakeTimers();
    await startRunning();
    vi.mocked(api.cancelExport).mockResolvedValueOnce({ ok: false, code: "REQUEST_TIMEOUT", message: "lost reply" });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cancel export" })));
    expect(screen.getByRole("button", { name: "Cancel export" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Cancel export" }));
    expect(api.cancelExport).toHaveBeenCalledOnce();
    vi.mocked(api.getExport).mockResolvedValueOnce({ ok: false, code: "UNREACHABLE", message: "offline" });
    await act(async () => vi.advanceTimersByTimeAsync(500));
    expect(screen.getByRole("button", { name: "Cancel export" }).hasAttribute("disabled")).toBe(true);
    vi.mocked(api.getExport).mockResolvedValueOnce({ ok: true, data: { state: "running", percent: 60, attemptId: exportAttemptId() } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Retry status check" })));
    await act(async () => vi.advanceTimersByTimeAsync(500));
    expect(screen.getByRole("button", { name: "Cancel export" }).hasAttribute("disabled")).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(api.cancelExport).toHaveBeenCalledOnce();
    expect(api.startExport).toHaveBeenCalledOnce();
  });

  it("does not accept cancellation for a different attempt as successful cleanup", async () => {
    vi.useFakeTimers();
    await startRunning();
    vi.mocked(api.cancelExport).mockResolvedValueOnce({ ok: true, data: { state: "cancelled", percent: 0,
      attemptId: "00000000-0000-4000-8000-000000000033" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cancel export" })));
    expect(screen.queryByText(/engine finished cleanup/)).toBeNull();
    expect(screen.getByRole("button", { name: "Cancel export" }).hasAttribute("disabled")).toBe(true);
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    expect(api.cancelExport).toHaveBeenCalledOnce();
  });

  it("does not display an earlier completion as success while a new start is unconfirmed", async () => {
    correlatedStart({ state: "done", percent: 100, outputPath: "C:\\earlier.mp4" });
    vi.mocked(api.startExport).mockResolvedValueOnce({ ok: false, code: "UNREACHABLE", message: "Response lost" });
    render(<ExportDialog config={config} onClose={vi.fn()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
    expect(screen.getByText("C:\\earlier.mp4")).toBeDefined();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Export again" })));
    expect(screen.queryByText("C:\\earlier.mp4")).toBeNull();
    expect(screen.getByRole("button", { name: "Check export status" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("keeps an unexpected idle start response locked and ignores late reconciliation after unmount", async () => {
    vi.mocked(api.startExport).mockResolvedValue({ ok: true, data: { state: "idle", percent: 0 } });
    const close = vi.fn();
    const view = render(<ExportDialog config={config} onClose={close} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
    expect(screen.getByRole("alert").textContent).toContain("[BAD_RESPONSE]");
    const check = deferred<Awaited<ReturnType<typeof api.getExport>>>();
    vi.mocked(api.getExport).mockReturnValueOnce(check.promise);
    fireEvent.click(screen.getByRole("button", { name: "Check export status" }));
    view.unmount();
    const attemptId = vi.mocked(api.startExport).mock.calls[0]![1]!;
    await act(async () => check.resolve({ ok: true, data: { state: "done", percent: 100, attemptId } }));
    expect(close).not.toHaveBeenCalled();
    expect(api.startExport).toHaveBeenCalledTimes(1);
  });

  async function startRunning() {
    correlatedStart({ state: "running", percent: 0 });
    render(<ExportDialog config={config} onClose={vi.fn()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
  }

  it("never overlaps polls, displays coded failures and retries to a terminal result", async () => {
    vi.useFakeTimers();
    const poll = deferred<Awaited<ReturnType<typeof api.getExport>>>();
    vi.mocked(api.getExport).mockReturnValueOnce(poll.promise);
    await startRunning();
    await act(async () => vi.advanceTimersByTimeAsync(500));
    await act(async () => vi.advanceTimersByTimeAsync(2000));
    expect(api.getExport).toHaveBeenCalledTimes(1);
    await act(async () => poll.resolve({ ok: false, code: "UNREACHABLE", message: "Engine unavailable" }));
    expect(screen.getByRole("alert").textContent).toContain("[UNREACHABLE]");
    await act(async () => vi.advanceTimersByTimeAsync(2000));
    expect(api.getExport).toHaveBeenCalledTimes(1);
    vi.mocked(api.getExport).mockResolvedValueOnce({ ok: true, data: { state: "done", percent: 100, outputPath: "C:\\done.mp4", attemptId: exportAttemptId() } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Retry status check" })));
    await act(async () => vi.advanceTimersByTimeAsync(500));
    expect(screen.getByRole("status").textContent).toContain("Export finished");
    expect(screen.queryByRole("alert")).toBeNull();
    await act(async () => vi.advanceTimersByTimeAsync(2000));
    expect(api.getExport).toHaveBeenCalledTimes(2);
  });

  describe("project close recovery", () => {
    async function openApp() {
      vi.mocked(api.openProject).mockResolvedValue({ ok: true, data: response });
      await act(async () => render(<App />));
      await act(async () => fireEvent.click(screen.getByRole("button", { name: /Recent/ })));
    }

    it("does not apply an old editor refresh after close and reopening the same project", async () => {
      const oldRefresh = deferred<Awaited<ReturnType<typeof api.getProject>>>();
      const staleProject = { ...response.project, name: "Stale prior editor state" };
      vi.mocked(api.getProject).mockReturnValueOnce(oldRefresh.promise);
      await openApp();
      await act(async () => proxyHook.onDone?.());
      expect(api.getProject).toHaveBeenCalledOnce();

      vi.mocked(api.closeProject).mockResolvedValueOnce({ ok: true, data: { ok: true } });
      await act(async () => fireEvent.click(screen.getByRole("button", { name: /Projects/ })));
      expect(screen.getByRole("heading", { level: 1, name: "Ube Studio" })).toBeDefined();

      vi.mocked(api.openProject).mockResolvedValueOnce({ ok: true, data: response });
      await act(async () => fireEvent.click(screen.getByRole("button", { name: /Recent/ })));
      expect(screen.getByText("Demo")).toBeDefined();
      await act(async () => oldRefresh.resolve({
        ok: true, data: { folder: response.folder, project: staleProject, recoveredFromBackup: false },
      }));

      expect(screen.getByText("Demo")).toBeDefined();
      expect(screen.queryByText("Stale prior editor state")).toBeNull();
      expect(api.openProject).toHaveBeenCalledTimes(2);
    });

    it("locks navigation until close confirms success and suppresses duplicate close", async () => {
      const result = deferred<Awaited<ReturnType<typeof api.closeProject>>>();
      vi.mocked(api.closeProject).mockReturnValueOnce(result.promise);
      await openApp();
      fireEvent.click(screen.getByRole("button", { name: /Projects/ }));
      fireEvent.click(screen.getByRole("button", { name: /Projects/ }));
      expect(api.closeProject).toHaveBeenCalledTimes(1);
      expect(api.closeProject).toHaveBeenCalledWith(expect.anything(), { id: response.project.id, folder: response.folder });
      expect(screen.getByRole("dialog", { name: "Close project" })).toBeDefined();
      await userEvent.setup().keyboard("{Escape}");
      expect(screen.queryByRole("button", { name: "Create new project" })).toBeNull();
      await act(async () => result.resolve({ ok: true, data: { ok: true } }));
      expect(screen.getByRole("button", { name: "Create new project" })).toBeDefined();
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("requires successful authoritative checking before retrying close, including post-commit failure", async () => {
      vi.mocked(api.closeProject).mockResolvedValueOnce({ ok: false, code: "REQUEST_TIMEOUT", message: "Timed out" });
      vi.mocked(api.getProject)
        .mockResolvedValueOnce({ ok: false, code: "UNREACHABLE", message: "Unavailable" })
        .mockResolvedValueOnce({ ok: false, code: "NO_PROJECT", message: "No project open" });
      await openApp();
      await act(async () => fireEvent.click(screen.getByRole("button", { name: /Projects/ })));
      expect(screen.getByRole("alert").textContent).toContain("[REQUEST_TIMEOUT]");
      expect(screen.queryByRole("button", { name: "Retry close" })).toBeNull();
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check project status" })));
      expect(screen.getByRole("alert").textContent).toContain("[UNREACHABLE]");
      expect(screen.queryByRole("button", { name: "Retry close" })).toBeNull();
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check project status" })));
      expect(screen.getByRole("alert").textContent).toContain("cleanup was not confirmed");
      vi.mocked(api.closeProject).mockResolvedValueOnce({ ok: true, data: { ok: true } });
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Retry close" })));
      expect(api.closeProject).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("button", { name: "Create new project" })).toBeDefined();
    });

    it("allows retry for the same project but adopts a different project without closing it", async () => {
      vi.mocked(api.closeProject).mockResolvedValue({ ok: false, code: "CLOSE_FAILED", message: "Failed" });
      vi.mocked(api.getProject).mockResolvedValueOnce({ ok: true, data: response });
      await openApp();
      await act(async () => fireEvent.click(screen.getByRole("button", { name: /Projects/ })));
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check project status" })));
      expect(screen.getByRole("button", { name: "Retry close" })).toBeDefined();
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Retry close" })));
      const other = { ...response, folder: "C:\\Other", project: { ...response.project, id: "other", name: "Other" } };
      vi.mocked(api.getProject).mockResolvedValueOnce({ ok: true, data: other });
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check project status" })));
      expect(screen.queryByRole("button", { name: "Retry close" })).toBeNull();
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Use active project" })));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.getByText("Other", { selector: "strong" })).toBeDefined();
      expect(screen.getByText(/\[PROJECT_RECONCILED\]/)).toBeDefined();
      expect(api.closeProject).toHaveBeenCalledTimes(2);
    });
  });

  it("ignores a stale pre-cancel poll and waits for cleanup after cancellation acknowledgement", async () => {
    vi.useFakeTimers();
    const poll = deferred<Awaited<ReturnType<typeof api.getExport>>>();
    const cancel = deferred<Awaited<ReturnType<typeof api.cancelExport>>>();
    vi.mocked(api.getExport).mockReturnValueOnce(poll.promise);
    vi.mocked(api.cancelExport).mockReturnValueOnce(cancel.promise);
    await startRunning();
    await act(async () => vi.advanceTimersByTimeAsync(500));
    fireEvent.click(screen.getByRole("button", { name: "Cancel export" }));
    fireEvent.click(screen.getByRole("button", { name: "Requesting cancellation..." }));
    expect(api.cancelExport).toHaveBeenCalledTimes(1);
    await act(async () => cancel.resolve({ ok: true, data: { state: "running", percent: 20, attemptId: exportAttemptId() } }));
    expect(screen.getByRole("status").textContent).toContain("cleanup");
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    await act(async () => poll.resolve({ ok: true, data: { state: "done", percent: 100, outputPath: "C:\\obsolete.mp4" } }));
    expect(screen.queryByText(/obsolete/)).toBeNull();
    vi.mocked(api.getExport).mockResolvedValueOnce({ ok: true, data: { state: "cancelled", percent: 0, attemptId: exportAttemptId() } });
    await act(async () => vi.advanceTimersByTimeAsync(500));
    expect(screen.getByRole("status").textContent).toContain("Export cancelled");
    expect(screen.getByRole("button", { name: "Close" })).toBeDefined();
  });

  it("surfaces cancel rejection, guards duplicates and keeps checking authoritative state", async () => {
    vi.useFakeTimers();
    vi.mocked(api.cancelExport).mockResolvedValueOnce({ ok: false, code: "UNREACHABLE", message: "Engine unavailable" });
    await startRunning();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cancel export" })));
    expect(screen.getByRole("alert").textContent).toContain("[UNREACHABLE]");
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    vi.mocked(api.getExport).mockResolvedValueOnce({ ok: true, data: { state: "done", percent: 100, outputPath: "C:\\done.mp4", attemptId: exportAttemptId() } });
    await act(async () => vi.advanceTimersByTimeAsync(500));
    expect(screen.getByRole("status").textContent).toContain("Export finished");
  });

  it("stops polling after unmount even with a late response", async () => {
    vi.useFakeTimers();
    const poll = deferred<Awaited<ReturnType<typeof api.getExport>>>();
    vi.mocked(api.getExport).mockReturnValueOnce(poll.promise);
    await startRunning();
    await act(async () => vi.advanceTimersByTimeAsync(500));
    cleanup();
    await act(async () => poll.resolve({ ok: true, data: { state: "running", percent: 30 } }));
    await act(async () => vi.advanceTimersByTimeAsync(2000));
    expect(api.getExport).toHaveBeenCalledTimes(1);
  });

  it("locks start/close during preflight, blocks duplicate start and unlocks on failure", async () => {
    const start = deferred<Awaited<ReturnType<typeof api.startExport>>>();
    vi.mocked(api.startExport).mockReturnValue(start.promise);
    const close = vi.fn();
    render(<ExportDialog config={config} onClose={close} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Start export" }));
    fireEvent.click(screen.getByRole("button", { name: "Start export" }));
    expect(api.startExport).toHaveBeenCalledTimes(1);
    expect((screen.getByRole("button", { name: "Close" }) as HTMLButtonElement).disabled).toBe(true);
    await user.keyboard("{Escape}");
    expect(close).not.toHaveBeenCalled();
    await act(async () => start.resolve({ ok: false, code: "OFFLINE_MEDIA", message: "Restore source" }));
    expect(screen.getByRole("alert").textContent).toContain("Restore source");
    await user.keyboard("{Escape}");
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("keeps running export nondismissible and restores usable focus when controls change", async () => {
    correlatedStart({ state: "running", percent: 0 });
    vi.mocked(api.cancelExport).mockImplementation(async () => ({ ok: true, data: { state: "cancelled", percent: 0, attemptId: exportAttemptId() } }));
    const close = vi.fn();
    render(<ExportDialog config={config} onClose={close} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Start export" }));
    await user.keyboard("{Tab}");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel export" }));
    await user.keyboard("{Escape}");
    expect(close).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancel export" }));
    expect(screen.getByRole("status").textContent).toContain("cancelled");
    await user.keyboard("{Escape}");
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("explains muted audio-only export and opens the MP4 dialog after confirmed Unmute", async () => {
    render(<ControlHints />);
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Music", kind: "audio", mediaMode: "reference", sourcePath: "C:\\Music.wav",
      contentHash: "hash", durationFrames: 2000, fps: { num: 1000, den: 1 }, width: null, height: null, hasAudio: true, proxyPath: null }];
    project.tracks = [{ id: "t", kind: "audio", order: 0, muted: true, locked: false, clips: [
      { id: "c", assetId: "a", timelineStart: 0, sourceIn: 0, sourceOut: 60, speed: 1, audioLinked: true },
    ] }];
    vi.mocked(api.sendCommands).mockImplementation(async (_config, commands) => {
      const applied = applyCommands(project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      return { ok: true, data: { project: applied.project, inverse: applied.inverse } };
    });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const button = screen.getByRole("button", { name: "Export" });
    expect(button).toHaveProperty("disabled", true);
    fireEvent.focus(screen.getByRole("group", { name: "Export unavailable" }));
    expect(screen.getByRole("tooltip").textContent).toContain("Select Unmute");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Unmute audio track 1" }));
    await waitFor(() => expect(button).toHaveProperty("disabled", false));
    await user.click(button);
    expect(screen.getByRole("dialog")).toBeDefined();
  });

  it("prevents actual editor edit/play shortcuts behind export and restores them after close", async () => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
      contentHash: "hash", durationFrames: 60, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: false, proxyPath: null }];
    project.tracks = [{ id: "t", kind: "video", order: 0, muted: false, locked: false, clips: [
      { id: "c", assetId: "a", timelineStart: 0, sourceIn: 0, sourceOut: 60, speed: 1, audioLinked: true },
    ] }];
    vi.mocked(api.sendCommands).mockResolvedValue({ ok: true, data: { project, inverse: [] } });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    const user = userEvent.setup();
    const content = document.querySelector<HTMLElement>(".tl-content")!;
    Object.defineProperty(content, "setPointerCapture", { configurable: true, value: vi.fn() });
    // Track labels occupy the first 160px; seek to x=220 so the playhead is inside the clip and Split is valid.
    fireEvent(content, new MouseEvent("pointerdown", { bubbles: true, button: 0, clientX: 220 }));
    fireEvent(content, new MouseEvent("pointerup", { bubbles: true, button: 0, clientX: 220 }));
    fireEvent.pointerDown(content.querySelector("[data-clip-id]")!, { button: 0, clientX: 220, pointerId: 1 });
    await user.click(screen.getByRole("button", { name: "Export" }));
    const dialog = screen.getByRole("dialog");
    expect(api.reviewExport).toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "s", code: "KeyS" });
    fireEvent.keyDown(window, { key: "Delete", code: "Delete" });
    fireEvent.keyDown(window, { key: " ", code: "Space" });
    await user.keyboard("s{Delete}");
    expect(api.sendCommands).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Play" })).toBeDefined();
    await user.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Export" }));
    await user.keyboard("s");
    await waitFor(() => expect(api.sendCommands).toHaveBeenCalledTimes(1));
    expect(vi.mocked(api.sendCommands).mock.calls[0]![1][0]).toMatchObject({ type: "SplitClip", clipId: "c" });
    await user.keyboard("{Delete}");
    await waitFor(() => expect(api.sendCommands).toHaveBeenCalledTimes(2));
  });

  it("surfaces and retries failed media-status refresh before updating offline badges", async () => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
      contentHash: "hash", durationFrames: 60, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: false, proxyPath: null }];
    vi.mocked(api.getMediaStatus)
      .mockResolvedValueOnce({ ok: false, code: "UNREACHABLE", message: "Engine offline." })
      .mockResolvedValueOnce({ ok: true, data: { projectId: project.id, offline: [{ assetId: "a", name: "Video", path: "C:\\Video.mp4" }] } });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("[UNREACHABLE]"));
    fireEvent.click(screen.getByRole("button", { name: "Refresh media status" }));
    await waitFor(() => expect(screen.getByText("Offline")).toBeDefined());
    expect(api.getMediaStatus).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("preserves last-known offline media status across a failed refresh and retry", async () => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
      contentHash: "hash", durationFrames: 60, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: false, proxyPath: null }];
    const offline = [{ assetId: "a", name: "Video", path: "C:\\Video.mp4" }];
    vi.mocked(api.getMediaStatus)
      .mockResolvedValueOnce({ ok: true, data: { projectId: project.id, offline } })
      .mockResolvedValueOnce({ ok: false, code: "UNREACHABLE", message: "Engine offline." })
      .mockResolvedValueOnce({ ok: true, data: { projectId: project.id, offline } });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByText("Offline")).toBeDefined());

    fireEvent.click(screen.getByRole("button", { name: "Refresh status" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("[UNREACHABLE]"));
    expect(screen.getByText("Offline")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Refresh media status" }));
    await waitFor(() => expect(api.getMediaStatus).toHaveBeenCalledTimes(3));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(screen.getByText("Offline")).toBeDefined();
  });

  it("does not apply offline status returned for another active project", async () => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
      contentHash: "hash", durationFrames: 60, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: false, proxyPath: null }];
    vi.mocked(api.getMediaStatus).mockResolvedValueOnce({
      ok: true,
      data: { projectId: "another-project", offline: [{ assetId: "a", name: "Video", path: "C:\\Video.mp4" }] },
    });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("different project"));
    expect(screen.queryByText("Offline")).toBeNull();
  });

  it("ignores media-status responses from a previous engine configuration", async () => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
      contentHash: "hash", durationFrames: 60, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: false, proxyPath: null }];
    const oldSnapshot = deferred<Awaited<ReturnType<typeof api.getMediaStatus>>>();
    vi.mocked(api.getMediaStatus)
      .mockReturnValueOnce(oldSnapshot.promise)
      .mockResolvedValueOnce({ ok: true, data: { projectId: project.id, offline: [] } });
    const view = render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    await waitFor(() => expect(api.getMediaStatus).toHaveBeenCalledOnce());

    view.rerender(<Editor config={{ ...config, url: "http://new-engine" }} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    await waitFor(() => expect(api.getMediaStatus).toHaveBeenCalledTimes(2));
    await act(async () => oldSnapshot.resolve({
      ok: true,
      data: { projectId: project.id, offline: [{ assetId: "a", name: "Video", path: "C:\\Video.mp4" }] },
    }));

    expect(screen.queryByText("Offline")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("ignores an offline snapshot for an older asset revision in the same project", async () => {
    const project = structuredClone(response.project);
    project.assets = [{ id: "a", name: "Video", kind: "video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
      contentHash: "old-hash", durationFrames: 60, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: false, proxyPath: null }];
    const oldSnapshot = deferred<Awaited<ReturnType<typeof api.getMediaStatus>>>();
    const updatedProject = { ...project, assets: project.assets.map((asset) => ({ ...asset, contentHash: "new-hash" })) };
    vi.mocked(api.getMediaStatus)
      .mockReturnValueOnce(oldSnapshot.promise)
      .mockResolvedValueOnce({ ok: true, data: { projectId: project.id, offline: [] } });
    vi.mocked(api.importFiles).mockResolvedValueOnce({
      ok: true,
      data: { project: updatedProject, imported: [{ assetId: "a", name: "Video" }], failed: [] },
    });
    bridge({ pickMedia: vi.fn().mockResolvedValue(["C:\\Video.mp4"]) });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    await waitFor(() => expect(api.getMediaStatus).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "Import media" }));
    await waitFor(() => expect(api.getMediaStatus).toHaveBeenCalledTimes(2));
    await act(async () => oldSnapshot.resolve({
      ok: true,
      data: { projectId: project.id, offline: [{ assetId: "a", name: "Video", path: "C:\\Video.mp4" }] },
    }));
    expect(screen.queryByText("Offline")).toBeNull();
  });

  it("shows failed authoritative project refresh and adopts state only after retry succeeds", async () => {
    const project = structuredClone(response.project);
    const refreshedProject = { ...project, name: "Refreshed project" };
    vi.mocked(api.getProject)
      .mockResolvedValueOnce({ ok: false, code: "UNREACHABLE", message: "Engine offline." })
      .mockResolvedValueOnce({
        ok: true, data: { folder: response.folder, project: refreshedProject, recoveredFromBackup: false },
      });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    await act(async () => proxyHook.onDone?.());
    expect((await screen.findByRole("alert")).textContent).toContain("[UNREACHABLE]");
    expect(screen.getByText("Demo")).toBeDefined();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Refresh project" })));
    expect(await screen.findByText("Refreshed project")).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(api.getProject).toHaveBeenCalledTimes(2);
  });
});

describe("Editor refresh recovery", () => {
  it("surfaces a stale project refresh after a confirmed edit and allows reconciliation", async () => {
    const project = structuredClone(response.project);
    const oldRefresh = deferred<Awaited<ReturnType<typeof api.getProject>>>();
    let editedProject = project;
    vi.mocked(api.getProject).mockReturnValueOnce(oldRefresh.promise);
    vi.mocked(api.sendCommands).mockImplementationOnce(async (_config, commands) => {
      const applied = applyCommands(project, commands);
      if (!applied.ok) throw new Error(applied.error.message);
      editedProject = { ...applied.project, updatedAt: "2099-01-01T00:00:00.000Z" };
      return { ok: true, data: { project: editedProject, inverse: applied.inverse } };
    });
    render(<Editor config={config} project={project} folder={response.folder} health={health} onClose={vi.fn()} />);
    await act(async () => proxyHook.onDone?.());
    fireEvent.click(screen.getByRole("button", { name: "Add track" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Visual" }));
    await waitFor(() => expect(api.sendCommands).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.getByRole("button", { name: "Select overlay track 1" })).toBeDefined());

    await act(async () => oldRefresh.resolve({
      ok: true, data: { folder: response.folder, project, recoveredFromBackup: false },
    }));
    expect(screen.getByRole("button", { name: "Select overlay track 1" })).toBeDefined();
    expect(screen.getByRole("alert").textContent).toContain("project changed while refreshing");

    vi.mocked(api.getProject).mockResolvedValueOnce({
      ok: true, data: { folder: response.folder, project: editedProject, recoveredFromBackup: false },
    });
    fireEvent.click(screen.getByRole("button", { name: "Refresh project" }));
    await waitFor(() => expect(api.getProject).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("button", { name: "Select overlay track 1" })).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
