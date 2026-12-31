import { observeTransport } from "../diagnosticEvents.js";
import { createDiagnosticRecorder } from "../diagnosticRecorder.js";
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode, useState, type ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { animatedTransform, fittedSize, type Clip, type Project, type ProxyState } from "@ve/schema";
import { createEmptyProject } from "@ve/timeline-core";
import { PlayheadClock, type Scheduler } from "../clock.js";
import { Preview as PreviewComponent, PreviewExperiments } from "./Preview.js";
import { recordUnknownEditError } from "../projectApi.js";
import { newTextClip, newTextTrack } from "../textOps.js";
import { segmentGroups } from "../segmentPreview.js";

vi.mock("../projectApi.js", () => ({ recordUnknownEditError: vi.fn() }));

function Preview(props: Omit<ComponentProps<typeof PreviewComponent>, "experiments">) {
  const [endFrame, setEndFrame] = useState(false);
  const [conservativeEndFrame, setConservativeEndFrame] = useState(false);
  const [segments, setSegments] = useState(false);
  const [timings, setTimings] = useState(false);
  const [warmPlayback, setWarmPlayback] = useState(false);
  const [diagnosticsTarget, setDiagnosticsTarget] = useState<HTMLDivElement | null>(null);
  const experiments = { endFrame, conservativeEndFrame, segments, timings, warmPlayback };
  return <>
    <PreviewExperiments clock={props.clock} folder={props.folder} experiments={experiments}
      onEndFrameChange={setEndFrame} onConservativeEndFrameChange={setConservativeEndFrame}
      onSegmentsChange={setSegments} onTimingsChange={setTimings} onWarmPlaybackChange={setWarmPlayback} />
    <div aria-label="Developer console fixture" ref={setDiagnosticsTarget} />
    <PreviewComponent {...props} experiments={experiments} diagnosticsTarget={diagnosticsTarget} />
  </>;
}

const fps = { num: 30, den: 1 };
const clip = (id: string, at: number, start: number, end: number): Clip => ({
  id, assetId: "a", timelineStart: at, sourceIn: start, sourceOut: end, speed: 1, audioLinked: true,
});

describe("experimental short segments", () => {
  let createUrl: Mock;
  let revokeUrl: Mock;
  beforeEach(() => {
    let number = 0;
    createUrl = vi.fn(() => `blob:segment-${++number}`);
    revokeUrl = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createUrl });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeUrl });
    const times = new WeakMap<HTMLMediaElement, number>();
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockImplementation(function (this: HTMLMediaElement) {
      return times.get(this) ?? 0;
    });
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set").mockImplementation(function (this: HTMLMediaElement, value: number) {
      times.set(this, value);
    });
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/project/segment-preview") && init?.method !== "POST") {
        return new Response(JSON.stringify({ projectId: "p", generation: 1, segments: [] }), { status: 200 });
      }
      if (url.endsWith("/project/segment-preview") && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as { segments: unknown[] };
        return new Response(JSON.stringify({ projectId: "p", generation: 1, segments: body.segments.map((_, index) =>
          ({ key: String(index + 1).repeat(64), state: "ready" })) }), { status: 200 });
      }
      if (url.includes("/media/segment/")) return new Response("synthetic", { status: 200 });
      throw new Error("Unexpected request");
    }));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(URL, "createObjectURL");
    Reflect.deleteProperty(URL, "revokeObjectURL");
  });

  it("prepares upcoming cuts while paused, maps local time and falls back on decode failure", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const p = project(clip("first", 0, 0, 30), clip("next", 30, 60, 90));
    clock.configure(fps, 60);
    const view = render(<StrictMode><Preview project={p} clock={clock} folder="C:\\Project" config={{ url: "http://engine", token: "test" }} /></StrictMode>);
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    await waitFor(() => {
      const videos = view.container.querySelectorAll("video");
      expect(videos).toHaveLength(2);
      expect(videos[0]!.getAttribute("src")).toMatch(/^blob:/);
      expect(videos[1]!.getAttribute("src")).toMatch(/^blob:/);
    });
    const next = view.container.querySelectorAll("video")[1]!;
    expect(next.currentTime).toBe(0);
    act(() => clock.play());
    act(() => clock.seek(30));
    expect(view.container.querySelector("video")).toBe(next);
    expect(next.currentTime).toBe(0);
    fireEvent.error(next);
    expect(next.getAttribute("src")).toContain("/proxy");
    expect(next.currentTime).toBe(2);
    expect(clock.playing).toBe(true);
    expect(warning).toHaveBeenCalledWith("Experimental segment playback failed; using the existing preview source.");
    view.unmount();
    expect(revokeUrl).toHaveBeenCalled();
  });

  it("does not replace an active source when a segment becomes ready during playback", async () => {
    let resolveDownload!: () => void;
    const pending = new Promise<void>((resolve) => { resolveDownload = resolve; });
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/project/segment-preview") && init?.method !== "POST") {
        return new Response(JSON.stringify({ projectId: "p", generation: 1, segments: [] }));
      }
      if (url.endsWith("/project/segment-preview") && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as { segments: unknown[] };
        return new Response(JSON.stringify({ projectId: "p", generation: 1, segments: body.segments.map(() =>
          ({ key: "a".repeat(64), state: "ready" })) }));
      }
      if (url.includes("/media/segment/")) { await pending; return new Response("synthetic"); }
      throw new Error("Unexpected request");
    });
    const p = project(clip("first", 0, 60, 90));
    clock.configure(fps, 30);
    const view = render(<Preview project={p} clock={clock} folder="C:\\Project" config={{ url: "http://engine", token: "test" }} />);
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/media/segment/"))).toBe(true));
    const video = view.container.querySelector("video")!;
    act(() => clock.play());
    await act(async () => { resolveDownload(); await pending; });
    await waitFor(() => expect(createUrl).toHaveBeenCalled());
    expect(video.getAttribute("src")).toContain("/proxy");
    act(() => clock.pause());
    await waitFor(() => expect(video.getAttribute("src")).toMatch(/^blob:/));
    expect(video.currentTime).toBe(0);
  });

  it("identifies long contiguous groups for paused windows without changing short groups", () => {
    const p = project(clip("first", 0, 0, 180), clip("continuous", 180, 180, 330),
      clip("short", 330, 400, 460));
    const groups = segmentGroups(p);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.window).toEqual({ sourceIn: 0, sourceOut: 330, speed: 1 });
    expect(groups[1]?.request).toEqual({ assetId: "a", startSeconds: 400 / 30, durationSeconds: 2 });
  });

  it("uses a paused window only within its range and falls back while the next window prepares", async () => {
    let resolveNext!: () => void;
    const pending = new Promise<void>((resolve) => { resolveNext = resolve; });
    const fetchMock = vi.mocked(fetch);
    const defaultFetch = fetchMock.getMockImplementation()!;
    let downloads = 0;
    fetchMock.mockImplementation(async (input, init) => {
      if (String(input).includes("/media/segment/") && ++downloads === 2) await pending;
      return defaultFetch(input, init);
    });
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockImplementation(function (this: HTMLMediaElement) {
      return this.getAttribute("src")?.startsWith("blob:") ? 5 : 60;
    });
    const p = project(clip("first", 0, 0, 180), clip("continuous", 180, 180, 330));
    clock.configure(fps, 330);
    act(() => clock.seek(30));
    const view = render(<Preview project={p} clock={clock} folder="C:\\Project" config={{ url: "http://engine", token: "test" }} />);
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    const video = view.container.querySelector("video")!;
    await waitFor(() => {
      expect(video.getAttribute("src")).toMatch(/^blob:/);
      expect(screen.getByText("Paused segment source")).toBeDefined();
    });
    expect(view.container.querySelector(".preview-content")?.textContent).not.toContain("Paused segment source");
    expect(video.currentTime).toBeCloseTo(1);
    const posts = () => fetchMock.mock.calls.filter(([url, init]) =>
      String(url).endsWith("/project/segment-preview") && init?.method === "POST");
    const first = JSON.parse(String(posts().at(-1)?.[1]?.body)) as { segments: { startSeconds: number; durationSeconds: number }[] };
    expect(first.segments[0]).toMatchObject({ startSeconds: 0, durationSeconds: 5 });

    act(() => clock.seek(150));
    expect(video.getAttribute("src")).toContain("/proxy");
    expect(screen.queryByText("Paused segment source")).toBeNull();
    expect(video.currentTime).toBeCloseTo(5);
    await waitFor(() => expect(downloads).toBe(2));
    await act(async () => { resolveNext(); await pending; });
    await waitFor(() => expect(video.getAttribute("src")).toMatch(/^blob:/));
    expect(video.currentTime).toBeCloseTo(0);
    const next = JSON.parse(String(posts().at(-1)?.[1]?.body)) as { segments: { startSeconds: number; durationSeconds: number }[] };
    expect(next.segments[0]).toMatchObject({ startSeconds: 5, durationSeconds: 5 });
  });

  it("returns to the existing source and holds playback until it is ready", async () => {
    let readiness = 4;
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockImplementation(function (this: HTMLMediaElement) {
      return this.tagName === "VIDEO" ? readiness : 4;
    });
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(5);
    const p = project(clip("long", 0, 0, 330));
    p.assets.push({ ...p.assets[0]!, id: "audio", kind: "audio", proxyPath: null });
    p.tracks.push({ id: "audio-track", kind: "audio", order: 1, muted: false, locked: false,
      clips: [{ ...clip("audio-clip", 0, 0, 330), assetId: "audio" }] });
    clock.configure(fps, 330);
    act(() => clock.seek(149));
    const view = render(<Preview project={p} clock={clock} folder="C:\\Project" config={{ url: "http://engine", token: "test" }} />);
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    const video = view.container.querySelector("video")!;
    const audio = view.container.querySelector("audio")!;
    await waitFor(() => expect(video.getAttribute("src")).toMatch(/^blob:/));
    vi.mocked(HTMLMediaElement.prototype.pause).mockClear();
    readiness = 0;
    act(() => clock.play());
    expect(video.getAttribute("src")).toContain("/proxy");
    expect(screen.queryByText("Paused segment source")).toBeNull();
    expect(clock.playing).toBe(true);
    expect(clock.buffering).toBe(true);
    expect(vi.mocked(HTMLMediaElement.prototype.pause).mock.instances).toContain(audio);
    readiness = 4;
    fireEvent.loadedData(video);
    expect(clock.buffering).toBe(false);
    expect(clock.playing).toBe(true);
  });

  it("combines paused windows with a bounded playback-source final-frame preparation", async () => {
    let activeReady = 4;
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockImplementation(function (this: HTMLMediaElement) {
      return this.getAttribute("aria-label") === "Experimental prepared final frame" ? 4 : activeReady;
    });
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockImplementation(function (this: HTMLMediaElement) {
      return this.getAttribute("src")?.startsWith("blob:") ? 5 : 60;
    });
    const p = project(clip("long", 0, 0, 330), clip("next", 330, 600, 630), clip("later", 360, 700, 730));
    clock.configure(fps, 390);
    act(() => clock.seek(270));
    const view = render(<Preview project={p} clock={clock} folder="C:\\Project" config={{ url: "http://engine", token: "test" }} />);
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    const video = view.container.querySelector("video")!;
    await waitFor(() => expect(video.getAttribute("src")).toMatch(/^blob:/));
    const prepared = screen.getByLabelText("Experimental prepared final frame") as HTMLVideoElement;
    expect(view.container.querySelectorAll("video")).toHaveLength(3);
    expect(prepared.getAttribute("src")).toContain("/proxy");
    expect(prepared.currentTime).toBeCloseTo(329 / 30);
    fireEvent.seeked(prepared);
    activeReady = 0;
    act(() => clock.play());
    expect(video.getAttribute("src")).toContain("/proxy");
    expect(clock.buffering).toBe(true);
    activeReady = 4;
    fireEvent.loadedData(video);
    act(() => clock.seek(329));
    expect(prepared.classList.contains("hidden")).toBe(false);
    expect(prepared.currentTime).toBeCloseTo(329 / 30);
    act(() => clock.seek(330));
    expect(prepared.isConnected).toBe(false);
    expect(view.container.querySelectorAll("video")).toHaveLength(3);
    expect(screen.queryByLabelText("Experimental retained final frame")).toBeNull();
    view.unmount();
    expect(revokeUrl).toHaveBeenCalled();
  });

  it("uses a ready playback-source player and releases it after pausing and disabling", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockImplementation(function (this: HTMLMediaElement) {
      return this.getAttribute("src")?.startsWith("blob:") ? 5 : 60;
    });
    vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockReturnValue(true);
    const p = project(clip("long", 0, 0, 330), clip("next", 330, 600, 630));
    clock.configure(fps, 360);
    act(() => clock.seek(270));
    const view = render(<StrictMode><Preview project={p} clock={clock} folder="C:\\Project"
      config={{ url: "http://engine", token: "test" }} /></StrictMode>);
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    fireEvent.click(screen.getByLabelText("Experimental playback-source preparation"));
    const original = view.container.querySelector("video")!;
    await waitFor(() => expect(original.getAttribute("src")).toMatch(/^blob:/));
    const warm = await screen.findByLabelText("Experimental prepared playback source") as HTMLVideoElement;
    await waitFor(() => expect(warm.currentTime).toBeCloseTo(9));
    expect(warm.getAttribute("src")).toContain("/proxy");
    expect(warm.muted).toBe(true);
    fireEvent.seeked(warm);
    const finalFrame = screen.getByLabelText("Experimental prepared final frame");
    fireEvent.seeked(finalFrame);
    const seek = vi.mocked(Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "currentTime")!.set!);
    seek.mockClear();
    vi.mocked(HTMLMediaElement.prototype.play).mockClear();
    act(() => clock.play());
    expect(original.classList.contains("hidden")).toBe(true);
    expect(warm.classList.contains("hidden")).toBe(false);
    expect(vi.mocked(HTMLMediaElement.prototype.play).mock.instances).toContain(warm);
    expect(seek.mock.instances).not.toContain(warm);
    expect(clock.buffering).toBe(false);
    act(() => clock.seek(329));
    expect(finalFrame.classList.contains("hidden")).toBe(false);
    expect(warm.classList.contains("hidden")).toBe(true);
    act(() => clock.pause());
    expect(warm.classList.contains("hidden")).toBe(true);
    fireEvent.click(screen.getByLabelText("Experimental playback-source preparation"));
    expect(warm.isConnected).toBe(false);
    expect(warm.hasAttribute("src")).toBe(false);
    expect(clock.playing).toBe(false);
  });

  it("falls back when the extra player has not finished seeking to the latest position", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockImplementation(function (this: HTMLMediaElement) {
      return this.getAttribute("src")?.startsWith("blob:") ? 5 : 60;
    });
    const p = project(clip("long", 0, 0, 330), clip("next", 330, 600, 630));
    clock.configure(fps, 360);
    act(() => clock.seek(270));
    const view = render(<Preview project={p} clock={clock} folder="C:\\Project" config={{ url: "http://engine", token: "test" }} />);
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    fireEvent.click(screen.getByLabelText("Experimental playback-source preparation"));
    const original = view.container.querySelector("video")!;
    await waitFor(() => expect(original.getAttribute("src")).toMatch(/^blob:/));
    const warm = await screen.findByLabelText("Experimental prepared playback source") as HTMLVideoElement;
    await waitFor(() => expect(warm.currentTime).toBeCloseTo(9));
    act(() => clock.seek(271));
    expect(warm.currentTime).toBeCloseTo(271 / 30);
    act(() => clock.play());
    expect(warm.classList.contains("hidden")).toBe(true);
    expect(original.getAttribute("src")).toContain("/proxy");
    expect(original.classList.contains("hidden")).toBe(false);
  });

  it("falls back after a playback-source preparation error", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockImplementation(function (this: HTMLMediaElement) {
      return this.getAttribute("src")?.startsWith("blob:") ? 5 : 60;
    });
    const p = project(clip("long", 0, 0, 330));
    clock.configure(fps, 330);
    act(() => clock.seek(150));
    const view = render(<Preview project={p} clock={clock} folder="C:\\Project" config={{ url: "http://engine", token: "test" }} />);
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    fireEvent.click(screen.getByLabelText("Experimental playback-source preparation"));
    const original = view.container.querySelector("video")!;
    await waitFor(() => expect(original.getAttribute("src")).toMatch(/^blob:/));
    const warm = await screen.findByLabelText("Experimental prepared playback source") as HTMLVideoElement;
    await waitFor(() => expect(warm.currentTime).toBeCloseTo(5));
    fireEvent.seeked(warm);
    fireEvent.error(warm);
    expect(warning).toHaveBeenCalledWith("Experimental playback-source preparation failed; playback will use the normal source switch.");
    act(() => clock.play());
    expect(original.getAttribute("src")).toContain("/proxy");
    expect(warm.classList.contains("hidden")).toBe(true);
    expect(clock.playing).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("limits playback-source preparation to one active visual group", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(60);
    const p = project(clip("long", 0, 0, 330));
    p.tracks.push({ ...p.tracks[0]!, id: "other", order: 1, clips: [clip("other", 0, 0, 330)] });
    clock.configure(fps, 330);
    act(() => clock.seek(180));
    const view = render(<Preview project={p} clock={clock} folder="C:\\Project" config={{ url: "http://engine", token: "test" }} />);
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    fireEvent.click(screen.getByLabelText("Experimental playback-source preparation"));
    await waitFor(() => expect(screen.getAllByLabelText("Experimental prepared playback source")).toHaveLength(1));
    expect(view.container.querySelectorAll("video")).toHaveLength(4);
  });

  it("keeps the start barrier while the promoted playback player starts", async () => {
    let resolveWarm!: () => void;
    const paused = new WeakMap<HTMLMediaElement, boolean>();
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockImplementation(function (this: HTMLMediaElement) {
      return this.getAttribute("src")?.startsWith("blob:") ? 5 : 60;
    });
    vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockImplementation(function (this: HTMLMediaElement) {
      return paused.get(this) ?? true;
    });
    vi.mocked(HTMLMediaElement.prototype.pause).mockImplementation(function (this: HTMLMediaElement) {
      paused.set(this, true);
    });
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementation(function (this: HTMLMediaElement) {
      return this.getAttribute("aria-label") === "Experimental prepared playback source"
        ? new Promise<void>((resolve) => { resolveWarm = () => { paused.set(this, false); resolve(); }; })
        : Promise.resolve().then(() => { paused.set(this, false); });
    });
    const p = project(clip("long", 0, 0, 330));
    p.assets.push({ ...p.assets[0]!, id: "audio", kind: "audio", proxyPath: null });
    p.tracks.push({ id: "audio-track", kind: "audio", order: 1, muted: false, locked: false,
      clips: [{ ...clip("audio-clip", 0, 0, 330), assetId: "audio" }] });
    clock.configure(fps, 330);
    act(() => clock.seek(150));
    const view = render(<Preview project={p} clock={clock} folder="C:\\Project" config={{ url: "http://engine", token: "test" }} />);
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    fireEvent.click(screen.getByLabelText("Experimental playback-source preparation"));
    const original = view.container.querySelector("video")!;
    await waitFor(() => expect(original.getAttribute("src")).toMatch(/^blob:/));
    const warm = await screen.findByLabelText("Experimental prepared playback source") as HTMLVideoElement;
    await waitFor(() => expect(warm.currentTime).toBeCloseTo(5));
    fireEvent.seeked(warm);
    act(() => clock.play());
    expect(clock.starting).toBe(true);
    expect(warm.classList.contains("hidden")).toBe(false);
    await act(async () => { resolveWarm(); await Promise.resolve(); });
    expect(clock.starting).toBe(false);
  });

  it("does not restart a promoted player when its old play promise resolves after Pause", async () => {
    let resolveWarm!: () => void;
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockImplementation(function (this: HTMLMediaElement) {
      return this.getAttribute("src")?.startsWith("blob:") ? 5 : 60;
    });
    vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockReturnValue(true);
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementation(function (this: HTMLMediaElement) {
      return this.getAttribute("aria-label") === "Experimental prepared playback source"
        ? new Promise<void>((resolve) => { resolveWarm = resolve; }) : Promise.resolve();
    });
    const p = project(clip("long", 0, 0, 330));
    clock.configure(fps, 330);
    act(() => clock.seek(150));
    const view = render(<Preview project={p} clock={clock} folder="C:\\Project" config={{ url: "http://engine", token: "test" }} />);
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    fireEvent.click(screen.getByLabelText("Experimental playback-source preparation"));
    const original = view.container.querySelector("video")!;
    await waitFor(() => expect(original.getAttribute("src")).toMatch(/^blob:/));
    const warm = await screen.findByLabelText("Experimental prepared playback source") as HTMLVideoElement;
    await waitFor(() => expect(warm.currentTime).toBeCloseTo(5));
    fireEvent.seeked(warm);
    act(() => clock.play());
    expect(clock.starting).toBe(true);
    act(() => clock.pause());
    await act(async () => { resolveWarm(); await Promise.resolve(); });
    expect(clock.playing).toBe(false);
    expect(clock.starting).toBe(false);
    expect(warm.classList.contains("hidden")).toBe(true);
    expect(vi.mocked(HTMLMediaElement.prototype.pause).mock.instances).toContain(warm);
  });

  it("maps a trimmed sped-up long clip into its source-aligned window", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(5);
    const p = project({ ...clip("long", 10, 300, 660), speed: 2 });
    clock.configure(fps, 190);
    act(() => clock.seek(100));
    const view = render(<Preview project={p} clock={clock} folder="C:\\Project" config={{ url: "http://engine", token: "test" }} />);
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    const video = view.container.querySelector("video")!;
    await waitFor(() => expect(video.getAttribute("src")).toMatch(/^blob:/));
    expect(video.currentTime).toBeCloseTo(1);
    const posts = vi.mocked(fetch).mock.calls.filter(([url, init]) =>
      String(url).endsWith("/project/segment-preview") && init?.method === "POST");
    const body = JSON.parse(String(posts.at(-1)?.[1]?.body)) as { segments: { startSeconds: number; durationSeconds: number }[] };
    expect(body.segments[0]).toMatchObject({ startSeconds: 15, durationSeconds: 5 });
  });

  it("does not adopt a stale window when a newer seek completes first", async () => {
    let resolveOld!: () => void;
    const pending = new Promise<void>((resolve) => { resolveOld = resolve; });
    const fetchMock = vi.mocked(fetch);
    const defaultFetch = fetchMock.getMockImplementation()!;
    let downloads = 0;
    fetchMock.mockImplementation(async (input, init) => {
      if (String(input).includes("/media/segment/") && ++downloads === 1) await pending;
      return defaultFetch(input, init);
    });
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(5);
    const p = project(clip("long", 0, 0, 330));
    clock.configure(fps, 330);
    act(() => clock.seek(30));
    const view = render(<Preview project={p} clock={clock} folder="C:\\Project" config={{ url: "http://engine", token: "test" }} />);
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    const video = view.container.querySelector("video")!;
    await waitFor(() => expect(downloads).toBe(1));
    act(() => clock.seek(180));
    await waitFor(() => expect(video.getAttribute("src")).toMatch(/^blob:/));
    const current = video.getAttribute("src");
    expect(video.currentTime).toBeCloseTo(1);
    await act(async () => { resolveOld(); await pending; });
    expect(video.getAttribute("src")).toBe(current);
    expect(createUrl).toHaveBeenCalledTimes(1);
  });

  it("releases a paused window when the original source changes", async () => {
    let resolveNext!: () => void;
    const pending = new Promise<void>((resolve) => { resolveNext = resolve; });
    const fetchMock = vi.mocked(fetch);
    const defaultFetch = fetchMock.getMockImplementation()!;
    let downloads = 0;
    fetchMock.mockImplementation(async (input, init) => {
      if (String(input).includes("/media/segment/") && ++downloads === 2) await pending;
      return defaultFetch(input, init);
    });
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(5);
    const p = project(clip("long", 0, 0, 330));
    clock.configure(fps, 330);
    const props = { clock, folder: "C:\\Project", config: { url: "http://engine", token: "test" } };
    const view = render(<Preview {...props} project={p} />);
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    const video = view.container.querySelector("video")!;
    await waitFor(() => expect(video.getAttribute("src")).toMatch(/^blob:/));
    const oldUrl = video.getAttribute("src");
    const changed = project(clip("long", 0, 0, 330));
    changed.assets[0]!.sourcePath = "C:\\Replacement.mp4";
    view.rerender(<Preview {...props} project={changed} />);
    await waitFor(() => expect(video.getAttribute("src")).toContain("/proxy"));
    expect(revokeUrl).toHaveBeenCalledWith(oldUrl);
    await waitFor(() => expect(downloads).toBe(2));
    await act(async () => { resolveNext(); await pending; });
    await waitFor(() => expect(video.getAttribute("src")).toMatch(/^blob:/));
    expect(video.getAttribute("src")).not.toBe(oldUrl);
  });

  it("uses the fallback when a single project frame exceeds the segment limit", async () => {
    const p = project(clip("long", 0, 0, 2));
    p.settings.fps = { num: 1, den: 11 };
    clock.configure(p.settings.fps, 2);
    const view = render(<Preview project={p} clock={clock} folder="C:\\Project" config={{ url: "http://engine", token: "test" }} />);
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    await waitFor(() => {
      const posts = vi.mocked(fetch).mock.calls.filter(([url, init]) =>
        String(url).endsWith("/project/segment-preview") && init?.method === "POST");
      expect(posts.length).toBeGreaterThan(0);
      const body = JSON.parse(String(posts.at(-1)?.[1]?.body)) as { segments: unknown[] };
      expect(body.segments).toEqual([]);
    });
    expect(view.container.querySelector("video")?.getAttribute("src")).toContain("/proxy");
  });

  it("rejects a window whose decoded duration cannot reach the requested frame", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(3);
    const p = project(clip("long", 0, 0, 330));
    clock.configure(fps, 330);
    act(() => clock.seek(120));
    const view = render(<Preview project={p} clock={clock} folder="C:\\Project" config={{ url: "http://engine", token: "test" }} />);
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    const video = view.container.querySelector("video")!;
    await waitFor(() => expect(warning).toHaveBeenCalledWith(
      "Experimental segment is shorter than its requested range; using the existing preview source."));
    expect(video.getAttribute("src")).toContain("/proxy");
  });

  it("drops a stale segment immediately if its clip range changes while playing", async () => {
    const p = project(clip("first", 0, 60, 90));
    clock.configure(fps, 30);
    const props = { clock, folder: "C:\\Project", config: { url: "http://engine", token: "test" } };
    const view = render(<Preview {...props} project={p} />);
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    const video = view.container.querySelector("video")!;
    await waitFor(() => expect(video.getAttribute("src")).toMatch(/^blob:/));
    const oldUrl = video.getAttribute("src");
    act(() => clock.play());
    const updated = project(clip("first", 0, 65, 90));
    view.rerender(<Preview {...props} project={updated} />);
    await waitFor(() => expect(video.getAttribute("src")).toContain("/proxy"));
    expect(video.currentTime).toBeCloseTo(65 / 30);
    expect(revokeUrl).toHaveBeenCalledWith(oldUrl);
  });

  it("reports an unavailable experiment and keeps the original playback policy", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.mocked(fetch).mockResolvedValue(new Response("", { status: 503 }));
    const p = project(clip("first", 0, 0, 30));
    clock.configure(fps, 30);
    const view = render(<Preview project={p} clock={clock} folder="C:\\Project" config={{ url: "http://engine", token: "test" }} />);
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    await screen.findByText(/Segment preview is unavailable/);
    expect(view.container.querySelector("video")?.getAttribute("src")).toContain("/proxy");
  });

  it("falls back when a segment never becomes ready without losing the fallback's buffer hold", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    let readiness = 4;
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockImplementation(() => readiness);
    const p = project(clip("first", 0, 60, 90));
    clock.configure(fps, 30);
    const view = render(<Preview project={p} clock={clock} folder="C:\\Project" config={{ url: "http://engine", token: "test" }} />);
    fireEvent.click(screen.getByLabelText("Experimental short-segment preview"));
    const video = view.container.querySelector("video")!;
    await waitFor(() => expect(video.getAttribute("src")).toMatch(/^blob:/));
    vi.useFakeTimers();
    try {
      act(() => clock.play());
      readiness = 0;
      fireEvent.waiting(video);
      expect(clock.buffering).toBe(true);
      act(() => vi.advanceTimersByTime(5000));
      expect(video.getAttribute("src")).toContain("/proxy");
      expect(clock.buffering).toBe(true);
      readiness = 4;
      fireEvent.loadedData(video);
      expect(clock.buffering).toBe(false);
      expect(clock.playing).toBe(true);
    } finally { vi.useRealTimers(); }
  });
});
const project = (...clips: Clip[]): ReturnType<typeof createEmptyProject> => ({
  ...createEmptyProject({ id: "p", name: "Preview", fps, width: 640, height: 360 }),
  assets: [{
    id: "a", name: "Synthetic", kind: "video", mediaMode: "reference", sourcePath: "C:\\Synthetic.mp4",
    contentHash: "synthetic", durationFrames: 120, fps, width: 640, height: 360, hasAudio: true,
    proxyPath: "proxies/a.mp4",
  }],
  tracks: [{ id: "t", kind: "video", order: 0, muted: false, locked: false, clips }],
});

