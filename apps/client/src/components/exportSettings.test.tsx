// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createEmptyProject } from "@ve/timeline-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_EXPORT_SETTINGS, resolveExportSettings } from "@ve/schema";
import * as api from "../projectApi.js";
import { ExportDialog } from "./ExportDialog.js";

vi.mock("../projectApi.js", () => ({
  exportTicket: vi.fn(), openExportReview: vi.fn(), closeExportReview: vi.fn(), reviewExport: vi.fn(), startReviewedExport: vi.fn(),
  startExport: vi.fn(), getExport: vi.fn(), cancelExport: vi.fn(), recordUnknownEditError: vi.fn(),
}));
const config = { url: "http://engine", token: "test" };
const projectSettings = { width: 1080, height: 1920, fps: { num: 30, den: 1 } };
beforeEach(() => {
  vi.resetAllMocks();
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute("open", ""); } },
    close: { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute("open"); } },
  });
  vi.mocked(api.recordUnknownEditError).mockResolvedValue({ ok: true, data: { records: [], capacityReached: false } });
});
afterEach(cleanup);
const select = (name: string, value: string) => fireEvent.change(screen.getByRole("combobox", { name }), { target: { value } });
const settingsGroup = () => screen.getByText(/^(Output settings|Next export settings)$/).closest("fieldset")!;