let clock: PlayheadClock;
let time: number;
let setTime: Mock<(value: number) => void>;
beforeEach(() => {
  vi.mocked(recordUnknownEditError).mockReset();
  vi.mocked(recordUnknownEditError).mockResolvedValue({ ok: true, data: { records: [], capacityReached: false } });
  const scheduler: Scheduler = { now: () => 0, request: () => 1, cancel: () => undefined };
  clock = new PlayheadClock(scheduler);
  time = 0;
  setTime = vi.fn((value: number) => { time = value; });
  vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockImplementation(() => time);
  vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set").mockImplementation(setTime);
  vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(4);
  vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(4);
  vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockReturnValue(false);
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
  vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  clock.dispose();
  vi.restoreAllMocks();
});
const show = (p: Project, duration: number) => {
  clock.configure(p.settings.fps, duration);
  return render(<Preview project={p} clock={clock} config={{ url: "http://engine", token: "synthetic" }} />);
};

describe("continuous audio across frame 105", () => {
  async function crossCut(stall: boolean, sound: "bed" | "linked" | "new track" = "bed") {
    let now = 0;
    let tick: (() => void) | undefined;
    clock.dispose();
    clock = new PlayheadClock({
      now: () => now,
      request: callback => { tick = callback; return 1; },
      cancel: () => { tick = undefined; },
    });
    const p = project(clip("out", 45, 0, 60), clip("in", 105, 0, 90));
    p.assets[0]!.hasAudio = sound === "linked";
    p.assets.push({
      id: "music", name: "music.wav", sourcePath: "C:\\music.wav", kind: "audio",
      mediaMode: "reference", contentHash: "music", durationFrames: 120000,
      fps: { num: 1000, den: 1 }, width: null, height: null, hasAudio: true, proxyPath: null,
    });
    p.tracks.push(
      { ...p.tracks[0]!, id: "overlay", order: 1, clips: [clip("top", 75, 0, 30)] },
      { id: "bed", kind: "audio", order: 2, locked: false, muted: false,
        clips: [{ ...clip("sound", 0, 0, 3600), assetId: "music" }] },
    );
    if (sound === "new track") {
      p.tracks.push({ id: "extra", kind: "audio", order: 3, locked: false, muted: false,
        clips: [{ ...clip("extra-sound", 105, 0, 90), assetId: "music" }] });
    }
    const proto = HTMLMediaElement.prototype;
    const times = new WeakMap<HTMLMediaElement, number>();
    const paused = new WeakSet<HTMLMediaElement>();
    const trace: string[] = [];
    vi.spyOn(proto, "currentTime", "get").mockImplementation(function (this: HTMLMediaElement) {
      return times.get(this) ?? 0;
    });
    vi.spyOn(proto, "currentTime", "set").mockImplementation(function (this: HTMLMediaElement, value) {
      times.set(this, value);
      if (this instanceof HTMLAudioElement) trace.push("audio seek");
    });
    vi.spyOn(proto, "readyState", "get").mockImplementation(function (this: HTMLMediaElement) {
      return stall && clock.frame >= 105 && this instanceof HTMLVideoElement ? 1 : 4;
    });
    vi.spyOn(proto, "paused", "get").mockImplementation(function (this: HTMLMediaElement) {
      return paused.has(this);
    });
    vi.spyOn(proto, "pause").mockImplementation(function (this: HTMLMediaElement) {
      if (this instanceof HTMLAudioElement && !paused.has(this)) trace.push("audio pause");
      paused.add(this);
    });
    vi.spyOn(proto, "play").mockImplementation(async function (this: HTMLMediaElement) {
      trace.push(this.tagName + " start");
      paused.delete(this);
    });
    const view = show(p, 3600);
    act(() => clock.seek(104));
    await act(async () => clock.play());
    const audio = view.container.querySelector("audio")!;
    expect(audio.paused || audio.muted || clock.buffering || clock.starting).toBe(false);
    times.set(audio, 3.5);
    trace.length = 0;
    const hold = clock.hold.bind(clock);
    vi.spyOn(clock, "hold").mockImplementation(owner => {
      trace.push(owner.description ?? "hold");
      hold(owner);
    });
    const pending = clock.startPending.bind(clock);
    vi.spyOn(clock, "startPending").mockImplementation(owner => {
      trace.push(owner.description ?? "start");
      pending(owner);
    });
    const mute = vi.spyOn(audio, "muted", "set");
    async function advance() {
      const scheduled = tick;
      tick = undefined;
      if (!scheduled) throw new Error("Playback did not schedule the next frame");
      now += 34;
      await act(async () => scheduled());
    }
    await advance();
    expect(clock.frame).toBe(105);
    if (mute.mock.calls.some(([value]) => value)) trace.push("audio mute");
    const video = view.container.querySelector<HTMLVideoElement>("video:not(.hidden)")!;
    return { audio, video, trace, advance, ready() {
      stall = false;
      view.container.querySelectorAll("video").forEach(video => fireEvent.canPlay(video));
    } };
  }

  it.each(["video", "audio"] as const)("holds a stalled %s through current-frame events until it can advance", async kind => {
    const cut = await crossCut(false);
    const player = cut[kind];
    const state = vi.spyOn(player, "readyState", "get").mockReturnValue(2);
    cut.trace.length = 0;
    await act(async () => {
      fireEvent.waiting(player);
      fireEvent.loadedData(player);
      fireEvent.seeked(player);
      fireEvent.waiting(player);
    });
    expect(clock.buffering).toBe(true);
    expect(cut.audio.paused).toBe(true);
    expect(cut.trace).not.toContain("AUDIO start");
    state.mockReturnValue(3);
    await act(async () => fireEvent.canPlay(player));
    expect(cut.trace.filter(event => event === "AUDIO start")).toHaveLength(1);
    expect(cut.audio.paused || cut.audio.muted || clock.buffering || clock.starting).toBe(false);
    await cut.advance();
    expect(clock.frame).toBe(106);
  });

  it("does not restart the bed when a stalled picture recovers after user pause", async () => {
    const { video, audio, trace } = await crossCut(false);
    const state = vi.spyOn(video, "readyState", "get").mockReturnValue(2);
    trace.length = 0;
    fireEvent.waiting(video);
    expect(clock.buffering).toBe(true);
    act(() => clock.pause());
    state.mockReturnValue(3);
    await act(async () => { fireEvent.canPlay(video); });
    expect(trace).not.toContain("AUDIO start");
    expect(clock.playing || clock.buffering || clock.starting).toBe(false);
    expect(audio.paused).toBe(true);
  });

  it("crosses a prepared cut without decoder waits, audio drift correction or a stuck clock", async () => {
    const { audio, trace, advance } = await crossCut(false);
    expect(trace).toContain("VIDEO start");
    await advance();
    expect(clock.frame).toBe(106);
    expect(clock.position).toBeCloseTo(104 + 0.068 * 30, 8);
    expect(trace).not.toContain("media readiness");
    expect(trace).not.toContain("audio seek");
    expect(clock.buffering || clock.starting || audio.paused || audio.muted).toBe(false);
    expect(clock.playing).toBe(true);
  });

  it.each(["linked", "new track"] as const)("retains the boundary guard for %s audio", async sound => {
    const { trace } = await crossCut(false, sound);
    expect(trace).toContain("preview boundary");
    expect(clock.buffering || clock.starting).toBe(false);
  });

  it("keeps the audio bed uninterrupted at a ready cut", async () => {
    const { trace } = await crossCut(false);
    expect(trace.filter(event => event.startsWith("audio ") || event === "AUDIO start"), trace.join(" → ")).toEqual([]);
  });

  it("resumes after an unready picture catches up if playback is still requested", async () => {
    const { audio, ready, advance } = await crossCut(true);
    expect(clock.buffering).toBe(true);
    expect(audio.paused).toBe(true);
    await act(async () => ready());
    await advance();
    expect(clock.frame).toBe(106);
    expect(clock.position).toBeCloseTo(105 + 0.034 * 30, 8);
    expect(clock.playing).toBe(true);
    expect(clock.buffering || clock.starting || audio.paused || audio.muted).toBe(false);
  });

  it("preserves user pause when the incoming picture becomes ready", async () => {
    const { audio, ready, trace } = await crossCut(true);
    expect(trace).toContain("media readiness");
    expect(clock.buffering).toBe(true);
    act(() => clock.pause());
    await act(async () => ready());
    expect(clock.buffering).toBe(false);
    expect(clock.playing).toBe(false);
    expect(audio.paused).toBe(true);
  });
});

describe("preview clip boundary contract", () => {
  it("composites saved tint with alpha preserved and offsets only the animated region", () => {
    const saved = clip("first", 0, 0, 60);
    saved.regionalAnimation = { version: 1, name: "Effects", layout: "vertical", regions: [
      { entrance: { id: "entrance.fade", version: 1, durationPercent: 25 },
        effects: { entrance: { shake: 100, tint: 100 }, exit: {} } }, {},
    ] };
    const context: CanvasRenderingContext2D = Object.create(null);
    const translate = vi.fn();
    const fillRect = vi.fn();
    Object.assign(context, { clearRect: vi.fn(), drawImage: vi.fn(), save: vi.fn(), restore: vi.fn(),
      translate, scale: vi.fn(), fillRect, globalAlpha: 1 });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
    vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(640);
    vi.spyOn(HTMLVideoElement.prototype, "videoHeight", "get").mockReturnValue(360);
    clock.configure(fps, 60);
    const view = render(<PreviewComponent project={project(saved)} clock={clock} config={{ url: "http://engine", token: "synthetic" }}
      experiments={{ endFrame: true, conservativeEndFrame: false, segments: false }} />);
    fireEvent.loadedData(view.container.querySelector("video")!);
    act(() => clock.seek(1));
    const canvas = screen.getByLabelText("Regional animation preview") as HTMLCanvasElement;
    expect(fillRect).toHaveBeenCalled();
    expect(context.globalCompositeOperation).toBe("source-atop");
    expect(translate.mock.calls.at(-2)?.[0]).toBeGreaterThan(canvas.width * 0.26);
    expect(translate.mock.calls.at(-1)?.[0]).toBe(canvas.width * 0.75);
    fillRect.mockClear();
    act(() => clock.seek(25));
    expect(fillRect).not.toHaveBeenCalled();
    expect(translate.mock.calls.at(-2)?.[0]).toBe(canvas.width * 0.25);
  });

  it("tries Bounce and Pop on a cropped regional clip and restores saved motion", () => {
    const saved = clip("first", 0, 0, 60);
    saved.regionalAnimation = { version: 1, name: "Saved", layout: "vertical", regions: [
      { entrance: { id: "entrance.fade", version: 1, durationPercent: 25 } }, {},
    ] };
    saved.crop = { left: 0.25, top: 0, right: 0, bottom: 0 };
    saved.transform = { x: 0.75, y: 0.5, scale: 0.5, opacity: 0.8 };
    const p = project(saved);
    const context: CanvasRenderingContext2D = Object.create(null);
    Object.assign(context, { clearRect: vi.fn(), drawImage: vi.fn(), save: vi.fn(), restore: vi.fn(),
      translate: vi.fn(), scale: vi.fn(), globalAlpha: 1 });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
    vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(640);
    vi.spyOn(HTMLVideoElement.prototype, "videoHeight", "get").mockReturnValue(360);
    clock.configure(fps, 60);
    const config = { url: "http://engine", token: "synthetic" };
    const experiments = { endFrame: true, conservativeEndFrame: false, segments: false };
    const view = render(<PreviewComponent project={p} clock={clock} config={config} experiments={experiments}
      regionalPreview={{ clipId: saved.id, design: { kind: "trial", name: "Bounce", amount: 20, bounciness: 50 } }} />);
    fireEvent.loadedData(view.container.querySelector("video")!);
    expect(context.translate).toHaveBeenLastCalledWith(520, 144);
    expect(context.globalAlpha).toBe(0.8);
    expect(vi.mocked(context.drawImage).mock.calls.at(-1)?.slice(1)).toEqual([160, 0, 480, 360, -120, -90, 240, 180]);
    act(() => clock.seek(20));
    expect(context.translate).toHaveBeenLastCalledWith(520, 180);
    view.rerender(<PreviewComponent project={p} clock={clock} config={config} experiments={experiments}
      regionalPreview={{ clipId: saved.id, design: { kind: "trial", name: "Pop", amount: 8, bounciness: 50 } }} />);
    act(() => clock.seek(59));
    expect(context.scale).toHaveBeenLastCalledWith(0.7, 0.7);
    expect(context.translate).toHaveBeenLastCalledWith(520, 180);
    view.rerender(<PreviewComponent project={p} clock={clock} config={config} experiments={experiments} />);
    act(() => clock.seek(20));
    expect(vi.mocked(context.translate).mock.calls.slice(-2)).toEqual([[460, 180], [580, 180]]);
  });

  it("splits a cropped regional clip before viewport clipping", () => {
    const saved = clip("first", 0, 0, 60);
    saved.regionalAnimation = { version: 1, name: "Saved", layout: "vertical", regions: [
      { entrance: { id: "entrance.fade", version: 1, durationPercent: 25 } }, {},
    ] };
    saved.crop = { left: 0.25, top: 0, right: 0, bottom: 0 };
    saved.transform = { x: 0.75, y: 0.5, scale: 0.5, opacity: 0.8 };
    const p = project(saved);
    const context: CanvasRenderingContext2D = Object.create(null);
    Object.assign(context, { clearRect: vi.fn(), drawImage: vi.fn(), save: vi.fn(), restore: vi.fn(),
      translate: vi.fn(), scale: vi.fn(), globalAlpha: 1 });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
    vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(640);
    vi.spyOn(HTMLVideoElement.prototype, "videoHeight", "get").mockReturnValue(360);
    clock.configure(fps, 60);
    const config = { url: "http://engine", token: "synthetic" };
    const experiments = { endFrame: true, conservativeEndFrame: false, segments: false };
    const view = render(<PreviewComponent project={p} clock={clock} config={config} experiments={experiments} />);
    fireEvent.loadedData(view.container.querySelector("video")!);
    const regions = () => vi.mocked(context.drawImage).mock.calls.slice(-2).map(call => call.slice(1));
    expect(regions()).toEqual([
      [160, 0, 240, 360, -60, -90, 120, 180],
      [400, 0, 240, 360, -60, -90, 120, 180],
    ]);
    expect(vi.mocked(context.translate).mock.calls.slice(-2)).toEqual([[460, 180], [580, 180]]);
    const shifted = structuredClone(p);
    shifted.tracks[0]!.clips[0]!.transform!.x = 0.875;
    view.rerender(<PreviewComponent project={shifted} clock={clock} config={config} experiments={experiments} />);
    act(() => clock.seek(20));
    expect(vi.mocked(context.translate).mock.calls.slice(-2)).toEqual([[540, 180], [660, 180]]);
  });

  it("renders a saved regional animation without the developer experiment and restores normal media when removed", () => {
    const saved = clip("first", 0, 0, 60);
    saved.regionalAnimation = { version: 1, name: "Saved", layout: "vertical", regions: [
      { entrance: { id: "entrance.fade", version: 1, durationPercent: 25 } }, {},
    ] };
    const p = project(saved);
    const context: CanvasRenderingContext2D = Object.create(null);
    Object.assign(context, { clearRect: vi.fn(), drawImage: vi.fn(), save: vi.fn(), restore: vi.fn(),
      translate: vi.fn(), scale: vi.fn(), globalAlpha: 1 });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
    vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(640);
    vi.spyOn(HTMLVideoElement.prototype, "videoHeight", "get").mockReturnValue(360);
    clock.configure(fps, 60);
    const config = { url: "http://engine", token: "synthetic" };
    const experiments = { endFrame: true, conservativeEndFrame: false, segments: false };
    const view = render(<PreviewComponent project={p} clock={clock} config={config} experiments={experiments} />);
    fireEvent.loadedData(view.container.querySelector("video")!);
    expect(screen.getByLabelText("Regional animation preview")).toBeDefined();
    expect(view.container.querySelector<HTMLElement>(".preview-media-frame")!.style.visibility).toBe("hidden");
    expect(screen.getByText(/Playback experiments are paused/)).toBeDefined();
    const regular = structuredClone(p);
    delete regular.tracks[0]!.clips[0]!.regionalAnimation;
    view.rerender(<PreviewComponent project={regular} clock={clock} config={config} experiments={experiments} />);
    expect(screen.queryByLabelText("Regional animation preview")).toBeNull();
    expect(view.container.querySelector<HTMLElement>(".preview-media-frame")!.style.visibility).toBe("");
    view.rerender(<PreviewComponent project={p} clock={clock} config={config} experiments={experiments} />);
    expect(screen.getByLabelText("Regional animation preview")).toBeDefined();
  });

  it("keeps tracing while the developer console is unavailable and restores its history", () => {
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const p = project(clip("first", 0, 0, 60));
    clock.configure(fps, 60);
    function Harness() {
      const [visible, setVisible] = useState(true);
      const [target, setTarget] = useState<HTMLDivElement | null>(null);
      return <>
        <button onClick={() => setVisible((previous) => !previous)}>Toggle console</button>
        {visible && <div ref={setTarget} />}
        <PreviewComponent project={p} clock={clock} config={{ url: "http://engine", token: "synthetic" }}
          experiments={{ endFrame: false, conservativeEndFrame: false, segments: false, timings: true }} diagnosticsTarget={target} />
      </>;
    }
    render(<Harness />);
    act(() => clock.play());
    fireEvent.click(screen.getByRole("button", { name: "Toggle console" }));
    expect(screen.queryByLabelText("preview boundary trace")).toBeNull();
    const owner = Symbol("test hold");
    act(() => clock.hold(owner));
    now = 42;
    act(() => clock.release(owner));
    fireEvent.click(screen.getByRole("button", { name: "Toggle console" }));
    expect(screen.getByLabelText("preview boundary trace").textContent)
      .toContain("clock buffering: frame 0 → 0, 42 ms (complete)");
  });

  it("retains playback media timings across a cut and clears them when tracing is toggled", () => {
    let now = 100;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const view = show(project(clip("first", 0, 0, 30), clip("next", 30, 60, 90)), 60);
    const video = view.container.querySelector("video")!;
    fireEvent.seeking(video);
    fireEvent.seeked(video);
    expect(screen.queryByLabelText("preview boundary trace")).toBeNull();
    fireEvent.click(screen.getByLabelText("Preview timing trace"));
    act(() => clock.play());
    fireEvent.seeking(video);
    now = 160;
    fireEvent.seeked(video);
    act(() => clock.seek(30));
    const trace = screen.getByLabelText("preview boundary trace");
    expect(trace.textContent).toContain("video row 1 clip frame 0 seek: frame 0 → 0, 60 ms (complete)");
    expect(view.container.querySelector(".preview-content")?.contains(trace)).toBe(false);
    fireEvent.click(screen.getByLabelText("Preview timing trace"));
    expect(screen.queryByLabelText("preview boundary trace")).toBeNull();
    fireEvent.click(screen.getByLabelText("Preview timing trace"));
    expect(screen.getByLabelText("preview boundary trace").textContent).not.toContain("video row 1 clip frame 0 seek");
  });

  it("reports an unfinished outgoing seek as cancelled when its player unmounts", () => {
    let now = 100;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const view = show(project(clip("first", 0, 0, 30), clip("next", 30, 60, 90)), 60);
    fireEvent.click(screen.getByLabelText("Preview timing trace"));
    act(() => clock.play());
    const outgoing = view.container.querySelector("video")!;
    fireEvent.seeking(outgoing);
    now = 140;
    act(() => clock.seek(30));
    expect(outgoing.isConnected).toBe(false);
    expect(screen.getByLabelText("preview boundary trace").textContent)
      .toContain("video row 1 clip frame 0 seek: frame 0 → 30, 40 ms (cancelled)");
  });

  it("records the guarded boundary and observed clock buffering duration", () => {
    let now = 0;
    let next: (() => void) | undefined;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    clock.dispose();
    clock = new PlayheadClock({
      now: () => now,
      request: (callback) => { next = callback; return 1; },
      cancel: () => { next = undefined; },
    });
    show(project(clip("first", 0, 0, 30), clip("next", 30, 60, 90)), 60);
    fireEvent.click(screen.getByLabelText("Preview timing trace"));
    act(() => clock.play());
    const owner = Symbol("test hold");
    act(() => clock.hold(owner));
    now = 80;
    act(() => clock.release(owner));
    expect(screen.getByLabelText("preview boundary trace").textContent)
      .toContain("clock buffering: frame 0 → 0, 80 ms (complete)");
    now = 1200;
    act(() => next?.());
    expect(screen.getByLabelText("preview boundary trace").textContent).toContain("boundary guard: frame 30");
    expect(screen.getByLabelText("preview boundary trace").textContent).toContain("boundary hold 30:");
  });

  it("keeps overlapping clock phases separate and discards pending phases when disabled", () => {
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    show(project(clip("first", 0, 0, 60)), 60);
    fireEvent.click(screen.getByLabelText("Preview timing trace"));
    act(() => clock.play());
    const starter = Symbol("test start");
    const owner = Symbol("test hold");
    act(() => clock.startPending(starter));
    now = 10;
    act(() => clock.hold(owner));
    now = 60;
    act(() => clock.release(owner));
    now = 100;
    act(() => clock.startFinished(starter));
    const trace = screen.getByLabelText("preview boundary trace").textContent;
    expect(trace).toContain("clock buffering: frame 0 → 0, 50 ms (complete)");
    expect(trace).toContain("clock starting: frame 0 → 0, 100 ms (complete)");
    act(() => clock.hold(owner));
    fireEvent.click(screen.getByLabelText("Preview timing trace"));
    now = 200;
    act(() => clock.release(owner));
    fireEvent.click(screen.getByLabelText("Preview timing trace"));
    expect(screen.getByLabelText("preview boundary trace").textContent).not.toContain("clock buffering");
  });

  it("retains more than 20 recent events while keeping history bounded", () => {
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    show(project(clip("first", 0, 0, 60)), 60);
    fireEvent.click(screen.getByLabelText("Preview timing trace"));
    act(() => clock.play());
    const owner = Symbol("test hold");
    act(() => {
      for (let duration = 1; duration <= 100; duration++) {
        clock.hold(owner);
        now += duration;
        clock.release(owner);
      }
    });
    const trace = screen.getByLabelText("preview boundary trace");
    expect(trace.textContent).toContain("frame 0 → 0, 1 ms (complete)");
    expect(trace.textContent).toContain("frame 0 → 0, 100 ms (complete)");
    act(() => {
      clock.hold(owner);
      now += 101;
      clock.release(owner);
    });
    expect(trace.textContent).not.toContain("frame 0 → 0, 1 ms (complete)");
    expect(trace.textContent).toContain("frame 0 → 0, 101 ms (complete)");
  });

  it("reports local seek, readiness and play-promise timings only when explicitly enabled", async () => {
    let now = 100;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    let isSeeking = false;
    let readiness = 4;
    vi.spyOn(HTMLMediaElement.prototype, "seeking", "get").mockImplementation(() => isSeeking);
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockImplementation(() => readiness);
    let paused = true;
    vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockImplementation(() => paused);
    let finishPlay!: () => void;
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementation(() => new Promise<void>((resolve) => {
      finishPlay = () => { paused = false; resolve(); };
    }));
    const view = show(project(clip("first", 0, 0, 90)), 90);
    const video = view.container.querySelector("video")!;
    expect(screen.queryByLabelText("video preview timings")).toBeNull();
    fireEvent.click(screen.getByLabelText("Preview timing trace"));
    isSeeking = true;
    readiness = 0;
    fireEvent.seeking(video);
    act(() => clock.seek(5));
    expect(screen.getByLabelText("video preview timings").textContent).toContain("readiness: pending");
    now = 160;
    isSeeking = false;
    readiness = 4;
    fireEvent.seeked(video);
    const output = screen.getByLabelText("video preview timings");
    expect(output.textContent).toContain("seek: 60 ms (complete)");
    expect(view.container.querySelector(".preview-content")?.contains(output)).toBe(false);
    expect(output.textContent).toContain("readiness: 60 ms (complete)");
    now = 200;
    act(() => clock.play());
    expect(output.textContent).toContain("start: pending");
    now = 235;
    await act(async () => { finishPlay(); await Promise.resolve(); });
    expect(output.textContent).toContain("start: 35 ms (complete)");
    expect(output.textContent).not.toContain("Synthetic");
    fireEvent.click(screen.getByLabelText("Preview timing trace"));
    expect(screen.queryByLabelText("video preview timings")).toBeNull();
    fireEvent.click(screen.getByLabelText("Preview timing trace"));
    expect(screen.getByLabelText("video preview timings").textContent).toContain("seek: not sampled");
  });

  it("labels cancelled playback timing without completing it when a stale play promise resolves", async () => {
    let now = 100;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockReturnValue(true);
    let finishPlay!: () => void;
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementation(() => new Promise<void>((resolve) => { finishPlay = resolve; }));
    show(project(clip("first", 0, 0, 90)), 90);
    fireEvent.click(screen.getByLabelText("Preview timing trace"));
    act(() => clock.play());
    now = 150;
    act(() => clock.pause());
    const output = screen.getByLabelText("video preview timings");
    expect(output.textContent).toContain("start: 50 ms (cancelled)");
    now = 200;
    await act(async () => { finishPlay(); await Promise.resolve(); });
    expect(output.textContent).toContain("start: 50 ms (cancelled)");
    expect(clock.playing).toBe(false);
  });

  it("does not render the experiments panel in a release build", () => {
    vi.stubEnv("DEV", false);
    try {
      render(<PreviewExperiments clock={clock} folder="C:\\Project"
        experiments={{ endFrame: false, conservativeEndFrame: false, segments: false }}
        onEndFrameChange={vi.fn()} onConservativeEndFrameChange={vi.fn()} onSegmentsChange={vi.fn()} onTimingsChange={vi.fn()}
        onWarmPlaybackChange={vi.fn()} />);
      expect(screen.queryByText("Development experiments")).toBeNull();
      const p = project(clip("first", 0, 0, 90));
      clock.configure(fps, 90);
      render(<PreviewComponent project={p} clock={clock} config={{ url: "http://engine", token: "synthetic" }}
        experiments={{ endFrame: false, conservativeEndFrame: false, segments: false, timings: true }} />);
      expect(screen.queryByLabelText("video preview timings")).toBeNull();
    } finally { vi.unstubAllEnvs(); }
  });

  it("prepares and uses the final frame after StrictMode reattaches its player", () => {
    const times = new WeakMap<HTMLMediaElement, number>();
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockImplementation(function (this: HTMLMediaElement) {
      return times.get(this) ?? 0;
    });
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set").mockImplementation(function (this: HTMLMediaElement, value: number) {
      times.set(this, value);
    });
    const p = project(clip("first", 0, 0, 30), clip("next", 30, 60, 90));
    clock.configure(fps, 60);
    const view = render(<StrictMode><Preview project={p} clock={clock} config={{ url: "http://engine", token: "synthetic" }} /></StrictMode>);
    const original = view.container.querySelector("video")!;
    fireEvent.click(screen.getByLabelText("Experimental final-frame preparation"));
    act(() => clock.play());
    const prepared = screen.getByLabelText("Experimental prepared final frame") as HTMLVideoElement;
    expect(prepared.getAttribute("src")).toContain("/media/a/proxy");
    fireEvent.seeked(prepared);
    act(() => clock.seek(29));
    expect(prepared.classList.contains("hidden")).toBe(false);
    expect(original.classList.contains("hidden")).toBe(true);
    act(() => clock.pause());
    expect(prepared.hasAttribute("src")).toBe(true);
    expect(prepared.classList.contains("hidden")).toBe(true);
  });

  it("prepares while paused but displays the final frame only while playing", () => {
    const times = new WeakMap<HTMLMediaElement, number>();
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockImplementation(function (this: HTMLMediaElement) {
      return times.get(this) ?? 0;
    });
    const seek = vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set").mockImplementation(function (this: HTMLMediaElement, value: number) {
      times.set(this, value);
    });
    const view = show(project(clip("first", 0, 0, 30), clip("next", 45, 60, 90)), 75);
    const original = view.container.querySelector("video")!;
    fireEvent.click(screen.getByLabelText("Experimental final-frame preparation"));
    const prepared = screen.getByLabelText("Experimental prepared final frame") as HTMLVideoElement;
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    act(() => clock.play());
    expect(prepared.muted).toBe(true);
    expect(prepared.currentTime).toBeCloseTo(29 / 30);
    fireEvent.seeked(prepared);
    seek.mockClear();
    act(() => clock.seek(29));
    expect(prepared.classList.contains("hidden")).toBe(false);
    expect(original.classList.contains("hidden")).toBe(true);
    expect(seek.mock.instances).not.toContain(original);
    act(() => clock.pause());
    expect(screen.getByLabelText("Experimental prepared final frame")).toBe(prepared);
    expect(prepared.hasAttribute("src")).toBe(true);
    expect(original.classList.contains("hidden")).toBe(false);
    expect(seek.mock.instances).toContain(original);
  });

  it("falls back to the normal final-frame seek when preparation is incomplete or fails", () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockImplementation(function (this: HTMLMediaElement) {
      return this.getAttribute("aria-label") === "Experimental prepared final frame" ? 0 : 4;
    });
    const view = show(project(clip("first", 0, 0, 30), clip("next", 45, 60, 90)), 75);
    const original = view.container.querySelector("video")!;
    fireEvent.click(screen.getByLabelText("Experimental final-frame preparation"));
    act(() => clock.play());
    const prepared = screen.getByLabelText("Experimental prepared final frame");
    setTime.mockClear();
    act(() => clock.seek(29));
    expect(original.classList.contains("hidden")).toBe(false);
    expect(prepared.classList.contains("hidden")).toBe(true);
    expect(setTime).toHaveBeenCalledWith(29 / 30);
    fireEvent.error(prepared);
    expect(warning).toHaveBeenCalledOnce();
    expect(clock.playing).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each(["Experimental final-frame preparation", "Conservative final-frame candidate"])(
    "re-prepares a changed final-frame mapping and ignores stale readiness with %s", (option) => {
    const times = new WeakMap<HTMLMediaElement, number>();
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockImplementation(function (this: HTMLMediaElement) {
      return times.get(this) ?? 0;
    });
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set").mockImplementation(function (this: HTMLMediaElement, value: number) {
      times.set(this, value);
    });
    const p = project(clip("first", 0, 0, 30), clip("next", 45, 60, 90));
    const view = show(p, 75);
    fireEvent.click(screen.getByLabelText(option));
    act(() => clock.play());
    const prepared = screen.getByLabelText("Experimental prepared final frame") as HTMLVideoElement;
    fireEvent.seeked(prepared);
    const updated = structuredClone(p);
    updated.tracks[0]!.clips[0]!.sourceIn = 3;
    updated.tracks[0]!.clips[0]!.sourceOut = 33;
    view.rerender(<Preview project={updated} clock={clock} config={{ url: "http://engine", token: "synthetic" }} />);
    expect(prepared.currentTime).toBeCloseTo(32 / 30);
    act(() => clock.seek(29));
    expect(prepared.classList.contains("hidden")).toBe(true);
    fireEvent.seeked(prepared);
    expect(prepared.classList.contains("hidden")).toBe(false);
  });

  it("falls back if a prepared frame fails after becoming visible", () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const times = new WeakMap<HTMLMediaElement, number>();
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockImplementation(function (this: HTMLMediaElement) {
      return times.get(this) ?? 0;
    });
    const seek = vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set").mockImplementation(function (this: HTMLMediaElement, value: number) {
      times.set(this, value);
    });
    const view = show(project(clip("first", 0, 0, 30), clip("next", 45, 60, 90)), 75);
    const original = view.container.querySelector("video")!;
    fireEvent.click(screen.getByLabelText("Experimental final-frame preparation"));
    act(() => clock.play());
    const prepared = screen.getByLabelText("Experimental prepared final frame");
    fireEvent.seeked(prepared);
    act(() => clock.seek(29));
    expect(prepared.classList.contains("hidden")).toBe(false);
    seek.mockClear();
    fireEvent.error(prepared);
    expect(warning).toHaveBeenCalledOnce();
    expect(prepared.classList.contains("hidden")).toBe(true);
    expect(original.classList.contains("hidden")).toBe(false);
    expect(seek.mock.instances).toContain(original);
  });

  it.each(["Experimental final-frame preparation", "Conservative final-frame candidate"])(
    "releases the prepared player when its source identity changes with %s", (option) => {
    const p = project(clip("first", 0, 0, 30), clip("next", 45, 60, 90));
    const view = show(p, 75);
    fireEvent.click(screen.getByLabelText(option));
    act(() => clock.play());
    const prepared = screen.getByLabelText("Experimental prepared final frame") as HTMLVideoElement;
    const updated = structuredClone(p);
    updated.assets.push({ ...updated.assets[0]!, id: "b", contentHash: "other", proxyPath: "proxies/b.mp4" });
    updated.tracks[0]!.clips[0]!.assetId = "b";
    view.rerender(<Preview project={updated} clock={clock} config={{ url: "http://engine", token: "synthetic" }} />);
    const replacement = screen.getByLabelText("Experimental prepared final frame") as HTMLVideoElement;
    expect(replacement).not.toBe(prepared);
    expect(prepared.hasAttribute("src")).toBe(false);
    expect(replacement.src).toContain("/media/b/proxy");
    expect(replacement.classList.contains("hidden")).toBe(true);
  });

  it("applies animated transforms to the prepared frame and clears them for crop", () => {
    const p = project(clip("first", 0, 0, 30), clip("next", 45, 60, 90));
    const view = show(p, 75);
    fireEvent.click(screen.getByLabelText("Experimental final-frame preparation"));
    act(() => clock.play());
    const prepared = screen.getByLabelText("Experimental prepared final frame") as HTMLVideoElement;
    expect(prepared.style.transform).not.toBe("");
    const cropped = structuredClone(p);
    cropped.tracks[0]!.clips[0]!.crop = { left: 0.1, right: 0.1, top: 0.1, bottom: 0.1 };
    view.rerender(<Preview project={cropped} clock={clock} config={{ url: "http://engine", token: "synthetic" }} />);
    expect(prepared.style.transform).toBe("");
    expect(prepared.style.opacity).toBe("");
  });

  it("bounds final-frame preparation to one active layer and skips contiguous splits", () => {
    const p = project(clip("first", 0, 0, 30), clip("second", 30, 30, 60));
    p.tracks.push({ ...p.tracks[0]!, id: "other", clips: [clip("other", 0, 0, 30)] });
    const view = show(p, 60);
    fireEvent.click(screen.getByLabelText("Experimental final-frame preparation"));
    act(() => clock.play());
    const prepared = screen.getByLabelText("Experimental prepared final frame");
    expect(view.container.querySelectorAll('[aria-label="Experimental prepared final frame"]')).toHaveLength(1);
    expect(prepared.closest(".preview-media-frame")).not.toBe(view.container.querySelector(".preview-media-frame"));
    act(() => clock.pause());
    expect(screen.getByLabelText("Experimental prepared final frame")).toBe(prepared);
  });

  function trackPlayerTimes() {
    const times = new WeakMap<HTMLMediaElement, number>();
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockImplementation(function (this: HTMLMediaElement) {
      return times.get(this) ?? 0;
    });
    return vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set").mockImplementation(function (this: HTMLMediaElement, value: number) {
      times.set(this, value);
    });
  }

  it("reselects tied endings on rewind and replaces them with only the in-range upcoming clip after a jump", () => {
    trackPlayerTimes();
    const p = project(clip("first", 0, 0, 60), clip("next", 60, 90, 120), clip("far", 330, 30, 60));
    p.tracks.push({ ...p.tracks[0]!, id: "overlay", order: 1, clips: [clip("overlay", 0, 30, 90)] });
    const view = show(p, 360);
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    act(() => clock.seek(65));
    expect(screen.getAllByLabelText("Experimental prepared final frame")).toHaveLength(1);
    act(() => clock.seek(48));
    const endings = screen.getAllByLabelText<HTMLVideoElement>("Experimental prepared final frame");
    expect(endings.map(player => player.currentTime)).toEqual([59 / 30, 89 / 30]);
    expect(view.container.querySelectorAll("video")).toHaveLength(5);
    act(() => clock.seek(179));
    expect(view.container.querySelectorAll("video")).toHaveLength(0);
    for (const player of endings) expect(player.hasAttribute("src")).toBe(false);
    act(() => clock.seek(180));
    const players = view.container.querySelectorAll("video");
    expect(players).toHaveLength(1);
    expect(players[0]!.currentTime).toBe(1);
    expect(players[0]!.muted).toBe(true);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  });

  it("adds a second conservative player only when the earliest endings coincide", () => {
    const p = project(clip("first", 0, 0, 30), clip("next", 30, 60, 90), clip("later", 60, 120, 150));
    p.tracks.push({ ...p.tracks[0]!, id: "other", order: 1, clips: [clip("other", 0, 0, 60)] });
    const view = show(p, 90);
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    expect(view.container.querySelectorAll("video")).toHaveLength(4);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    const outgoing = view.container.querySelector("video")!;
    act(() => clock.play());
    expect(view.container.querySelectorAll("video")).toHaveLength(4);
    const prepared = screen.getByLabelText("Experimental prepared final frame") as HTMLVideoElement;
    expect(prepared.muted).toBe(true);
    expect(prepared.closest(".preview-media-frame")).toBe(view.container.querySelector(".preview-media-frame"));
    expect(screen.queryByLabelText("Experimental prepared upcoming final frame")).toBeNull();
    expect(screen.queryByLabelText("Experimental retained final frame")).toBeNull();
    act(() => clock.seek(30));
    expect(prepared.isConnected).toBe(false);
    expect(prepared.hasAttribute("src")).toBe(false);
    expect(outgoing.isConnected).toBe(false);
    expect(outgoing.hasAttribute("src")).toBe(false);
    expect(view.container.querySelectorAll("video")).toHaveLength(5);
    const pair = screen.getAllByLabelText("Experimental prepared final frame");
    expect(pair).toHaveLength(2);
    expect(pair[0]!.closest(".preview-media-frame"))
      .toBe(view.container.querySelector(".preview-media-frame"));
    act(() => clock.pause());
    expect(view.container.querySelectorAll("video")).toHaveLength(5);
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    for (const player of pair) {
      expect(player.isConnected).toBe(false);
      expect(player.hasAttribute("src")).toBe(false);
    }
    expect(view.container.querySelectorAll("video")).toHaveLength(2);
    expect(screen.queryByLabelText("Experimental prepared final frame")).toBeNull();
  });

  it("prepares two distinct final frames and seeks normally for a third simultaneous ending", () => {
    const seek = trackPlayerTimes();
    const p = project(clip("base", 0, 0, 60));
    p.tracks.push({ ...p.tracks[0]!, id: "top", order: 1, clips: [clip("top", 30, 0, 30)] },
      { ...p.tracks[0]!, id: "third", order: 2, clips: [clip("third", 15, 0, 45)] });
    const view = show(p, 60);
    act(() => clock.seek(45));
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    const pair = screen.getAllByLabelText<HTMLVideoElement>("Experimental prepared final frame");
    expect(pair).toHaveLength(2);
    expect(pair[0]!.currentTime).toBeCloseTo(59 / 30);
    expect(pair[1]!.currentTime).toBeCloseTo(29 / 30);
    pair.forEach(player => fireEvent.seeked(player));
    act(() => clock.play());
    seek.mockClear();
    act(() => clock.seek(59));
    expect(pair.every(player => player.muted && !player.classList.contains("hidden"))).toBe(true);
    const third = view.container.querySelectorAll(".preview-media-frame")[2]!.querySelector("video")!;
    expect(seek.mock.instances).toContain(third);
    expect(third.currentTime).toBeCloseTo(44 / 30);
  });

  it.each([false, true])("defers conservative work through a paused wait (immediate Play: %s)", immediate => {
    trackPlayerTimes();
    const view = show(project(clip("first", 0, 0, 30), clip("next", 30, 60, 90)), 60);
    const current = view.container.querySelector("video")!;
    const ready = vi.spyOn(current, "readyState", "get").mockReturnValue(1);
    act(() => clock.seek(10));
    expect(clock.buffering).toBe(true);
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    const end = screen.getByLabelText<HTMLVideoElement>("Experimental prepared final frame");
    const next = [...view.container.querySelectorAll("video")].find(el => el !== current && el !== end)!;
    expect(end.hasAttribute("src")).toBe(false);
    expect(next.hasAttribute("src")).toBe(false);
    if (immediate) {
      act(() => clock.play());
      expect(clock.buffering).toBe(true);
      expect(clock.frame).toBe(10);
    }
    ready.mockReturnValue(4);
    fireEvent.canPlay(current);
    expect(clock.buffering).toBe(false);
    expect(clock.playing).toBe(immediate);
    expect(end.currentTime).toBeCloseTo(29 / 30);
    expect(next.currentTime).toBe(2);
    expect(next.muted).toBe(true);
    expect(end.muted).toBe(true);
  });

  it("abandons deferred preparation when the destination changes before readiness", () => {
    trackPlayerTimes();
    const view = show(project(clip("first", 0, 0, 30), clip("next", 30, 60, 90),
      clip("far", 330, 30, 60)), 360);
    const current = view.container.querySelector("video")!;
    vi.spyOn(current, "readyState", "get").mockReturnValue(1);
    act(() => clock.seek(10));
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    const stale = [...view.container.querySelectorAll("video")].filter(el => el !== current);
    expect(stale).toHaveLength(2);
    expect(clock.buffering).toBe(true);
    act(() => clock.seek(180));
    expect(clock.buffering).toBe(false);
    fireEvent.canPlay(current);
    const remaining = view.container.querySelectorAll("video");
    expect(remaining).toHaveLength(1);
    expect(remaining[0]!.currentTime).toBe(1);
    for (const player of stale) {
      expect(player.isConnected).toBe(false);
      expect(player.hasAttribute("src")).toBe(false);
    }
    expect(clock.playing).toBe(false);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  });

  it("waits for both imminent conservative endings and starts before the timeout", async () => {
    trackPlayerTimes();
    const p = project(clip("base", 0, 0, 30));
    p.tracks.push({ ...p.tracks[0]!, id: "overlay", order: 1, clips: [clip("overlay", 0, 30, 60)] });
    const view = show(p, 30);
    act(() => clock.seek(25));
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    const players = screen.getAllByLabelText<HTMLVideoElement>("Experimental prepared final frame");
    const active = view.container.querySelector<HTMLVideoElement>("video:not(.hidden)")!;
    vi.spyOn(active, "paused", "get").mockReturnValue(true);
    const play = vi.spyOn(active, "play").mockImplementation(() => new Promise<void>(() => {}));
    act(() => clock.play());
    expect(clock.buffering).toBe(true);
    expect(play).not.toHaveBeenCalled();
    fireEvent.seeked(players[0]!);
    expect(clock.buffering).toBe(true);
    await act(async () => { fireEvent.seeked(players[1]!); });
    expect(clock.buffering).toBe(false);
    expect(play).toHaveBeenCalled();
  });

  it("skips distant preparation and never releases a required hold on startup timeout", () => {
    vi.useFakeTimers();
    try {
      trackPlayerTimes();
      show(project(clip("first", 0, 0, 30)), 30);
      fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
      act(() => clock.play());
      expect(clock.buffering).toBe(false);
      act(() => { clock.pause(); clock.seek(25); clock.play(); });
      expect(clock.buffering).toBe(true);
      const required = Symbol("required");
      act(() => { clock.hold(required); vi.advanceTimersByTime(300); });
      expect(clock.buffering).toBe(true);
      act(() => clock.release(required));
      expect(clock.buffering).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(["pause", "seek", "timeout", "error"])("clears optional startup work on %s", action => {
    vi.useFakeTimers();
    try {
      trackPlayerTimes();
      show(project(clip("first", 0, 0, 30), clip("next", 45, 60, 90)), 75);
      act(() => clock.seek(25));
      fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
      const prepared = screen.getByLabelText("Experimental prepared final frame");
      act(() => clock.play());
      expect(clock.buffering).toBe(true);
      if (action === "pause") act(() => clock.pause());
      if (action === "seek") act(() => clock.seek(5));
      if (action === "error") {
        vi.spyOn(console, "warn").mockImplementation(() => undefined);
        fireEvent.error(prepared);
      }
      if (action === "timeout") {
        act(() => vi.advanceTimersByTime(299));
        expect(clock.buffering).toBe(true);
        act(() => vi.advanceTimersByTime(1));
      }
      expect(clock.buffering).toBe(false);
      act(() => vi.advanceTimersByTime(500));
      expect(clock.playing).toBe(action !== "pause");
      expect(clock.frame).toBe(action === "seek" ? 5 : 25);
    } finally {
      vi.useRealTimers();
    }
  });

  it("uses paused conservative preparation on Play and releases it after seeking outside the horizon", () => {
    const seek = trackPlayerTimes();
    const p = project(clip("first", 0, 0, 30), clip("next", 45, 60, 90), clip("distant", 300, 0, 30));
    clock.configure(fps, 330);
    const view = render(<StrictMode><Preview project={p} clock={clock}
      config={{ url: "http://engine", token: "synthetic" }} /></StrictMode>);
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    const original = view.container.querySelector("video")!;
    const prepared = screen.getByLabelText("Experimental prepared final frame") as HTMLVideoElement;
    const upcoming = [...view.container.querySelectorAll("video")].find((item) => item !== original && item !== prepared)!;
    expect(upcoming.muted).toBe(true);
    expect(prepared.muted).toBe(true);
    expect(prepared.currentTime).toBeCloseTo(29 / 30);
    expect(upcoming.currentTime).toBe(2);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    fireEvent.seeked(prepared);
    act(() => clock.seek(29));
    expect(prepared.classList.contains("hidden")).toBe(true);
    seek.mockClear();
    act(() => clock.play());
    expect(prepared.classList.contains("hidden")).toBe(false);
    expect(seek.mock.instances).not.toContain(original);
    act(() => clock.pause());
    act(() => clock.seek(100));
    expect(clock.playing).toBe(false);
    expect(clock.buffering).toBe(false);
    expect(view.container.querySelectorAll("video")).toHaveLength(0);
    for (const player of [original, prepared, upcoming]) {
      expect(player.isConnected).toBe(false);
      expect(player.hasAttribute("src")).toBe(false);
    }
  });

  it("uses normal buffering for an incomplete or failed conservative prepared frame", () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    let activeReady = 4;
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockImplementation(function (this: HTMLMediaElement) {
      return this.getAttribute("aria-label") === "Experimental prepared final frame" ? 0 : activeReady;
    });
    const view = show(project(clip("first", 0, 0, 30), clip("next", 45, 60, 90)), 75);
    const original = view.container.querySelector("video")!;
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    act(() => clock.play());
    const prepared = screen.getByLabelText("Experimental prepared final frame");
    setTime.mockClear();
    activeReady = 0;
    act(() => clock.seek(29));
    expect(prepared.classList.contains("hidden")).toBe(true);
    expect(original.classList.contains("hidden")).toBe(false);
    expect(setTime).toHaveBeenCalledWith(29 / 30);
    expect(clock.buffering).toBe(true);
    fireEvent.error(prepared);
    expect(warning).toHaveBeenCalledOnce();
    expect(clock.playing).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
    activeReady = 4;
    fireEvent.loadedData(original);
    expect(clock.buffering).toBe(false);
    fireEvent.error(original);
    expect(clock.playing).toBe(false);
    expect(screen.getByRole("alert")).toBeDefined();
  });

  it("retains a nearby transition across repeated paused rewinds in StrictMode and releases it past five seconds", () => {
    const times = new WeakMap<HTMLMediaElement, number>();
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockImplementation(function (this: HTMLMediaElement) {
      return times.get(this) ?? 0;
    });
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set").mockImplementation(function (this: HTMLMediaElement, value: number) {
      times.set(this, value);
    });
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(30);
    const p = project(clip("first", 0, 0, 300), clip("next", 300, 360, 660));
    clock.configure(fps, 600);
    const view = render(<StrictMode><Preview project={p} clock={clock} config={{ url: "http://engine", token: "synthetic" }} /></StrictMode>);
    fireEvent.click(screen.getByLabelText("Experimental final-frame preparation"));
    act(() => clock.seek(149));
    expect(view.container.querySelectorAll("video")).toHaveLength(1);
    act(() => clock.seek(150));
    const original = view.container.querySelector<HTMLVideoElement>("video:not(.hidden)")!;
    const finalFrame = screen.getByLabelText("Experimental prepared final frame") as HTMLVideoElement;
    const incoming = [...view.container.querySelectorAll("video")].find((item) => item !== original && item !== finalFrame)!;
    expect(incoming.muted).toBe(true);
    expect(incoming.currentTime).toBe(12);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    fireEvent.seeked(finalFrame);
    act(() => clock.play());
    act(() => clock.seek(300));
    expect(view.container.querySelector("video:not(.hidden)")).toBe(incoming);
    expect(original.classList.contains("hidden")).toBe(true);
    expect(original.muted).toBe(true);
    expect(finalFrame.classList.contains("hidden")).toBe(true);
    act(() => clock.pause());
    act(() => clock.seek(295));
    expect(view.container.querySelector("video:not(.hidden)")).toBe(original);
    expect(screen.getByLabelText("Experimental prepared final frame")).toBe(finalFrame);
    expect(incoming.currentTime).toBe(12);
    expect(incoming.muted).toBe(true);
    act(() => clock.play());
    act(() => clock.seek(299));
    expect(finalFrame.classList.contains("hidden")).toBe(false);
    act(() => clock.seek(300));
    expect(view.container.querySelector("video:not(.hidden)")).toBe(incoming);
    expect(view.container.querySelectorAll("video")).toHaveLength(3);
    act(() => clock.seek(450));
    expect(finalFrame.isConnected).toBe(true);
    act(() => clock.seek(451));
    expect(finalFrame.isConnected).toBe(false);
    expect(original.isConnected).toBe(false);
    expect(finalFrame.hasAttribute("src")).toBe(false);
    expect(original.hasAttribute("src")).toBe(false);
  });

  it("prepares two upcoming cuts and prioritizes the current final frame over an older retained frame", () => {
    const times = new WeakMap<HTMLMediaElement, number>();
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockImplementation(function (this: HTMLMediaElement) {
      return times.get(this) ?? 0;
    });
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set").mockImplementation(function (this: HTMLMediaElement, value: number) {
      times.set(this, value);
    });
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(30);
    const p = project(clip("first", 0, 0, 15), clip("second", 15, 90, 105),
      clip("third", 30, 180, 195), clip("fourth", 45, 270, 285), clip("fifth", 60, 360, 375));
    clock.configure(fps, 75);
    const view = render(<StrictMode><Preview project={p} clock={clock} config={{ url: "http://engine", token: "synthetic" }} /></StrictMode>);
    fireEvent.click(screen.getByLabelText("Experimental final-frame preparation"));
    const original = view.container.querySelector<HTMLVideoElement>("video:not(.hidden)")!;
    const originalEnd = screen.getByLabelText("Experimental prepared final frame") as HTMLVideoElement;
    const incoming = [...view.container.querySelectorAll<HTMLVideoElement>("video.hidden")].filter((el) => !el.hasAttribute("aria-label"));
    expect(incoming).toHaveLength(2);
    expect(incoming.map((el) => el.currentTime)).toEqual([3, 6]);
    const incomingEnds = screen.getAllByLabelText("Experimental prepared upcoming final frame") as HTMLVideoElement[];
    expect(incomingEnds.map((el) => el.currentTime)).toEqual([104 / 30, 194 / 30]);
    expect(incoming.every((el) => el.muted)).toBe(true);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    fireEvent.seeked(originalEnd);
    incomingEnds.forEach((el) => fireEvent.seeked(el));
    act(() => clock.play());
    act(() => clock.seek(15));
    expect(view.container.querySelector("video:not(.hidden)")).toBe(incoming[0]);
    expect(original.isConnected).toBe(true);
    expect(original.muted).toBe(true);
    expect(originalEnd.isConnected).toBe(false);
    expect(view.container.querySelectorAll("video")).toHaveLength(7);
    const currentEnd = screen.getByLabelText("Experimental prepared final frame") as HTMLVideoElement;
    expect(currentEnd).toBe(incomingEnds[0]);
    expect(currentEnd.currentTime).toBeCloseTo(104 / 30);
    act(() => clock.seek(29));
    expect(currentEnd.classList.contains("hidden")).toBe(false);
    act(() => clock.seek(30));
    expect(view.container.querySelector("video:not(.hidden)")).toBe(incoming[1]);
    expect(original.isConnected).toBe(false);
    expect(view.container.querySelectorAll("video").length).toBeLessThanOrEqual(7);
    act(() => clock.pause());
    act(() => clock.seek(20));
    expect(view.container.querySelector("video:not(.hidden)")).toBe(incoming[0]);
    expect(incoming[1]!.isConnected).toBe(true);
    expect(incoming[1]!.currentTime).toBe(6);
  });

  it("prepares the final frame of an upcoming contiguous group before promoting it", () => {
    const times = new WeakMap<HTMLMediaElement, number>();
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockImplementation(function (this: HTMLMediaElement) {
      return times.get(this) ?? 0;
    });
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set").mockImplementation(function (this: HTMLMediaElement, value: number) {
      times.set(this, value);
    });
    const p = project(clip("first", 0, 0, 30), clip("second", 30, 60, 75),
      clip("contiguous", 45, 75, 90), clip("next", 60, 90, 120));
    p.tracks[0]!.clips[3]!.sourceIn = 91;
    p.tracks[0]!.clips[3]!.sourceOut = 121;
    const view = show(p, 90);
    fireEvent.click(screen.getByLabelText("Experimental final-frame preparation"));
    const upcomingEnd = (screen.getAllByLabelText("Experimental prepared upcoming final frame") as HTMLVideoElement[])[0]!;
    expect(upcomingEnd.currentTime).toBeCloseTo(89 / 30);
    fireEvent.seeked(upcomingEnd);
    act(() => clock.play());
    act(() => clock.seek(30));
    expect(screen.getByLabelText("Experimental prepared final frame")).toBe(upcomingEnd);
    act(() => clock.seek(44));
    expect(upcomingEnd.classList.contains("hidden")).toBe(true);
    act(() => clock.seek(59));
    expect(upcomingEnd.classList.contains("hidden")).toBe(false);
    expect(view.container.querySelectorAll("video").length).toBeLessThanOrEqual(7);
  });

  it("invalidates retained frames after a mapping edit or offline status change", () => {
    const p = project(clip("first", 0, 0, 30), clip("next", 30, 60, 90));
    const props = { clock, config: { url: "http://engine", token: "synthetic" } };
    const view = show(p, 60);
    fireEvent.click(screen.getByLabelText("Experimental final-frame preparation"));
    const finalFrame = screen.getByLabelText("Experimental prepared final frame") as HTMLVideoElement;
    act(() => clock.seek(30));
    expect(finalFrame.isConnected).toBe(true);
    const updated = structuredClone(p);
    updated.tracks[0]!.clips[0]!.sourceIn = 1;
    updated.tracks[0]!.clips[0]!.sourceOut = 31;
    view.rerender(<Preview {...props} project={updated} />);
    expect(finalFrame.isConnected).toBe(false);
    act(() => clock.seek(0));
    const replacement = screen.getByLabelText("Experimental prepared final frame") as HTMLVideoElement;
    act(() => clock.seek(30));
    view.rerender(<Preview {...props} project={updated} offline={new Set(["a"])} />);
    expect(replacement.isConnected).toBe(false);
  });

  it.each(["project", "fps", "proxy", "source"] as const)("releases retained media when %s changes", (change) => {
    const p = project(clip("first", 0, 0, 30), clip("next", 30, 60, 90));
    const view = show(p, 60);
    fireEvent.click(screen.getByLabelText("Experimental final-frame preparation"));
    const finalFrame = screen.getByLabelText("Experimental prepared final frame") as HTMLVideoElement;
    act(() => clock.seek(30));
    expect(finalFrame.isConnected).toBe(true);
    const updated = structuredClone(p);
    if (change === "project") updated.id = "another-project";
    if (change === "fps") updated.settings.fps = { num: 25, den: 1 };
    if (change === "proxy") updated.assets[0]!.proxyPath = null;
    if (change === "source") updated.assets[0]!.sourcePath = "C:\\Other.mp4";
    view.rerender(<Preview project={updated} clock={clock} config={{ url: "http://engine", token: "synthetic" }} />);
    expect(finalFrame.isConnected).toBe(false);
    expect(finalFrame.hasAttribute("src")).toBe(false);
  });

  it("uses the normal hold if paused preparation is incomplete at the cut", () => {
    const states = new WeakMap<HTMLMediaElement, number>();
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockImplementation(function (this: HTMLMediaElement) {
      if (!states.has(this)) states.set(this, this.classList.contains("hidden") ? 0 : 4);
      return states.get(this)!;
    });
    const view = show(project(clip("first", 0, 0, 30), clip("next", 30, 60, 90)), 60);
    fireEvent.click(screen.getByLabelText("Experimental final-frame preparation"));
    const incoming = [...view.container.querySelectorAll("video")].find((item) =>
      item.classList.contains("hidden") && !item.hasAttribute("aria-label"))!;
    expect(clock.playing).toBe(false);
    act(() => clock.play());
    act(() => clock.seek(30));
    expect(view.container.querySelector("video:not(.hidden)")).toBe(incoming);
    expect(clock.buffering).toBe(true);
    states.set(incoming, 2);
    fireEvent.loadedData(incoming);
    expect(clock.buffering).toBe(false);
  });

  it("pauses a retained player if an earlier play request resolves after the cut", async () => {
    const paused = new WeakMap<HTMLMediaElement, boolean>();
    vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockImplementation(function (this: HTMLMediaElement) {
      return paused.get(this) ?? true;
    });
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (this: HTMLMediaElement) {
      paused.set(this, true);
    });
    let finish: (() => void) | undefined;
    const view = show(project(clip("first", 0, 0, 30), clip("next", 30, 60, 90)), 60);
    fireEvent.click(screen.getByLabelText("Experimental final-frame preparation"));
    const original = view.container.querySelector<HTMLVideoElement>("video:not(.hidden)")!;
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (this: HTMLMediaElement) {
      if (this === original) return new Promise<void>((resolve) => {
        finish = () => { paused.set(this, false); resolve(); };
      });
      paused.set(this, false);
      return Promise.resolve();
    });
    act(() => clock.play());
    expect(finish).toBeDefined();
    act(() => clock.seek(30));
    expect(original.classList.contains("hidden")).toBe(true);
    const pause = vi.mocked(HTMLMediaElement.prototype.pause);
    pause.mockClear();
    await act(async () => { finish?.(); await Promise.resolve(); });
    expect(pause.mock.instances).toContain(original);
    expect(original.muted).toBe(true);
  });

  it("reuses a pre-seeked video after a gap without reloading or seeking it again", () => {
    const times = new WeakMap<HTMLMediaElement, number>();
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockImplementation(function (this: HTMLMediaElement) {
      return times.get(this) ?? 0;
    });
    const seek = vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set").mockImplementation(function (this: HTMLMediaElement, value: number) {
      times.set(this, value);
    });
    const view = show(project(clip("first", 0, 0, 30), clip("next", 45, 60, 90)), 75);
    act(() => clock.play());
    const prepared = view.container.querySelector<HTMLVideoElement>("video.hidden")!;
    expect(prepared).not.toBeNull();
    expect(prepared.currentTime).toBe(2);
    const source = prepared.src;
    act(() => clock.seek(32));
    expect(view.container.querySelector("video.hidden")).toBe(prepared);
    seek.mockClear();
    act(() => clock.seek(45));
    expect(view.container.querySelector("video:not(.hidden)")).toBe(prepared);
    expect(prepared.src).toBe(source);
    expect(seek.mock.instances).not.toContain(prepared);
  });

  it("reuses the active player when scrubbing and promotes a separately prepared cut", () => {
    const view = show(project(clip("first", 0, 0, 30), clip("next", 30, 60, 90)), 60);
    const original = view.container.querySelector("video")!;
    act(() => clock.seek(30));
    expect(view.container.querySelector("video")).toBe(original);
    act(() => clock.seek(0));
    expect(view.container.querySelector("video")).toBe(original);
    act(() => clock.play());
    const prepared = view.container.querySelector<HTMLVideoElement>("video.hidden")!;
    expect(prepared).not.toBe(original);
    act(() => clock.seek(30));
    expect(view.container.querySelector("video:not(.hidden)")).toBe(prepared);
    expect(original.hasAttribute("src")).toBe(false);
  });

  it("keeps the newest start pending when older requests settle on the reused player", async () => {
    let now = 0;
    let tick: (() => void) | undefined;
    clock.dispose();
    clock = new PlayheadClock({
      now: () => now,
      request: callback => { tick = callback; return 1; },
      cancel: () => { tick = undefined; },
    });
    const view = show(project(clip("first", 0, 0, 30), clip("far", 330, 60, 90)), 360);
    const player = view.container.querySelector("video")!;
    let paused = true;
    vi.spyOn(player, "paused", "get").mockImplementation(() => paused);
    vi.spyOn(player, "pause").mockImplementation(() => { paused = true; });
    const starts: { resolve: () => void; reject: (error: Error) => void }[] = [];
    vi.spyOn(player, "play").mockImplementation(() => new Promise<void>((resolve, reject) => {
      paused = false;
      starts.push({ resolve, reject });
    }));
    act(() => clock.play());
    act(() => clock.seek(330));
    act(() => clock.seek(0));
    expect(view.container.querySelector("video")).toBe(player);
    expect(starts).toHaveLength(3);
    await act(async () => {
      starts[1]!.reject(new Error("superseded start"));
      starts[0]!.resolve();
    });
    expect(clock.starting).toBe(true);
    expect(tick).toBeUndefined();
    expect(player.paused).toBe(false);
    expect(player.muted).toBe(true);
    await act(async () => starts[2]!.resolve());
    expect(clock.starting).toBe(false);
    expect(clock.playing).toBe(true);
    expect(player.muted).toBe(false);
    expect(tick).toBeDefined();
    now = 100;
    act(() => tick!());
    expect(clock.frame).toBe(3);
  });

  it("ignores readiness and error events from an evicted preloader during a new wait", () => {
    const view = show(project(clip("near", 30, 0, 30), clip("far", 330, 60, 90)), 360);
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    const old = view.container.querySelector("video")!;
    expect(old.hasAttribute("src")).toBe(true);
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(0);
    act(() => clock.seek(335));
    const current = view.container.querySelector<HTMLVideoElement>("video:not(.hidden)")!;
    expect(old.isConnected).toBe(false);
    expect(old.hasAttribute("src")).toBe(false);
    expect(clock.buffering).toBe(true);
    vi.spyOn(old, "readyState", "get").mockReturnValue(4);
    fireEvent.canPlay(old);
    fireEvent.error(old);
    expect(clock.buffering).toBe(true);
    expect(recordUnknownEditError).not.toHaveBeenCalled();
    expect(view.container.querySelector("video:not(.hidden)")).toBe(current);
    vi.spyOn(current, "readyState", "get").mockReturnValue(4);
    fireEvent.canPlay(current);
    expect(clock.buffering).toBe(false);
    expect(clock.frame).toBe(335);
    expect(clock.playing).toBe(false);
  });

  it("releases superseded players across repeated distant jumps and short rewinds", () => {
    trackPlayerTimes();
    const view = show(project(clip("first", 0, 0, 30), clip("next", 30, 60, 90),
      clip("far", 330, 30, 60)), 360);
    fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    const seen = new Set<HTMLVideoElement>();
    for (let cycle = 0; cycle < 8; cycle++) {
      for (const [frame, count] of [[0, 3], [35, 2], [10, 3], [335, 2], [150, 0]] as const) {
        act(() => clock.seek(frame));
        const players = [...view.container.querySelectorAll("video")];
        expect(players).toHaveLength(count);
        for (const player of players) seen.add(player);
        for (const player of seen) {
          if (!player.isConnected) expect(player.hasAttribute("src")).toBe(false);
        }
        expect(clock.buffering || clock.starting).toBe(false);
      }
    }
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  });

  it("promotes a prepared clip at its exact boundary when the clock advances across a gap", () => {
    let now = 0;
    let next: (() => void) | undefined;
    clock.dispose();
    clock = new PlayheadClock({
      now: () => now,
      request: (callback) => { next = callback; return 1; },
      cancel: () => { next = undefined; },
    });
    const times = new WeakMap<HTMLMediaElement, number>();
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockImplementation(function (this: HTMLMediaElement) {
      return times.get(this) ?? 0;
    });
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set").mockImplementation(function (this: HTMLMediaElement, value: number) {
      times.set(this, value);
    });
    const view = show(project(clip("first", 0, 0, 30), clip("next", 45, 60, 90)), 75);
    act(() => clock.play());
    const prepared = view.container.querySelector<HTMLVideoElement>("video.hidden")!;
    act(() => { now = 1000; next?.(); });
    expect(clock.position).toBe(30);
    act(() => { now = 2000; next?.(); });
    expect(clock.position).toBe(45);
    expect(view.container.querySelector("video:not(.hidden)")).toBe(prepared);
    expect(prepared.currentTime).toBe(2);
    expect(clock.buffering).toBe(false);
  });

  it("re-seeks a speculative clip when its source mapping changes and bounds preloading to one video", () => {
    const times = new WeakMap<HTMLMediaElement, number>();
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockImplementation(function (this: HTMLMediaElement) {
      return times.get(this) ?? 0;
    });
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set").mockImplementation(function (this: HTMLMediaElement, value: number) {
      times.set(this, value);
    });
    const p = project(clip("first", 0, 0, 30), clip("next", 45, 60, 90), clip("later", 90, 90, 120));
    const props = { clock, config: { url: "http://engine", token: "synthetic" } };
    clock.configure(fps, 120);
    const view = render(<Preview {...props} project={p} />);
    act(() => clock.play());
    expect(view.container.querySelectorAll("video.hidden")).toHaveLength(1);
    const prepared = view.container.querySelector<HTMLVideoElement>("video.hidden")!;
    expect(prepared.muted).toBe(true);
    expect(prepared.currentTime).toBe(2);
    const updated = structuredClone(p);
    updated.tracks[0]!.clips[1]!.sourceIn = 90;
    updated.tracks[0]!.clips[1]!.sourceOut = 120;
    view.rerender(<Preview {...props} project={updated} />);
    expect(view.container.querySelector("video.hidden")).toBe(prepared);
    expect(prepared.currentTime).toBe(3);
  });

  it("falls back to buffering when the prepared video is not ready", () => {
    const states = new WeakMap<HTMLMediaElement, number>();
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockImplementation(function (this: HTMLMediaElement) {
      if (!states.has(this)) states.set(this, this.classList.contains("hidden") ? 0 : 4);
      return states.get(this)!;
    });
    const view = show(project(clip("first", 0, 0, 30), clip("next", 45, 60, 90)), 75);
    act(() => clock.play());
    const prepared = view.container.querySelector<HTMLVideoElement>("video.hidden")!;
    act(() => clock.seek(45));
    expect(view.container.querySelector("video:not(.hidden)")).toBe(prepared);
    expect(clock.buffering).toBe(true);
    states.set(prepared, 2);
    fireEvent.loadedData(prepared);
    expect(clock.buffering).toBe(false);
  });

  it("discards speculative media on pause and retries a failed preload only when active", () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const view = show(project(clip("first", 0, 0, 30), clip("next", 45, 60, 90)), 75);
    act(() => clock.play());
    const prepared = view.container.querySelector<HTMLVideoElement>("video.hidden")!;
    fireEvent.error(prepared);
    expect(warning).toHaveBeenCalledOnce();
    expect(clock.playing).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
    act(() => clock.pause());
    expect(view.container.querySelector("video.hidden")).toBeNull();
    expect(prepared.hasAttribute("src")).toBe(false);
    expect(vi.mocked(HTMLMediaElement.prototype.load).mock.instances).toContain(prepared);
    act(() => clock.play());
    const replacement = view.container.querySelector<HTMLVideoElement>("video.hidden")!;
    expect(replacement).not.toBe(prepared);
    fireEvent.error(replacement);
    act(() => clock.seek(45));
    expect(view.container.querySelector("video:not(.hidden)")).toBe(replacement);
    expect(clock.playing).toBe(true);
    fireEvent.error(replacement);
    expect(clock.playing).toBe(false);
    expect(screen.getByRole("alert")).toBeDefined();
  });

  it.each([false, true])("holds the gap boundary through loading and the actual playback start (conservative: %s)", async (conservative) => {
    let now = 0;
    let next: (() => void) | undefined;
    clock.dispose();
    clock = new PlayheadClock({
      now: () => now,
      request: (callback) => { next = callback; return 1; },
      cancel: () => { next = undefined; },
    });
    let readyState = 0;
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockImplementation(() => readyState);
    let paused = true;
    vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockImplementation(() => paused);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => { paused = true; });
    let finishPlay: (() => void) | undefined;
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementation(() => new Promise<void>((resolve) => {
      finishPlay = () => { paused = false; resolve(); };
    }));
    const view = show(project(clip("after-gap", 30, 60, 90)), 60);
    if (conservative) fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    vi.useFakeTimers();
    try {
      act(() => { clock.seek(28); clock.play(); });
      expect(clock.buffering).toBe(conservative);
      if (conservative) {
        expect(next).toBeUndefined();
        act(() => vi.advanceTimersByTime(300));
        expect(clock.buffering).toBe(false);
      }
    } finally {
      vi.useRealTimers();
    }
    act(() => { now = 200; next?.(); });
    expect(clock.position).toBe(30);
    expect(clock.buffering).toBe(true);
    expect(screen.getByText("Loading optimized preview...")).toBeDefined();
    readyState = 2;
    fireEvent.loadedData(view.container.querySelector("video")!);
    expect(clock.buffering).toBe(false);
    expect(finishPlay).toBeDefined();
    act(() => { now = 1200; next?.(); });
    expect(clock.position).toBe(30);
    await act(async () => { finishPlay?.(); await Promise.resolve(); });
    act(() => { now = 1300; next?.(); });
    expect(clock.position).toBeCloseTo(33);
  });

  it.each([false, true])("pauses other media while a video waits and respects pause before it becomes ready (conservative: %s)", (conservative) => {
    const p = project(clip("video", 0, 0, 90));
    p.assets.push({ ...p.assets[0]!, id: "audio", kind: "audio", proxyPath: null });
    p.tracks.push({ id: "audio-track", kind: "audio", order: 1, muted: false, locked: false,
      clips: [{ ...clip("audio-clip", 0, 0, 90), assetId: "audio" }] });
    const view = show(p, 90);
    if (conservative) fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    const audio = view.container.querySelector("audio")!;
    const video = view.container.querySelector("video")!;
    const pause = vi.mocked(HTMLMediaElement.prototype.pause);
    act(() => clock.play());
    pause.mockClear();
    fireEvent.waiting(video);
    fireEvent.waiting(audio);
    expect(clock.buffering).toBe(true);
    expect(pause.mock.instances).toContain(audio);
    fireEvent.canPlay(video);
    expect(clock.buffering).toBe(true);
    act(() => clock.pause());
    fireEvent.canPlay(audio);
    expect(clock.buffering).toBe(false);
    expect(clock.playing).toBe(false);
  });

  it("waits for all media to start and keeps them muted until the start barrier clears", async () => {
    const paused = new WeakMap<HTMLMediaElement, boolean>();
    const finish = new Map<HTMLMediaElement, () => void>();
    vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockImplementation(function (this: HTMLMediaElement) {
      return paused.get(this) ?? true;
    });
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(function (this: HTMLMediaElement) {
      paused.set(this, true);
    });
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementation(function (this: HTMLMediaElement) {
      return new Promise<void>((resolve) => {
        finish.set(this, () => { paused.set(this, false); resolve(); });
      });
    });
    const p = project(clip("video", 0, 0, 90));
    p.assets.push({ ...p.assets[0]!, id: "audio", kind: "audio", proxyPath: null });
    p.tracks.push({ id: "audio-track", kind: "audio", order: 1, muted: false, locked: false,
      clips: [{ ...clip("audio-clip", 0, 0, 90), assetId: "audio" }] });
    const view = show(p, 90);
    const video = view.container.querySelector("video")!;
    const audio = view.container.querySelector("audio")!;
    act(() => clock.play());
    expect(clock.starting).toBe(true);
    expect(video.muted).toBe(true);
    expect(audio.muted).toBe(true);
    await act(async () => { finish.get(video)?.(); await Promise.resolve(); });
    expect(clock.starting).toBe(true);
    expect(video.muted).toBe(true);
    await act(async () => { finish.get(audio)?.(); await Promise.resolve(); });
    expect(clock.starting).toBe(false);
    expect(video.muted).toBe(false);
    expect(audio.muted).toBe(false);
  });

  it.each([false, true])("keeps advancing past a recovered video wait and still times out a later real stall (recording %s)", recording => {
    vi.useFakeTimers();
    try {
      let now = 0;
      let tick: (() => void) | undefined;
      clock.dispose();
      clock = new PlayheadClock({
        now: () => now,
        request: callback => { tick = callback; return 1; },
        cancel: () => { tick = undefined; },
      });
      const p = project(clip("video", 0, 0, 900));
      p.assets[0]!.durationFrames = 900;
      vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(30);
      const view = show(p, 900);
      const video = view.container.querySelector("video")!;
      act(() => clock.seek(585));
      const recorder = createDiagnosticRecorder();
      const disconnect = recording ? observeTransport(clock, recorder.start({
        fps: p.settings.fps, width: p.settings.width, height: p.settings.height,
      })!) : undefined;
      act(() => clock.play());
      // A queued waiting event can arrive after enough data has already loaded.
      fireEvent.waiting(video);
      expect(clock.buffering).toBe(false);
      const advance = (ms: number) => {
        now += ms;
        time = 585 / 30 + now / 1000;
        const scheduled = tick;
        tick = undefined;
        if (!scheduled) throw new Error("Missing playback tick");
        act(() => { scheduled(); vi.advanceTimersByTime(ms); });
      };
      for (let i = 0; i < 50; i++) advance(100);
      expect(clock.frame).toBe(735);
      expect(screen.queryByRole("alert")).toBeNull();
      advance(100);
      expect(clock.frame).toBe(738);
      vi.spyOn(video, "readyState", "get").mockReturnValue(2);
      fireEvent.waiting(video);
      expect(clock.buffering).toBe(true);
      act(() => vi.advanceTimersByTime(4999));
      expect(screen.queryByRole("alert")).toBeNull();
      act(() => vi.advanceTimersByTime(1));
      expect(screen.getByRole("alert").textContent).toContain("Player: video | Pending: playback");
      expect(clock.playing).toBe(false);
      if (recording) {
        fireEvent.click(screen.getByRole("button", { name: "Retry preview" }));
        disconnect?.();
        recorder.stop();
        const rows = recorder.review().split("\n").slice(1).map(line => JSON.parse(line));
        const waits = rows.filter(r => r.event.kind === "wait");
        expect(waits.length).toBeGreaterThanOrEqual(2);
        const recovery = rows.find(r => r.event.kind === "recovered" && r.event.operation === waits[0].event.operation);
        expect(recovery.frame).toBe(585);
        const timeouts = rows.filter(r => r.event.kind === "PREVIEW_READY_TIMEOUT");
        expect(timeouts).toHaveLength(1);
        expect(timeouts[0]).toMatchObject({ bookmark: true, frame: 738,
          event: { state: { player: "video", pending: "playback", readyState: 2 } } });
        expect(timeouts[0].event.operation).not.toBe(waits[0].event.operation);
        expect(rows.find(r => r.event.kind === "retry").seq).toBeGreaterThan(timeouts[0].seq);
        expect(rows.some(r => r.event.kind === "play")).toBe(true);
        expect(rows.some(r => r.event.kind === "pause")).toBe(true);
      }
    } finally { vi.useRealTimers(); }
  });

  it("copies a pending play timeout without tracing or source paths even if canplay fires again", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const previous = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    vi.useFakeTimers();
    try {
      vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockReturnValue(true);
      vi.mocked(HTMLMediaElement.prototype.play).mockImplementation(() => new Promise<void>(() => undefined));
      const view = show(project(clip("video", 0, 0, 90)), 90);
      act(() => clock.play());
      fireEvent.canPlay(view.container.querySelector("video")!);
      act(() => vi.advanceTimersByTime(5000));
      expect(clock.playing).toBe(false);
      expect(screen.getByRole("alert").textContent).toContain("within 5 seconds");
      expect(writeText).not.toHaveBeenCalled();
      await act(async () => fireEvent.click(screen.getByText("Copy error details")));
      const copied = writeText.mock.calls[0]![0];
      expect(copied).toContain("Player: video | Pending: start | Timeline frames: 0 → 0");
      expect(copied).toContain("Ready: 4");
      expect(copied).not.toMatch(/Synthetic|http:|proxy|token=|Preview video did not/);
    } finally {
      vi.useRealTimers();
      if (previous) Object.defineProperty(navigator, "clipboard", previous);
      else Reflect.deleteProperty(navigator, "clipboard");
    }
  });

  it("cancels the startup deadline when the user pauses before play resolves", async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockReturnValue(true);
      let finish: (() => void) | undefined;
      vi.mocked(HTMLMediaElement.prototype.play).mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
      show(project(clip("video", 0, 0, 90)), 90);
      act(() => clock.play());
      expect(clock.starting).toBe(true);
      act(() => clock.pause());
      await act(async () => { finish?.(); await Promise.resolve(); });
      act(() => vi.advanceTimersByTime(5000));
      expect(clock.playing).toBe(false);
      expect(clock.starting).toBe(false);
      expect(screen.queryByRole("alert")).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it.each([false, true])("does not hold a contiguous split during clock advancement (conservative: %s)", (conservative) => {
    let now = 0;
    let next: (() => void) | undefined;
    clock.dispose();
    clock = new PlayheadClock({
      now: () => now,
      request: (callback) => { next = callback; return 1; },
      cancel: () => { next = undefined; },
    });
    show(project(clip("first", 0, 0, 30), clip("second", 30, 30, 60)), 60);
    if (conservative) fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    act(() => { clock.seek(29); clock.play(); });
    act(() => { now = 100; next?.(); });
    expect(clock.position).toBeCloseTo(32);
    expect(clock.buffering).toBe(false);
  });

  it("holds when a playing user seeks directly into a newly mounted video", () => {
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(0);
    const view = show(project(clip("later", 30, 60, 90)), 60);
    act(() => { clock.play(); clock.seek(35); });
    expect(view.container.querySelector("video")).not.toBeNull();
    expect(clock.position).toBe(35);
    expect(clock.buffering).toBe(true);
  });

  it("stops and reports an audio stall that exceeds the readiness timeout", () => {
    vi.useFakeTimers();
    try {
      const p = project(clip("audio", 0, 0, 90));
      p.assets[0]!.kind = "audio";
      p.tracks[0]!.kind = "audio";
      const view = show(p, 90);
      const recorder = createDiagnosticRecorder();
      const disconnect = observeTransport(clock, recorder.start({
        fps: p.settings.fps, width: p.settings.width, height: p.settings.height,
      })!);
      act(() => clock.play());
      fireEvent.waiting(view.container.querySelector("audio")!);
      expect(screen.getByText("Loading audio...")).toBeDefined();
      act(() => vi.advanceTimersByTime(5000));
      expect(clock.playing).toBe(false);
      expect(clock.buffering).toBe(false);
      expect(screen.getByRole("alert").textContent).toContain("within 5 seconds");
      expect(screen.getByRole("alert").textContent).toContain("Player: audio | Pending: playback");
      fireEvent.click(screen.getByRole("button", { name: "Retry audio" }));
      disconnect();
      recorder.stop();
      const rows = recorder.review().split("\n").slice(1).map(line => JSON.parse(line));
      const wait = rows.find(r => r.event.kind === "wait");
      const timeout = rows.find(r => r.event.kind === "PREVIEW_READY_TIMEOUT");
      expect(timeout).toMatchObject({ bookmark: true, event: {
        operation: wait.event.operation, state: { player: "audio", pending: "playback" },
      } });
      expect(rows.find(r => r.event.kind === "retry" && r.event.player === "audio").seq).toBeGreaterThan(timeout.seq);
    } finally { vi.useRealTimers(); }
  });

  it.each([false, true])("clears a video hold when seeking away from a loading clip (conservative: %s)", (conservative) => {
    vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(0);
    const view = show(project(clip("first", 0, 0, 30), clip("second", 60, 60, 90)), 90);
    if (conservative) fireEvent.click(screen.getByLabelText("Conservative final-frame candidate"));
    expect(clock.buffering).toBe(true);
    act(() => clock.seek(45));
    expect(view.container.querySelector("video:not(.hidden)")).toBeNull();
    expect(view.container.querySelectorAll("video")).toHaveLength(conservative ? 1 : 0);
    expect(clock.buffering).toBe(false);
  });

  it("shows text-only pictures without a gap placeholder and keeps Text below the independent SRT layer", () => {
    const p = createEmptyProject({ id: "p", name: "Text", fps, width: 640, height: 360 });
    const text = { ...newTextClip(p, 0), durationFrames: 30, text: "Editable picture text" };
    p.textTracks = [{ ...newTextTrack(p), clips: [text] }];
    p.captionCues = [{ id: "caption", start: 0, end: 60, text: "Independent subtitle" }];
    const view = show(p, 60);
    expect(screen.queryByText("No clip here")).toBeNull();
    expect(view.container.querySelector(".preview-text-box")!.textContent).toBe(text.text);
    expect(view.container.querySelector(".preview-text")!.nextElementSibling).toBe(view.container.querySelector(".preview-captions"));
    act(() => clock.seek(30));
    expect(view.container.querySelector<SVGGElement>("[data-text-start]")!.style.display).toBe("none");
    expect(screen.getByText("No clip here")).toBeDefined();
    expect(view.container.querySelector(".preview-caption-text")!.textContent).toBe("Independent subtitle");
  });
  it("draws saved subtitles independently of media transforms and clears them at the exclusive end", () => {
    const p = project(clip("c", 0, 0, 60));
    p.captionCues = [{ id: "caption", start: 10, end: 90, text: "Beyond the picture" }];
    const view = show(p, 90);
    act(() => clock.seek(30));
    expect(view.container.querySelector(".preview-caption-text")!.textContent).toBe("Beyond the picture");
    expect(view.container.querySelector(".preview-captions")!.closest(".preview-canvas")).toBeNull();
    act(() => clock.seek(70));
    expect(screen.getByText("No clip here")).toBeDefined();
    expect(view.container.querySelector(".preview-caption-text")!.textContent).toBe("Beyond the picture");
    act(() => clock.seek(90));
    expect(view.container.querySelector(".preview-caption-text")!.textContent).toBe("");
  });
  it("toggles crop from the toolbar and blocks pending, locked and offline selections", () => {
    const p = project(clip("c", 0, 0, 60));
    clock.configure(p.settings.fps, 60);
    const cropControls = { active: false, mode: "free" as const, onActive: vi.fn(), onMode: vi.fn(), onDraft: vi.fn(), onCommit: vi.fn() };
    const canvas = { selectedClipId: "c", onSelect: vi.fn(), onDraft: vi.fn(), onCommit: vi.fn(), onLayer: vi.fn(), cropControls };
    const props = { project: p, clock, config: { url: "http://engine", token: "synthetic" }, canvas };
    const view = render(<Preview {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Crop" }));
    expect(cropControls.onActive).toHaveBeenCalledWith(true);
    view.rerender(<Preview {...props} canvas={{ ...canvas, cropControls: { ...cropControls, active: true } }} />);
    expect(screen.getByRole("button", { name: "Fit to canvas" })).toHaveProperty("disabled", true);
    view.rerender(<Preview {...props} canvas={{ ...canvas, disabledReason: "Resolve pending edit" }} />);
    expect(screen.getByRole("button", { name: "Crop" })).toHaveProperty("disabled", true);
    const locked = { ...p, tracks: p.tracks.map((track) => ({ ...track, locked: true })) };
    view.rerender(<Preview {...props} project={locked} />);
    expect(screen.getByRole("button", { name: "Crop" })).toHaveProperty("disabled", true);
    view.rerender(<Preview {...props} offline={new Set(["a"])} />);
    expect(screen.getByRole("button", { name: "Crop" })).toHaveProperty("disabled", true);
  });
  it("fits the selected visible clip, pauses playback, and blocks unavailable or locked selections", () => {
    const p = project(clip("c", 0, 0, 60));
    p.tracks[0]!.clips[0]!.transform = { x: 0.8, y: 0.3, scale: 2, opacity: 0.4 };
    clock.configure(p.settings.fps, 60);
    const canvas = { selectedClipId: "c", onSelect: vi.fn(), onDraft: vi.fn(), onCommit: vi.fn(), onLayer: vi.fn() };
    const props = { project: p, clock, config: { url: "http://engine", token: "synthetic" }, canvas };
    const view = render(<Preview {...props} />);
    act(() => clock.play());
    fireEvent.click(screen.getByRole("button", { name: "Fit to canvas" }));
    expect(clock.playing).toBe(false);
    expect(canvas.onCommit).toHaveBeenCalledWith("c", { x: 0.5, y: 0.5, scale: 1, opacity: 0.4 });
    view.rerender(<Preview {...props} canvas={{ ...canvas, selectedClipId: null }} />);
    expect(screen.getByRole("button", { name: "Fit to canvas" })).toHaveProperty("disabled", true);
    view.rerender(<Preview {...props} canvas={{ ...canvas, disabledReason: "Resolve pending edit." }} />);
    expect(screen.getByRole("button", { name: "Fit to canvas" })).toHaveProperty("disabled", true);
    const locked = { ...p, tracks: p.tracks.map((track) => ({ ...track, locked: true })) };
    view.rerender(<Preview {...props} project={locked} />);
    expect(screen.getByRole("button", { name: "Fit to canvas" })).toHaveProperty("disabled", true);
    view.rerender(<Preview {...props} offline={new Set(["a"])} />);
    expect(screen.getByRole("button", { name: "Fit to canvas" })).toHaveProperty("disabled", true);
  });

  it.each(["video", "image"] as const)("trims %s in place, and applies zoom/animation around the unchanged source anchor", (kind) => {
    const p = project(clip("c", 0, 0, 60));
    p.assets[0]!.kind = kind;
    p.assets[0]!.width = 200; p.assets[0]!.height = 100;
    p.settings.width = 400; p.settings.height = 200;
    const current = p.tracks[0]!.clips[0]!;
    current.crop = { left: 0.25, right: 0.25, top: 0.1, bottom: 0.1 };
    current.transform = { x: 0.75, y: 0.5, scale: 0.5, opacity: 0.8 };
    current.zoomRanges = [{ id: "zoom-1", version: 1, startPercent: 0, endPercent: 100, startScale: 1, endScale: 2,
      easing: "smoothstep", focus: { x: 0.25, y: 0.75 } }];
    current.animations = { entrance: { id: "entrance.fade", version: 1, durationFrames: 15 } };
    const view = show(p, 60);
    const media = view.container.querySelector<HTMLMediaElement | HTMLImageElement>(kind === "image" ? "img" : "video")!;
    const source = media.src;
    const window = view.container.querySelector<HTMLElement>(".preview-crop-window")!;
    expect(window.style.width).toBe("50%");
    expect(window.style.height).toBe("80%");
    expect(window.style.left).toBe("25%");
    expect(window.style.top).toBe("10%");
    expect(media.style.width).toBe("200%");
    expect(media.style.height).toBe("125%");
    expect(media.style.left).toBe("-50%");
    expect(media.style.top).toBe("-12.5%");
    for (const frame of [0, 7, 14, 30, 59]) {
      act(() => clock.seek(frame));
      const expected = animatedTransform(current.animations, 60, frame, current.transform, current.zoomRanges,
        fittedSize(p.settings, p.assets[0]!));
      const outer = view.container.querySelector<HTMLElement>(".preview-media-frame")!;
      expect(outer.style.transform).toBe(`translate(${(expected.x - 0.5) * 100}%, ${(expected.y - 0.5) * 100}%) scale(${expected.scale})`);
      expect(Number(outer.style.opacity)).toBeCloseTo(expected.opacity);
      expect(media.src).toBe(source);
    }
    const changed = { ...p, tracks: p.tracks.map((track) => ({ ...track,
      clips: track.clips.map((item) => ({ ...item, crop: { left: 0, top: 0, right: 0, bottom: 0 } })),
    })) };
    view.rerender(<Preview config={{ url: "http://engine", token: "synthetic" }} project={changed} clock={clock} />);
    expect(view.container.querySelector(kind === "image" ? "img" : "video")).toBe(media);
    expect(window.style.width).toBe("100%");
    expect(media.style.width).toBe("100%");
    const cleared = { ...changed, tracks: changed.tracks.map((track) => ({ ...track,
      clips: track.clips.map((item) => ({ ...item, crop: undefined })),
    })) };
    view.rerender(<Preview config={{ url: "http://engine", token: "synthetic" }} project={cleared} clock={clock} />);
    expect(view.container.querySelector(kind === "image" ? "img" : "video")).toBe(media);
    expect(media.src).toBe(source);
    expect(view.container.querySelector(".preview-crop-window")).toBeNull();
    expect(view.container.querySelector<HTMLElement>(".preview-media-frame")!.style.transform).toBe("");
    const expected = animatedTransform(current.animations, 60, clock.frame, current.transform, current.zoomRanges,
      fittedSize(p.settings, p.assets[0]!));
    expect(media.style.transform).toBe(`translate(${(expected.x - 0.5) * 100}%, ${(expected.y - 0.5) * 100}%) scale(${expected.scale})`);
    view.rerender(<Preview config={{ url: "http://engine", token: "synthetic" }} project={p} clock={clock} />);
    expect(view.container.querySelector(kind === "image" ? "img" : "video")).toBe(media);
    expect(media.src).toBe(source);
    expect(media.style.transform).toBe("");
    expect(view.container.querySelector<HTMLElement>(".preview-crop-window")!.style.width).toBe("50%");
  });

  it("uses changed project canvas dimensions for the displayed aspect without changing clip data", () => {
    const original = project(clip("c", 0, 0, 60));
    const view = show(original, 60);
    expect(view.container.querySelector<HTMLElement>(".preview-frame")!.style.aspectRatio).toBe("640 / 360");
    const portrait = { ...original, settings: { ...original.settings, width: 360, height: 640 } };
    view.rerender(<Preview project={portrait} clock={clock} config={{ url: "http://engine", token: "synthetic" }} />);
    expect(view.container.querySelector<HTMLElement>(".preview-frame")!.style.aspectRatio).toBe("360 / 640");
    expect(portrait.tracks).toEqual(original.tracks);
  });

  it("zooms only the preview view and keeps controls outside its scrolling viewport", () => {
    const p = project(clip("c", 0, 0, 60));
    p.tracks[0]!.clips[0]!.zoomRanges = [{ id: "zoom-1", version: 1, startPercent: 0, endPercent: 100,
      startScale: 1, endScale: 2, easing: "smoothstep", focus: { x: 0.25, y: 0.75 } }];
    const original = structuredClone(p);
    const onCommit = vi.fn();
    clock.configure(fps, 60);
    const view = render(<Preview project={p} clock={clock} config={{ url: "http://engine", token: "synthetic" }}
      canvas={{ selectedClipId: "c", onSelect: vi.fn(), onDraft: vi.fn(), onCommit, onLayer: vi.fn() }} />);
    const viewport = screen.getByRole("region", { name: "Preview viewport" });
    const frame = view.container.querySelector<HTMLElement>(".preview-frame")!;
    const video = view.container.querySelector("video")!;
    const source = video.src;
    const transform = video.style.transform;
    const zoomIn = screen.getByRole("button", { name: "Zoom in preview view" });
    const zoomOut = screen.getByRole("button", { name: "Zoom out preview view" });
    expect(viewport.contains(frame)).toBe(true);
    expect(viewport.contains(zoomIn)).toBe(false);
    expect(zoomIn.closest("[data-preview-view-control]")).not.toBeNull();
    expect(screen.queryByText(/Editing original|Optimized preview/)).toBeNull();
    Object.defineProperties(viewport, { clientWidth: { value: 200 }, clientHeight: { value: 100 } });
    viewport.scrollLeft = 80;
    viewport.scrollTop = 30;
    vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 200, 100));
    vi.spyOn(frame, "getBoundingClientRect")
      .mockReturnValueOnce(new DOMRect(-80, -30, 400, 200))
      .mockReturnValue(new DOMRect(-80, -30, 500, 250));
    fireEvent.click(zoomIn);
    expect(screen.getByText("125% of fit")).toBeDefined();
    expect(frame.style.width).toContain("125cqw");
    expect(viewport.scrollLeft).toBe(125);
    expect(viewport.scrollTop).toBe(50);
    fireEvent.click(zoomOut);
    fireEvent.click(zoomOut);
    expect(screen.getByText("75% of fit")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Fit preview" }));
    expect(screen.getByText("100% of fit")).toBeDefined();
    expect(view.container.querySelector("video")).toBe(video);
    expect(video.src).toBe(source);
    expect(video.style.transform).toBe(transform);
    expect(onCommit).not.toHaveBeenCalled();
    expect(p).toEqual(original);
    expect(clock.frame).toBe(0);
    const keyListener = vi.fn();
    window.addEventListener("keydown", keyListener);
    fireEvent.keyDown(viewport, { key: "ArrowRight" });
    expect(keyListener).not.toHaveBeenCalled();
    window.removeEventListener("keydown", keyListener);
  });

  it("steps through a cut in both directions and seeks the matching source frame", () => {
    const view = show(project(clip("first", 0, 0, 30), clip("second", 30, 60, 90)), 60);
    const video = view.container.querySelector("video")!;
    const source = video.src;
    act(() => { clock.seek(29); clock.play(); clock.stepFrame(1); });
    expect(clock.playing).toBe(false);
    expect(clock.frame).toBe(30);
    expect(view.container.querySelector("video")).toBe(video);
    expect(video.currentTime).toBe(2);
    act(() => clock.stepFrame(-1));
    expect(clock.frame).toBe(29);
    expect(view.container.querySelector("video")).toBe(video);
    expect(video.currentTime).toBe(29 / 30);
    expect(video.src).toBe(source);
  });

  it("evaluates video/image animations on scrub in project frames without changing media sources or audio", () => {
    const p = project(clip("c", 0, 0, 60));
    const current = p.tracks[0]!.clips[0]!;
    current.transform = { x: 0.6, y: 0.5, scale: 0.8, opacity: 0.6 };
    current.animations = { entrance: { id: "entrance.slide-left", version: 1, durationFrames: 15 },
      exit: { id: "exit.fade", version: 1, durationFrames: 15 } };
    const view = show(p, 60);
    const video = view.container.querySelector("video")!;
    const source = video.src;
    for (const frame of [0, 7, 14, 30, 45, 52, 59, 0]) {
      act(() => clock.seek(frame));
      const expected = animatedTransform(current.animations, 60, frame, current.transform);
      expect(video.style.transform).toBe(`translate(${(expected.x - 0.5) * 100}%, ${(expected.y - 0.5) * 100}%) scale(${expected.scale})`);
      expect(Number(video.style.opacity)).toBeCloseTo(expected.opacity);
      expect(video.src).toBe(source);
      expect(video.volume).toBe(1);
    }
    const image = structuredClone(p); image.assets[0]!.kind = "image";
    image.assets[0]!.sourcePath = "C:\\Synthetic.png"; image.assets[0]!.proxyPath = null;
    view.rerender(<Preview config={{ url: "http://engine", token: "synthetic" }} project={image} clock={clock} />);
    act(() => clock.seek(59));
    expect(view.container.querySelector("img")!.style.opacity).toBe("0");
    const cleared = structuredClone(image); delete cleared.tracks[0]!.clips[0]!.animations;
    view.rerender(<Preview config={{ url: "http://engine", token: "synthetic" }} project={cleared} clock={clock} />);
    expect(view.container.querySelector("img")!.style.opacity).toBe("0.6");
  });
  it("uses saved speed for video/audio source mapping and pitch-preserving playback, independently of transport rate", () => {
    const p = project({ ...clip("c", 0, 0, 120), speed: 2 });
    const view = show(p, 60);
    act(() => { clock.seek(15); clock.setRate(1.5); });
    const video = view.container.querySelector("video")!;
    expect(video.currentTime).toBe(1);
    expect(video.playbackRate).toBe(3);
    expect(video.preservesPitch).toBe(true);
    const changed = structuredClone(p);
    changed.tracks[0]!.clips[0]!.speed = 0.5;
    view.rerender(<Preview config={{ url: "http://engine", token: "synthetic" }} project={changed} clock={clock} />);
    expect(video.currentTime).toBe(0.25);
    expect(video.playbackRate).toBe(0.75);
    const audio = structuredClone(changed);
    audio.tracks[0]!.kind = "audio";
    audio.tracks[0]!.clips[0]!.sourceOut = 240;
    view.rerender(<Preview config={{ url: "http://engine", token: "synthetic" }} project={audio} clock={clock} />);
    const element = view.container.querySelector("audio")!;
    expect(element.currentTime).toBe(0.25);
    expect(element.playbackRate).toBe(0.75);
    expect(element.preservesPitch).toBe(true);
    expect(element.loop).toBe(true);
  });
  it("updates static video/image transforms without restarting media and clips them to the project canvas", () => {
    const p = project(clip("c", 0, 0, 90));
    p.settings.width = 360;
    p.settings.height = 640;
    const view = show(p, 90);
    const video = view.container.querySelector("video")!;
    const source = video.src;
    const changed = structuredClone(p);
    changed.tracks[0]!.clips[0]!.transform = { x: 0.75, y: 0.25, scale: 2, opacity: 0.4 };
    view.rerender(<Preview config={{ url: "http://engine", token: "synthetic" }} project={changed} clock={clock} />);
    expect(video.style.transform).toBe("translate(25%, -25%) scale(2)");
    expect(video.style.opacity).toBe("0.4");
    expect(video.src).toBe(source);
    expect(view.container.querySelector(".preview-canvas")?.contains(video)).toBe(true);
    expect((view.container.querySelector(".preview-frame") as HTMLElement).style.aspectRatio).toBe("360 / 640");
    const still = structuredClone(changed);
    still.assets[0]!.kind = "image";
    still.assets[0]!.proxyPath = null;
    still.assets[0]!.sourcePath = "C:\\Still.png";
    view.rerender(<Preview config={{ url: "http://engine", token: "synthetic" }} project={still} clock={clock} />);
    expect(view.container.querySelector("img")?.style.transform).toBe("translate(25%, -25%) scale(2)");
  });
  it("plays originals while optional preparation is queued, running or failed", () => {
    const p = project(clip("waiting", 0, 0, 90));
    p.assets[0]!.proxyPath = null;
    clock.configure(fps, 90);
    const onRefreshStatus = vi.fn();
    const onPreviewJob = vi.fn();
    const props = { project: p, clock, config: { url: "http://engine", token: "synthetic" }, onRefreshStatus, onPreviewJob };
    const queued: ProxyState = { assetId: "a", state: "queued", percent: 0 };
    const view = render(<Preview {...props} proxyStates={new Map([["a", queued]])} />);
    expect(screen.queryByText(/Editing original/)).toBeNull();
    expect(view.container.querySelector("video")?.getAttribute("src")).toContain("/media/a/source");
    expect(view.container.querySelector("video")?.className).toBe("");
    expect(screen.queryByRole("button", { name: "Cancel preparation" })).toBeNull();
    view.rerender(<Preview {...props} proxyStates={new Map([["a", { ...queued, state: "running", percent: 42 }]])} />);
    expect(screen.queryByText(/42%/)).toBeNull();
    const diagnosticId = "00000000-0000-4000-8000-000000000075";
    view.rerender(<Preview {...props} proxyStates={new Map([["a", {
      ...queued, state: "failed", message: "Encoder failed.", diagnosticId,
    }]])} />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: "View preview problem" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Retry optimized preview" })).toBeNull();
    expect(onPreviewJob).not.toHaveBeenCalled();
    view.rerender(<Preview {...props} project={{ ...p, assets: [{ ...p.assets[0]!, proxyPath: "proxies/a.mp4" }] }}
      proxyStates={new Map([["a", { ...queued, state: "done", percent: 100 }]])} />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(view.container.querySelector("video")?.className).toBe("");
  });

  it("explains offline visual and audio media, avoids source requests and recovers after relinking", () => {
    const p = project(clip("offline", 0, 0, 90));
    clock.configure(fps, 90);
    const props = { project: p, clock, config: { url: "http://engine", token: "synthetic" }, onRefreshStatus: vi.fn() };
    const view = render(<Preview {...props} offline={new Set(["a"])} refreshingStatus />);
    expect(screen.getByRole("alert").textContent).toContain("Right-click the asset in Assets and choose Relink");
    expect(view.container.querySelector("video, audio, img")).toBeNull();
    expect((screen.getByRole("button", { name: "Refreshing preview status..." }) as HTMLButtonElement).disabled).toBe(true);
    view.rerender(<Preview {...props} offline={new Set()} />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(view.container.querySelector("video")?.getAttribute("src")).toContain("/media/a/proxy");
    const audio: Project = { ...p, assets: [{ ...p.assets[0]!, kind: "audio", proxyPath: null }],
      tracks: [{ ...p.tracks[0]!, kind: "audio" }] };
    view.rerender(<Preview {...props} project={audio} offline={new Set(["a"])} />);
    expect(screen.getByRole("alert").textContent).toContain("Media is offline");
    expect(view.container.querySelector("audio")).toBeNull();
  });

  it("loads and clock-synchronizes a dedicated audio-track clip", () => {
    const music: Project = {
      ...createEmptyProject({ id: "audio-project", name: "Audio", fps, width: 640, height: 360 }),
      assets: [{
        id: "music", name: "music.wav", kind: "audio", mediaMode: "reference", sourcePath: "C:\\music.wav",
        contentHash: "music", durationFrames: 2000, fps: { num: 1000, den: 1 }, width: null, height: null,
        hasAudio: true, proxyPath: null,
      }],
      tracks: [{ id: "audio-track", kind: "audio", order: 0, muted: false, locked: false, clips: [
        { id: "audio-clip", assetId: "music", timelineStart: 30, sourceIn: 0, sourceOut: 120, speed: 1, audioLinked: true },
      ] }],
    };
    const view = show(music, 150);
    act(() => clock.seek(60));
    expect(screen.getByText("No video at playhead; audio track is active")).toBeDefined();
    const audio = view.container.querySelector("audio");
    expect(audio?.getAttribute("src")).toBe("http://engine/media/music/source?token=synthetic");
    fireEvent.loadedMetadata(audio!);
    expect(audio?.loop).toBe(true);
    expect(setTime).toHaveBeenCalledWith(1);
    vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockReturnValue(true);
    act(() => clock.play());
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
  });

  it.each([33, 27])("seeks dedicated audio across a short source jump to frame %i", (sourceIn) => {
    const p = project(clip("first", 0, 0, 30), clip("second", 30, sourceIn, sourceIn + 30));
    p.tracks[0]!.kind = "audio";
    show(p, 60);
    act(() => clock.play());
    time = 1;
    setTime.mockClear();
    act(() => clock.seek(30));
    expect(setTime).toHaveBeenCalledExactlyOnceWith(sourceIn / 30);
  });

  it("releases a dedicated audio player on unmount while its play request is pending", async () => {
    const p = project(clip("bed", 0, 0, 60));
    p.tracks[0]!.kind = "audio";
    const view = show(p, 60);
    const player = view.container.querySelector("audio")!;
    expect(player.hasAttribute("src")).toBe(true);
    vi.spyOn(player, "paused", "get").mockReturnValue(true);
    let rejectPlay!: (reason: Error) => void;
    vi.spyOn(player, "play").mockImplementation(() => new Promise<void>((_, reject) => { rejectPlay = reject; }));
    const pause = vi.spyOn(player, "pause").mockClear();
    const load = vi.spyOn(player, "load").mockClear();
    act(() => clock.play());
    expect(clock.starting).toBe(true);
    view.unmount();
    expect(clock.starting).toBe(false);
    expect(pause).toHaveBeenCalled();
    expect(player.hasAttribute("src")).toBe(false);
    expect(load).toHaveBeenCalled();
    await act(async () => rejectPlay(new Error("retired player")));
    expect(clock.playing).toBe(true);
    expect(clock.buffering).toBe(false);
  });

  it("keeps dedicated audio continuous across an unchanged source split", () => {
    const p = project(clip("first", 0, 0, 30), clip("second", 30, 30, 60));
    p.tracks[0]!.kind = "audio";
    show(p, 60);
    act(() => clock.play());
    time = 1;
    setTime.mockClear();
    act(() => clock.seek(30));
    expect(setTime).not.toHaveBeenCalled();
  });

  it("renders overlapping visual tracks in back-to-front DOM order", () => {
    const layered: Project = {
      ...project(clip("bottom-clip", 0, 0, 90)),
      assets: [
        project().assets[0]!,
        {
          id: "image-top", name: "top.png", kind: "image", mediaMode: "reference", sourcePath: "C:\\top.png",
          contentHash: "top", durationFrames: 90, fps: null, width: 640, height: 360, hasAudio: false, proxyPath: null,
        },
      ],
      tracks: [
        { id: "bottom", kind: "video", order: 0, muted: false, locked: false, clips: [clip("bottom-clip", 0, 0, 90)] },
        { id: "top", kind: "overlay", order: 1, muted: false, locked: false, clips: [{ ...clip("top-clip", 0, 0, 90), assetId: "image-top" }] },
      ],
    };
    const view = show(layered, 90);
    expect(view.container.querySelector("video")?.className).toBe("");
    expect(view.container.querySelector("img")?.className).toBe("");
    expect(Array.from(view.container.querySelectorAll(".preview-frame video, .preview-frame img"))
      .map((element) => element.tagName)).toEqual(["VIDEO", "IMG"]);
  });

  it("shows a still-image source in the preview for its timeline clip", () => {
    const still: Project = {
      ...project(clip("still-clip", 0, 0, 150)),
      assets: [{
        id: "a", name: "still.png", kind: "image", mediaMode: "reference", sourcePath: "C:\\still.png",
        contentHash: "still", durationFrames: 150, fps: null, width: 640, height: 360, hasAudio: false, proxyPath: null,
      }],
    };
    const view = show(still, 150);
    expect(view.container.querySelector("img")?.getAttribute("src"))
      .toBe("http://engine/media/a/source?token=synthetic");
    expect(view.container.querySelector("img")?.className).toBe("");
  });

  it("holds the inclusive last frame of a trimmed clip, not its exclusive out-frame", () => {
    const view = show(project(clip("trimmed", 0, 30, 60)), 30);
    act(() => clock.seek(30));
    expect(time).toBeCloseTo(59 / 30, 8);
    fireEvent.loadedMetadata(view.container.querySelector("video")!);
    expect(time).toBeCloseTo(59 / 30, 8);
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
  });

  it("forces a seek across a short removed range while playing the same source", () => {
    show(project(clip("first", 0, 0, 30), clip("second", 30, 33, 63)), 60);
    act(() => clock.play());
    time = 1;
    setTime.mockClear();
    act(() => clock.seek(30));
    expect(setTime).toHaveBeenCalledExactlyOnceWith(1.1);
  });

  it("forces a short backward/repeated-source transition instead of allowing drift tolerance to skip it", () => {
    show(project(clip("first", 0, 0, 30), clip("repeat", 30, 27, 57)), 60);
    act(() => clock.play());
    time = 1;
    setTime.mockClear();
    act(() => clock.seek(30));
    expect(setTime).toHaveBeenCalledExactlyOnceWith(0.9);
  });

  it("pauses the newly active video when playback is stopped after a clip transition", () => {
    vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockReturnValue(true);
    const firstAsset = project().assets[0]!;
    const secondAsset = { ...firstAsset, id: "b", name: "Second", proxyPath: "proxies/b.mp4" };
    const p: Project = {
      ...project(clip("first", 0, 0, 30), { ...clip("second", 30, 0, 30), assetId: "b" }),
      assets: [firstAsset, secondAsset],
    };
    const view = show(p, 60);
    act(() => clock.play());
    act(() => clock.seek(30));
    const activeVideo = view.container.querySelector("video:not(.hidden)");
    expect(activeVideo).not.toBeNull();
    vi.mocked(HTMLMediaElement.prototype.pause).mockClear();
    act(() => clock.pause());
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
  });

  it("does not force a seek across a contiguous split", () => {
    show(project(clip("first", 0, 0, 30), clip("second", 30, 30, 60)), 60);
    act(() => clock.play());
    time = 1;
    setTime.mockClear();
    act(() => clock.seek(30));
    expect(setTime).not.toHaveBeenCalled();
  });

  it("holds the final visible frame before a discontinuity so native playback cannot advance into the removed range", () => {
    show(project(clip("first", 0, 0, 30), clip("second", 30, 33, 63)), 60);
    act(() => clock.play());
    vi.mocked(HTMLMediaElement.prototype.pause).mockClear();
    time = 1;
    act(() => clock.seek(29.5));
    expect(time).toBeCloseTo(29 / 30, 8);
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalledTimes(1);
  });

  it("does not pause native playback just before a contiguous split", () => {
    show(project(clip("first", 0, 0, 30), clip("second", 30, 30, 60)), 60);
    act(() => clock.play());
    vi.mocked(HTMLMediaElement.prototype.pause).mockClear();
    time = 29.5 / 30;
    setTime.mockClear();
    act(() => clock.seek(29.5));
    expect(setTime).not.toHaveBeenCalled();
    expect(HTMLMediaElement.prototype.pause).not.toHaveBeenCalled();
  });

  it("forces a seek after a gap even when drift is below the playback tolerance", () => {
    show(project(clip("first", 0, 0, 30), clip("second", 33, 33, 63)), 63);
    act(() => clock.play());
    act(() => clock.seek(31));
    expect(screen.getByText("No clip here")).toBeDefined();
    time = 1.05;
    setTime.mockClear();
    act(() => clock.seek(33));
    expect(setTime).toHaveBeenCalledExactlyOnceWith(1.1);
    expect(screen.queryByText("No clip here")).toBeNull();
  });

  it("shows audio activity during a trailing gap with no visible video", () => {
    const p = project(clip("video", 0, 0, 30));
    p.tracks.push({ id: "audio", kind: "audio", order: 1, muted: false, locked: false,
      clips: [clip("audio-clip", 0, 0, 60)] });
    show(p, 60);
    act(() => clock.seek(60));
    expect(screen.getByText("No video at playhead; audio track is active")).toBeDefined();
  });

  it("still clamps to a shorter proxy and never reloads it for a same-source cut", () => {
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(1.5);
    const view = show(project(clip("first", 0, 0, 30), clip("second", 30, 33, 63)), 60);
    const video = view.container.querySelector("video")!;
    const original = video.getAttribute("src");
    act(() => clock.seek(60));
    expect(time).toBeCloseTo(1.5 - 1 / 30, 8);
    expect(view.container.querySelector("video")).toBe(video);
    expect(video.getAttribute("src")).toBe(original);
  });

  it("uses rational project time with different native asset fps", () => {
    const p = project(clip("trimmed", 0, 30, 60));
    p.settings.fps = { num: 30000, den: 1001 };
    p.assets[0]!.fps = { num: 60, den: 1 };
    show(p, 30);
    act(() => clock.seek(30));
    expect(time).toBeCloseTo(59 * 1001 / 30000, 8);
  });

  it("detects an edited source mapping even when clip and asset identity stay the same", () => {
    const p = project(clip("same-id", 0, 0, 30));
    const view = show(p, 30);
    act(() => clock.play());
    time = 0;
    setTime.mockClear();
    const edited = project(clip("same-id", 0, 3, 33));
    view.rerender(<Preview project={edited} clock={clock} config={{ url: "http://engine", token: "synthetic" }} />);
    expect(setTime).toHaveBeenCalledExactlyOnceWith(0.1);
  });

  it("surfaces rejected playback and retries only after an explicit user action", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockReturnValue(true);
    vi.mocked(HTMLMediaElement.prototype.play)
      .mockRejectedValueOnce(new DOMException("Playback requires a gesture.", "NotAllowedError"))
      .mockResolvedValueOnce();
    show(project(clip("play", 0, 0, 30)), 30);
    act(() => clock.play());
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("NotAllowedError"));
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Retry preview" })));
    expect(clock.playing).toBe(false);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
    act(() => clock.play());
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("surfaces decode errors and retries the active proxy", async () => {
    const view = show(project(clip("decode", 0, 0, 30)), 30);
    const video = view.container.querySelector("video")!;
    fireEvent.error(video);
    expect(screen.getByRole("alert").textContent).toContain("could not be loaded or decoded");
    const viewport = screen.getByRole("region", { name: "Preview viewport" });
    const scrollTo = vi.fn();
    Object.defineProperty(viewport, "scrollTo", { value: scrollTo });
    const guidance = screen.getByRole("button", { name: "View preview problem" });
    expect(viewport.contains(guidance)).toBe(false);
    fireEvent.click(guidance);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
    const previousSource = video.getAttribute("src");
    fireEvent.click(screen.getByRole("button", { name: "Retry preview" }));
    expect(video.getAttribute("src")).toBe(previousSource);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(video.className).not.toContain("hidden");
  });

  it.each([
    [1, "Preview loading or playback was interrupted"], [2, "Preview could not read media from the engine"],
    [3, "The media player could not decode this source"], [4, "This source cannot play directly"],
  ])("maps browser media error %i to specific guidance without recording a known error", (code, title) => {
    const view = show(project(clip("c", 0, 0, 30)), 30);
    const video = view.container.querySelector("video")!;
    Object.defineProperty(video, "error", { configurable: true, value: { code } });
    fireEvent.error(video);
    expect(screen.getByText(title)).toBeDefined();
    expect(screen.getByRole("alert").textContent).toContain("not a timeline edit");
    expect(recordUnknownEditError).not.toHaveBeenCalled();
    expect(clock.playing).toBe(false);
    expect(screen.getByRole("button", { name: "Retry preview" })).toBeDefined();
  });

  it("records an unknown playback envelope without persisting private details and does not spam on rerender", async () => {
    const p = project(clip("c", 0, 0, 30));
    const view = show(p, 30);
    fireEvent.error(view.container.querySelector("video")!);
    await act(async () => undefined);
    expect(recordUnknownEditError).toHaveBeenCalledExactlyOnceWith({ url: "http://engine", token: "synthetic" }, {
      code: "PREVIEW_MEDIA_FAILED", operation: "preview", stage: "playback", outcome: "unavailable",
    });
    view.rerender(<Preview config={{ url: "http://engine", token: "synthetic" }} project={p} clock={clock} />);
    expect(recordUnknownEditError).toHaveBeenCalledOnce();
  });

  it("surfaces unknown recording failures without retrying playback or requesting optimization", async () => {
    vi.mocked(recordUnknownEditError).mockResolvedValueOnce({ ok: false, code: "ERROR_INBOX_FULL", message: "full" });
    vi.spyOn(HTMLMediaElement.prototype, "paused", "get").mockReturnValue(true);
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(new Error("private C:\\Secret\\clip.mp4"));
    const p = project(clip("c", 0, 0, 30)), onPreviewJob = vi.fn();
    clock.configure(fps, 30);
    render(<Preview project={p} clock={clock} config={{ url: "http://engine", token: "synthetic" }} onPreviewJob={onPreviewJob} />);
    act(() => clock.play());
    await waitFor(() => expect(screen.getByText(/could not be recorded for development/)).toBeDefined());
    expect(JSON.stringify(vi.mocked(recordUnknownEditError).mock.calls)).not.toContain("Secret");
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
    expect(onPreviewJob).not.toHaveBeenCalled();
    expect(clock.playing).toBe(false);
    expect(screen.getByRole("alert", { name: "Preview problem" }).querySelector("details")?.open).toBe(false);
  });

  it("explains image and audio failures without offering video preparation for either", () => {
    const p = project(clip("c", 0, 0, 30));
    p.assets[0]!.kind = "image";
    p.assets[0]!.proxyPath = null;
    const view = show(p, 30);
    fireEvent.error(view.container.querySelector("img")!);
    expect(screen.getByText("The preview image could not be loaded")).toBeDefined();
    const audio = structuredClone(p);
    audio.assets[0]!.kind = "audio";
    audio.tracks[0]!.kind = "audio";
    view.rerender(<Preview config={{ url: "http://engine", token: "synthetic" }} project={audio} clock={clock} />);
    const el = view.container.querySelector("audio")!;
    Object.defineProperty(el, "error", { configurable: true, value: { code: 3 } });
    fireEvent.error(el);
    expect(screen.getByText("The media player could not decode this source")).toBeDefined();
    expect(screen.getByRole("button", { name: "Retry audio" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Prepare optimized preview" })).toBeNull();
    expect(recordUnknownEditError).not.toHaveBeenCalled();
  });

  it("bounds original readiness at five seconds without queuing a full conversion automatically", () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockReturnValue(0);
      const p = project(clip("slow", 0, 0, 90));
      p.assets[0]!.proxyPath = null;
      const onPreviewJob = vi.fn();
      clock.configure(fps, 90);
      render(<Preview project={p} clock={clock} config={{ url: "http://engine", token: "test" }} onPreviewJob={onPreviewJob} />);
      expect(screen.getByText("Loading original...")).toBeDefined();
      act(() => vi.advanceTimersByTime(4999));
      expect(screen.queryByRole("alert")).toBeNull();
      act(() => vi.advanceTimersByTime(1));
      expect(screen.getByRole("alert").textContent).toContain("within 5 seconds");
      expect(onPreviewJob).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: "Prepare optimized preview" }));
      expect(onPreviewJob).toHaveBeenCalledExactlyOnceWith("a", "prepare");
      expect(clock.playing).toBe(false);
    } finally { vi.useRealTimers(); }
  });

  it("keeps the original source during playback and switches to a completed proxy only after pause", () => {
    const original = project(clip("play", 0, 0, 90));
    original.assets[0]!.proxyPath = null;
    clock.configure(fps, 90);
    const props = { clock, config: { url: "http://engine", token: "test" } };
    const view = render(<Preview {...props} project={original} />);
    const video = view.container.querySelector("video")!;
    expect(video.getAttribute("src")).toContain("/source");
    act(() => clock.seek(30));
    act(() => clock.play());
    const optimized = { ...original, assets: [{ ...original.assets[0]!, proxyPath: "proxies/a.mp4" }] };
    view.rerender(<Preview {...props} project={optimized} />);
    expect(video.getAttribute("src")).toContain("/source");
    expect(screen.queryByText(/pause to switch/)).toBeNull();
    expect(clock.playing).toBe(true);
    act(() => clock.pause());
    expect(video.getAttribute("src")).toContain("/proxy");
    expect(clock.frame).toBe(30);
    expect(clock.playing).toBe(false);
    expect(setTime).toHaveBeenLastCalledWith(1);
  });

  it("clears the readiness timeout only after a frame loads, not merely metadata", () => {
    vi.useFakeTimers();
    try {
      let readyState = 0;
      vi.spyOn(HTMLMediaElement.prototype, "readyState", "get").mockImplementation(() => readyState);
      const p = project(clip("load", 0, 0, 90));
      p.assets[0]!.proxyPath = null;
      const view = show(p, 90);
      const video = view.container.querySelector("video")!;
      fireEvent.loadedMetadata(video);
      expect(screen.getByText("Loading original...")).toBeDefined();
      readyState = 2;
      fireEvent.loadedData(video);
      expect(screen.queryByText("Loading original...")).toBeNull();
      act(() => vi.advanceTimersByTime(5000));
      expect(screen.queryByRole("alert")).toBeNull();
    } finally { vi.useRealTimers(); }
  });
});