describe("export settings form", () => {
  it("uses reviewed subtitle counts and separates a completed SRT from the next MP4", async () => {
    const project = createEmptyProject({ id: "p", name: "Test", ...projectSettings });
    project.captionCues = [{ id: "cue", start: 0, end: 30, text: "Hello" }];
    vi.mocked(api.exportTicket).mockResolvedValue({ ok: true, data: { generation: 1, sequence: 1 } });
    vi.mocked(api.openExportReview).mockResolvedValue({ ok: true, data: { dialogId: "dialog" } });
    vi.mocked(api.reviewExport).mockImplementation(async (_, dialogId, revision, settings, delivery) => ({
      ok: true, data: { dialogId, revision, token: "review", blocked: false, totalFrames: 90,
        outputFps: projectSettings.fps, missed: [],
        captionCount: settings.burnCaptions && !delivery?.overrides?.length ? 1 : 0,
        files: delivery?.srt === "combined" ? [{ name: "Combined", count: 1 }] : [] },
    }));
    render(<ExportDialog config={config} project={project} folder="folder" projectSettings={projectSettings}
      captionCount={1} onClose={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Export" })).toBeDefined();
    const summary = screen.getByLabelText("Output summary");
    fireEvent.click(screen.getByLabelText("Burn in captions"));
    await screen.findByText("1 subtitle cue selected for burn-in");
    fireEvent.click(screen.getByLabelText("Burn into MP4"));
    await screen.findByText("No subtitle cues to burn in.");
    expect(summary.textContent).not.toContain("Saved captions will be burned");
    select("Subtitle files", "combined");
    await screen.findByText("2 files");
    expect(summary.textContent).toContain("SRT 1 · Combined · 1 cue");
    fireEvent.click(screen.getByLabelText("Include MP4"));
    await screen.findByText("1 file");
    expect(summary.textContent).toContain("Subtitles only");
    expect(summary.textContent).not.toMatch(/MP4|Duration|burn-in/);
    expect(api.startReviewedExport).not.toHaveBeenCalled();
    vi.mocked(api.startReviewedExport).mockImplementationOnce(async (_, attemptId) => ({
      ok: true, data: { state: "done", percent: 100, attemptId, outputPath: "captions.srt",
        outputPaths: ["captions.srt"], settings: resolveExportSettings(projectSettings) },
    }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
    expect(screen.getByText("captions.srt")).toBeDefined();
    fireEvent.click(screen.getByText("Export options"));
    fireEvent.click(screen.getByLabelText("Include MP4"));
    await screen.findByText("2 files");
    expect(summary.textContent).toContain("Subtitles only · SRT");
    expect(summary.textContent).toContain("1 file created.");
    expect(screen.getByLabelText("Next video settings").textContent).toContain("MP4");
    expect(api.startReviewedExport).toHaveBeenCalledTimes(1);
  });

  it("retries a failed review and reconciles a lost reviewed start without resubmission", async () => {
    const project = createEmptyProject({ id: "p", name: "Preview", ...projectSettings });
    vi.mocked(api.exportTicket).mockResolvedValue({ ok: true, data: { generation: 1, sequence: 1 } });
    vi.mocked(api.openExportReview).mockResolvedValue({ ok: true, data: { dialogId: "dialog" } });
    vi.mocked(api.reviewExport).mockResolvedValueOnce({ ok: false, code: "REQUEST_TIMEOUT", message: "Timeout" })
      .mockImplementation(async (_, dialogId, revision) => ({ ok: true, data: { dialogId, revision, token: "safe",
        blocked: false, totalFrames: 30, captionCount: 0, outputFps: projectSettings.fps, missed: [] } }));
    vi.mocked(api.startReviewedExport).mockResolvedValue({ ok: false, code: "REQUEST_TIMEOUT", message: "Timeout" });
    const { unmount } = render(<ExportDialog config={config} project={project} folder="folder"
      projectSettings={projectSettings} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Retry review" }));
    const start = screen.getByRole("button", { name: "Start export" });
    await waitFor(() => expect(start).toHaveProperty("disabled", false));
    fireEvent.click(start);
    const check = await screen.findByRole("button", { name: "Check export status" });
    const attemptId = vi.mocked(api.startReviewedExport).mock.calls[0]![1];
    expect(api.startReviewedExport).toHaveBeenCalledWith(config, attemptId, DEFAULT_EXPORT_SETTINGS, "safe", false);
    vi.mocked(api.getExport).mockResolvedValue({ ok: true, data: { state: "done", percent: 100, attemptId, outputPath: "output.mp4" } });
    fireEvent.click(check);
    await screen.findByRole("button", { name: "Export again" });
    expect(api.startReviewedExport).toHaveBeenCalledTimes(1);
    expect(api.startExport).not.toHaveBeenCalled();
    unmount();
    expect(api.closeExportReview).toHaveBeenCalledWith(config, "dialog");
  });

  it("reviews the current choices, restores project rate without starting and recovers a rejected warning start", async () => {
    const project = createEmptyProject({ id: "p", name: "Preview", ...projectSettings });
    vi.mocked(api.exportTicket).mockResolvedValue({ ok: true, data: { generation: 1, sequence: 1 } });
    vi.mocked(api.openExportReview).mockResolvedValue({ ok: true, data: { dialogId: "dialog" } });
    vi.mocked(api.reviewExport).mockImplementation(async (_, dialogId, revision, settings) => ({
      ok: true, data: { dialogId, revision, token: "review-" + revision, blocked: false, totalFrames: 8,
        captionCount: settings.burnCaptions ? 1 : 0, outputFps: resolveExportSettings(projectSettings, settings).fps,
        missed: settings.burnCaptions && settings.frameRate === "24" ? [{ id: "short", start: 2 }] : [] },
    }));
    vi.mocked(api.startReviewedExport).mockResolvedValueOnce({ ok: false, code: "REVIEW_REQUIRED", message: "Expired" });
    render(<ExportDialog config={config} project={project} folder="folder" projectSettings={projectSettings} captionCount={1} onClose={vi.fn()} />);
    const button = (name: string) => screen.getByRole("button", { name });
    expect(button("Start export")).toHaveProperty("disabled", true);
    await waitFor(() => expect(button("Start export")).toHaveProperty("disabled", false));
    fireEvent.click(screen.getByRole("checkbox", { name: "Burn in captions" }));
    select("Frame rate", "24");
    await screen.findByText("1 caption may disappear at 24 fps.");
    fireEvent.click(button("Use project rate (30 fps)"));
    await waitFor(() => expect(button("Start export")).toHaveProperty("disabled", false));
    expect(api.startReviewedExport).not.toHaveBeenCalled();
    select("Frame rate", "24");
    fireEvent.click(await screen.findByRole("button", { name: "Export with warnings" }));
    await screen.findByText("Export review expired");
    await waitFor(() => expect(button("Export with warnings")).toHaveProperty("disabled", false));
    expect(api.startReviewedExport).toHaveBeenCalledWith(config, expect.any(String),
      expect.objectContaining({ burnCaptions: true, frameRate: "24" }), "review-5", true);
    expect(api.reviewExport).toHaveBeenCalledTimes(6);
    expect(api.startExport).not.toHaveBeenCalled();
    expect(screen.queryByText("Check export status")).toBeNull();
  });

  it("keeps saved captions out of export by default and explains opt-in burn-in", () => {
    render(<ExportDialog config={config} projectSettings={projectSettings} captionCount={2} onClose={vi.fn()} />);
    const notice = screen.getByRole("status");
    expect(notice.textContent).toContain("Captions are not included in the video unless Burn in captions is enabled.");
    expect(screen.queryByText("Subtitle files")).toBeNull();
    const burnCaptions = screen.getByRole("checkbox", { name: "Burn in captions" }) as HTMLInputElement;
    expect(burnCaptions.checked).toBe(false);
    fireEvent.click(burnCaptions);
    expect(screen.getByRole("status").textContent).toContain("Saved captions will be burned into the video.");
    expect(screen.getByRole("status").textContent).toContain("Later cues extend the video over black");
    expect(api.startExport).not.toHaveBeenCalled();
  });
  it("defaults to project settings and standard quality", () => {
    render(<ExportDialog config={config} projectSettings={projectSettings} onClose={vi.fn()} />);
    expect((screen.getByRole("combobox", { name: "Frame rate" }) as HTMLSelectElement).value).toBe("project");
    expect((screen.getByRole("combobox", { name: "Resolution" }) as HTMLSelectElement).value).toBe("project");
    expect((screen.getByRole("combobox", { name: "Quality" }) as HTMLSelectElement).value).toBe("standard");
    expect(screen.getByLabelText("Export settings summary").textContent).toContain("1080 x 1920, 30 fps, standard quality (CRF 20)");
  });
  it("summarizes portrait presets and exact fractional fps, explains upscaling and submits settings", async () => {
    vi.mocked(api.startExport).mockImplementationOnce(async (_config, attemptId, _fetch, settings) => ({
      ok: true, data: { state: "running", percent: 0, attemptId, settings: resolveExportSettings(projectSettings, settings) },
    }));
    render(<ExportDialog config={config} projectSettings={projectSettings} onClose={vi.fn()} />);
    select("Resolution", "4k"); select("Frame rate", "59.94"); select("Quality", "high");
    expect(screen.getByText(/Upscaling increases output pixels/)).toBeDefined();
    expect(screen.getByText(/Higher fps repeats frames/)).toBeDefined();
    expect(screen.getByLabelText("Export settings summary").textContent).toContain("2160 x 3840, 59.94 (60000/1001) fps, high quality (CRF 18)");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
    expect(api.startExport).toHaveBeenCalledWith(config, expect.any(String), undefined, {
      ...DEFAULT_EXPORT_SETTINGS, resolution: "4k", frameRate: "59.94", quality: "high",
    });
    expect(settingsGroup().disabled).toBe(true);
    expect(screen.getByLabelText("Export settings summary").textContent).toContain("This attempt");
  });
  it("keeps settings frozen after a lost reply and adopts the recovered attempt's settings without resubmitting", async () => {
    vi.mocked(api.startExport).mockResolvedValueOnce({ ok: false, code: "REQUEST_TIMEOUT", message: "lost reply" });
    render(<ExportDialog config={config} projectSettings={projectSettings} onClose={vi.fn()} />);
    select("Frame rate", "60");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
    expect(settingsGroup().disabled).toBe(true);
    const attemptId = vi.mocked(api.startExport).mock.calls[0]![1];
    const recovered = resolveExportSettings(projectSettings, { ...DEFAULT_EXPORT_SETTINGS, frameRate: "60" });
    vi.mocked(api.getExport).mockResolvedValueOnce({ ok: true, data: { state: "done", percent: 100, attemptId, settings: recovered } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check export status" })));
    expect(screen.getByLabelText("Export settings summary").textContent).toContain("60 fps");
    expect(settingsGroup().disabled).toBe(false);
    select("Frame rate", "24");
    expect(screen.getByLabelText("Export settings summary").textContent).toContain("60 fps");
    expect(api.startExport).toHaveBeenCalledTimes(1);
  });
  it("uses the busy attempt's resolved settings rather than the current draft", async () => {
    vi.mocked(api.startExport).mockResolvedValueOnce({ ok: false, code: "EXPORT_BUSY", message: "busy" });
    render(<ExportDialog config={config} projectSettings={projectSettings} onClose={vi.fn()} />);
    select("Frame rate", "60"); select("Quality", "high");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
    const active = resolveExportSettings(projectSettings, { ...DEFAULT_EXPORT_SETTINGS, frameRate: "24", resolution: "720p" });
    vi.mocked(api.getExport).mockResolvedValueOnce({ ok: true, data: {
      state: "running", percent: 40, attemptId: "00000000-0000-4000-8000-000000000022", settings: active,
    } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check active export" })));
    expect(screen.getByLabelText("Export settings summary").textContent).toContain("720 x 1280, 24 fps, standard");
    expect(screen.getByLabelText("Output summary").textContent).toContain("Output file choices are unavailable");
    expect(screen.getByLabelText("Output summary").textContent).not.toContain("MP4");
    expect(api.startExport).toHaveBeenCalledTimes(1);
    expect(settingsGroup().disabled).toBe(true);
  });
  it("keeps a rejected settings request actionable and permits a corrected explicit retry", async () => {
    vi.mocked(api.startExport).mockResolvedValueOnce({ ok: false, code: "INVALID_EXPORT_SETTINGS", message: "unsupported" });
    render(<ExportDialog config={config} projectSettings={projectSettings} onClose={vi.fn()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Start export" })));
    expect(screen.getByRole("alert").textContent).toContain("These export settings are not supported");
    expect(settingsGroup().disabled).toBe(false);
    expect(screen.getByRole("button", { name: "Export again" })).toBeDefined();
    expect(api.getExport).not.toHaveBeenCalled();
    expect(api.recordUnknownEditError).not.toHaveBeenCalled();
  });
});
