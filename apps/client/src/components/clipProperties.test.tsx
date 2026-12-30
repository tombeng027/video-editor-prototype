// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Project } from "@ve/schema";
import { applyCommands, createEmptyProject } from "@ve/timeline-core";
import { splitZooms } from "@ve/schema";
import { ClipProperties, pickBarHandle } from "./ClipProperties.js";
import * as api from "../projectApi.js";

const project: Project = {
  ...createEmptyProject({ id: "p", name: "Properties", fps: { num: 30, den: 1 }, width: 640, height: 360 }),
  assets: [{ id: "a", kind: "video", name: "Video", mediaMode: "reference", sourcePath: "C:\\Video.mp4",
    contentHash: "fixture", durationFrames: 300, fps: { num: 30, den: 1 }, width: 640, height: 360, hasAudio: true, proxyPath: null }],
  tracks: [{ id: "t", kind: "video", order: 0, muted: false, locked: false, clips: [
    { id: "c", assetId: "a", timelineStart: 0, sourceIn: 0, sourceOut: 90, speed: 1, audioLinked: true },
    { id: "other", assetId: "a", timelineStart: 90, sourceIn: 30, sourceOut: 60, speed: 1, audioLinked: true },
  ] }],
};
afterEach(cleanup);
const props = () => ({ project, selectedClipId: "c", onTrim: vi.fn(), onTransform: vi.fn(), onSpeed: vi.fn(), onAnimations: vi.fn() });
const expand = (section: "Trim" | "Appearance") => {
  const summary = screen.getByText(section, { selector: "summary" });
  if (!summary.closest("details")!.open) fireEvent.click(summary);
};
const change = (label: string, value: string) => {
  expand(label.startsWith("Source") ? "Trim" : "Appearance");
  fireEvent.change(screen.getByRole("spinbutton", { name: label }), { target: { value } });
};

describe("Clip properties", () => {
  it("keeps rejected speed and volume drafts separate and clears them on correction or deselection", () => {
    const p = { ...props(), onVolume: vi.fn(), onDraftStatus: vi.fn() };
    const view = render(<ClipProperties {...p} />);
    const speed = screen.getByRole("spinbutton", { name: "Clip speed (x)" });
    const volume = screen.getByRole("spinbutton", { name: "Clip volume (%)" });
    fireEvent.change(speed, { target: { value: "6" } });
    fireEvent.blur(speed);
    fireEvent.change(volume, { target: { value: "120" } });
    fireEvent.blur(volume);
    expect(screen.getByRole("alert").textContent).toMatch(/Speed.*Volume/);
    fireEvent.change(speed, { target: { value: "1" } });
    fireEvent.blur(speed);
    expect(screen.getByRole("alert").textContent).not.toContain("Speed");
    expect(p.onDraftStatus).toHaveBeenLastCalledWith("invalid");
    expect(p.onVolume).not.toHaveBeenCalled();
    expect(p.onSpeed).not.toHaveBeenCalled();
    view.rerender(<ClipProperties {...p} selectedClipId={null} />);
    expect(p.onDraftStatus).toHaveBeenLastCalledWith(null);
  });

  it("applies a saved custom design only on confirmation and keeps a snapshot", async () => {
    const effects = { entrance: { shake: 50, tint: 25 }, exit: {} };
    const design = { id: "00000000-0000-4000-8000-000000000001", name: "Two", layout: "vertical" as const,
      regions: [{ effects, entrance: { id: "entrance.fade" as const, version: 1 as const, durationFrames: 15 } },
        { exit: { id: "exit.fade" as const, version: 1 as const, durationFrames: 15 } }] };
    const load = vi.spyOn(api, "getAnimationLibrary").mockResolvedValue({ ok: true, data: {
      version: 1, revision: 1, lastOperationId: null, designs: [design],
    } });
    const p = { ...props(), onMotionPreview: vi.fn() };
    const config = { url: "http://localhost", token: "test" };
    const view = render(<ClipProperties {...p} config={config} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    expect(load).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("combobox", { name: "Animation type" }), { target: { value: "custom" } });
    await screen.findByRole("option", { name: "Two" });
    fireEvent.change(screen.getByRole("combobox", { name: "Custom design" }), { target: { value: design.id } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Entrance length (% of clip)" }), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "Preview entrance" }));
    expect(p.onMotionPreview).toHaveBeenLastCalledWith("c", expect.objectContaining({
      regions: expect.arrayContaining([expect.objectContaining({ entrance: expect.objectContaining({ durationPercent: 30 }) })]),
    }), 0);
    fireEvent.change(screen.getByRole("spinbutton", { name: "Exit length (% of clip)" }), { target: { value: "20" } });
    expect(p.onMotionPreview).toHaveBeenLastCalledWith("c");
    fireEvent.click(screen.getByRole("button", { name: "Preview exit" }));
    expect(p.onMotionPreview).toHaveBeenLastCalledWith("c", expect.objectContaining({ name: "Two" }), 72);
    expect(p.onAnimations).not.toHaveBeenCalled();
    view.rerender(<ClipProperties {...p} config={config} creatorOpen />);
    load.mockResolvedValueOnce({ ok: true, data: {
      version: 1, revision: 2, lastOperationId: null, designs: [design, { ...design, id: "new", name: "New design" }],
    } });
    view.rerender(<ClipProperties {...p} config={config} />);
    await screen.findByRole("option", { name: "New design" });
    expect((screen.getByLabelText("Custom design") as HTMLSelectElement).value).toBe(design.id);
    expect((screen.getByLabelText("Entrance length (% of clip)") as HTMLInputElement).value).toBe("30");
    expect(p.onAnimations).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel animation draft" }));
    expect((screen.getByRole("combobox", { name: "Animation type" }) as HTMLSelectElement).value).toBe("regular");
    expect(p.onAnimations).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("combobox", { name: "Animation type" }), { target: { value: "custom" } });
    await screen.findByRole("button", { name: "Refresh designs" });
    fireEvent.change(screen.getByRole("combobox", { name: "Custom design" }), { target: { value: design.id } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Entrance length (% of clip)" }), { target: { value: "60" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Exit length (% of clip)" }), { target: { value: "50" } });
    fireEvent.submit(screen.getByRole("form", { name: "Clip animations" }));
    expect(screen.getByRole("alert").textContent).toContain("cannot exceed 100%");
    expect(p.onAnimations).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Entrance length (% of clip)" }), { target: { value: "30" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Exit length (% of clip)" }), { target: { value: "25" } });
    fireEvent.submit(screen.getByRole("form", { name: "Clip animations" }));
    expect(screen.getByText(/Includes Shake and Tint/)).toBeDefined();
    expect(p.onAnimations).toHaveBeenCalledWith("c", undefined, {
      version: 1, name: "Two", layout: "vertical",
      regions: [{ effects, entrance: { id: "entrance.fade", version: 1, durationPercent: 30 } },
        { exit: { id: "exit.fade", version: 1, durationPercent: 25 } }],
    });
    load.mockRestore();
  });
  it("ignores a late library response from before Motion Lab opened", async () => {
    let finish!: (value: Awaited<ReturnType<typeof api.getAnimationLibrary>>) => void;
    const load = vi.spyOn(api, "getAnimationLibrary")
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce({ ok: true, data: { version: 1, revision: 2, lastOperationId: null, designs: [] } });
    const p = { ...props(), config: { url: "http://localhost", token: "test" } };
    const view = render(<ClipProperties {...p} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    fireEvent.change(screen.getByLabelText("Animation type"), { target: { value: "custom" } });
    view.rerender(<ClipProperties {...p} creatorOpen />);
    view.rerender(<ClipProperties {...p} />);
    await screen.findByText("Save a design in Motion Lab first.");
    await act(async () => finish({ ok: false, code: "REQUEST_TIMEOUT", message: "Older request" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Refresh designs" })).toBeDefined();
    load.mockRestore();
  });
  it("retries a failed automatic load without editing the clip", async () => {
    const load = vi.spyOn(api, "getAnimationLibrary")
      .mockResolvedValueOnce({ ok: false, code: "UNREACHABLE", message: "Offline" })
      .mockResolvedValueOnce({ ok: true, data: { version: 1, revision: 0, lastOperationId: null, designs: [] } });
    const p = props();
    render(<ClipProperties {...p} config={{ url: "http://localhost", token: "test" }} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    fireEvent.change(screen.getByLabelText("Animation type"), { target: { value: "custom" } });
    expect((await screen.findByRole("alert")).textContent).toContain("Offline");
    fireEvent.click(screen.getByRole("button", { name: "Retry loading designs" }));
    await screen.findByText("Save a design in Motion Lab first.");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(p.onAnimations).not.toHaveBeenCalled();
    load.mockRestore();
  });
  it("edits an applied snapshot without its library and replaces it only on Apply", () => {
    const snapshot = { version: 1 as const, name: "Saved", layout: "whole" as const, regions: [{
      entrance: { id: "entrance.fade" as const, version: 1 as const, durationPercent: 20 },
    }] };
    const p = props(), saved = structuredClone(project);
    saved.tracks[0]!.clips[0]!.regionalAnimation = snapshot;
    render(<ClipProperties {...p} project={saved} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    expect(screen.getByRole("option", { name: "Current snapshot: Saved" })).toBeDefined();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Entrance length (% of clip)" }), { target: { value: "30" } });
    fireEvent.submit(screen.getByRole("form", { name: "Clip animations" }));
    expect(p.onAnimations).toHaveBeenLastCalledWith("c", undefined, { ...snapshot, regions: [{
      entrance: { ...snapshot.regions[0]!.entrance, durationPercent: 30 },
    }] });
    p.onAnimations.mockClear();
    fireEvent.change(screen.getByRole("combobox", { name: "Animation type" }), { target: { value: "regular" } });
    expect(screen.getByText(/Applying will replace/)).toBeDefined();
    expect(p.onAnimations).not.toHaveBeenCalled();
    fireEvent.submit(screen.getByRole("form", { name: "Clip animations" }));
    expect(p.onAnimations).toHaveBeenCalledWith("c", undefined);
  });
  it("uses one shared custom timing bar with non-crossing, reachable handles and draft-only edits", () => {
    const saved = structuredClone(project), p = props();
    saved.tracks[0]!.clips[0]!.regionalAnimation = { version: 1, name: "Both", layout: "vertical", regions: [
      { entrance: { id: "entrance.fade", version: 1, durationPercent: 40 } },
      { exit: { id: "exit.fade", version: 1, durationPercent: 60 } },
    ] };
    const view = render(<ClipProperties {...p} project={saved} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    expect(view.container.querySelectorAll(".range-bar")).toHaveLength(1);
    const bar = view.container.querySelector<HTMLElement>(".range-bar")!;
    Object.defineProperty(bar, "getBoundingClientRect", { value: () => ({ left: 0, width: 116, top: 0, height: 28, right: 116, bottom: 28 }) });
    const entrance = screen.getByRole("spinbutton", { name: "Entrance length (% of clip)" }) as HTMLInputElement;
    const exit = screen.getByRole("spinbutton", { name: "Exit length (% of clip)" }) as HTMLInputElement;
    const exitHandle = screen.getByRole("slider", { name: "Exit length (% of clip) slider" });
    fireEvent.keyDown(exitHandle, { key: "ArrowLeft" });
    expect(exit.value).toBe("60");
    fireEvent.pointerDown(bar, { button: 0, clientX: 48, pointerId: 1 });
    fireEvent.pointerMove(bar, { clientX: 28, pointerId: 1 });
    fireEvent.pointerUp(bar, { clientX: 28, pointerId: 1 });
    expect([entrance.value, exit.value]).toEqual(["20", "60"]);
    fireEvent.change(entrance, { target: { value: "40" } });
    fireEvent.pointerDown(bar, { button: 0, clientX: 48, pointerId: 2 });
    fireEvent.pointerMove(bar, { clientX: 68, pointerId: 2 });
    fireEvent.pointerUp(bar, { clientX: 68, pointerId: 2 });
    expect([entrance.value, exit.value]).toEqual(["40", "40"]);
    fireEvent.keyDown(exitHandle, { key: "ArrowLeft" });
    expect(exit.value).toBe("41");
    expect(p.onAnimations).not.toHaveBeenCalled();
    fireEvent.submit(screen.getByRole("form", { name: "Clip animations" }));
    expect(p.onAnimations).toHaveBeenCalledWith("c", undefined, {
      version: 1, name: "Both", layout: "vertical", regions: [
        { entrance: { id: "entrance.fade", version: 1, durationPercent: 40 } },
        { exit: { id: "exit.fade", version: 1, durationPercent: 41 } },
      ],
    });
  });
  it.each(["entrance", "exit", "none"] as const)("shows only applicable custom timing handles: %s", (phase) => {
    const saved = structuredClone(project), p = props();
    saved.tracks[0]!.clips[0]!.regionalAnimation = { version: 1, name: "Single", layout: "whole", regions: [{
      ...(phase === "entrance" ? { entrance: { id: "entrance.fade" as const, version: 1 as const, durationPercent: 20 } } : {}),
      ...(phase === "exit" ? { exit: { id: "exit.fade" as const, version: 1 as const, durationPercent: 20 } } : {}),
    }] };
    const view = render(<ClipProperties {...p} project={saved} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    expect(view.container.querySelectorAll(".range-bar")).toHaveLength(phase === "none" ? 0 : 1);
    expect(screen.queryByRole("slider", { name: "Entrance length (% of clip) slider" }) !== null).toBe(phase === "entrance");
    expect(screen.queryByRole("slider", { name: "Exit length (% of clip) slider" }) !== null).toBe(phase === "exit");
  });
  it("fits timing when switching from a full-length single phase to a two-phase design", async () => {
    const saved = structuredClone(project), p = props();
    saved.tracks[0]!.clips[0]!.regionalAnimation = { version: 1, name: "Entrance only", layout: "whole", regions: [{
      entrance: { id: "entrance.fade", version: 1, durationPercent: 100 },
    }] };
    const design = { id: "00000000-0000-4000-8000-000000000001", name: "Both", layout: "whole" as const, regions: [{
      entrance: { id: "entrance.fade" as const, version: 1 as const, durationFrames: 15 },
      exit: { id: "exit.fade" as const, version: 1 as const, durationFrames: 15 },
    }] };
    const load = vi.spyOn(api, "getAnimationLibrary").mockResolvedValue({ ok: true, data: {
      version: 1, revision: 1, lastOperationId: null, designs: [design],
    } });
    render(<ClipProperties {...p} project={saved} config={{ url: "http://localhost", token: "test" }} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    await screen.findByRole("option", { name: "Both" });
    fireEvent.change(screen.getByRole("combobox", { name: "Custom design" }), { target: { value: design.id } });
    expect((screen.getByRole("spinbutton", { name: "Entrance length (% of clip)" }) as HTMLInputElement).value).toBe("99");
    expect((screen.getByRole("spinbutton", { name: "Exit length (% of clip)" }) as HTMLInputElement).value).toBe("1");
    expect(p.onAnimations).not.toHaveBeenCalled();
    load.mockRestore();
  });
  it("disables appearance changes while Crop mode is active", () => {
    const p = props(), cropControls = { active: true, mode: "free" as const,
      onActive: vi.fn(), onMode: vi.fn(), onDraft: vi.fn(), onCommit: vi.fn() };
    const view = render(<ClipProperties {...p} cropControls={cropControls} />);
    expand("Appearance");
    const form = screen.getByRole("form", { name: "Clip appearance" });
    expect(form.querySelector("fieldset")).toHaveProperty("disabled", true);
    fireEvent.submit(form);
    expect(p.onTransform).not.toHaveBeenCalled();
    view.rerender(<ClipProperties {...p} cropControls={{ ...cropControls, active: false }} />);
    expect(form.querySelector("fieldset")).toHaveProperty("disabled", false);
  });
  it("defaults animation length to 0.5 seconds as a share of the clip and flags lengths too short to show", () => {
    const p = props();
    const view = render(<ClipProperties {...p} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance animation" }), { target: { value: "entrance.fade" } });
    expect((screen.getByRole("spinbutton", { name: "Entrance length (% of clip)" }) as HTMLInputElement).value).toBe("17");
    expect(screen.getByText(/0\.50 s \(15 frames\)/)).toBeDefined();
    fireEvent.submit(screen.getByRole("form", { name: "Clip animations" }));
    expect(p.onAnimations).toHaveBeenLastCalledWith("c", { entrance: { id: "entrance.fade", version: 1, durationPercent: 17 } });
    view.rerender(<ClipProperties {...p} selectedClipId="other" />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance animation" }), { target: { value: "entrance.fade" } });
    expect((screen.getByRole("spinbutton", { name: "Entrance length (% of clip)" }) as HTMLInputElement).value).toBe("50");
    const lowRate = structuredClone(project); lowRate.settings.fps = { num: 1, den: 1 };
    view.rerender(<ClipProperties {...p} project={lowRate} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance animation" }), { target: { value: "entrance.fade" } });
    expect((screen.getByRole("spinbutton", { name: "Entrance length (% of clip)" }) as HTMLInputElement).value).toBe("1");
    expect(screen.getByText(/Too short to show/)).toBeDefined();
  });
  it("edits Pop phases independently and preserves untouched fixed v1 timing", () => {
    const p = props();
    const copy = structuredClone(project);
    const entrance = { id: "entrance.pop" as const, version: 1 as const, durationFrames: 15 };
    const exit = { id: "exit.pop" as const, version: 2 as const, durationFrames: 18, overshootPercent: 14 };
    copy.tracks[0]!.clips[0]!.animations = { entrance, exit };
    render(<ClipProperties {...p} project={copy} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    const start = screen.getByLabelText("Entrance overshoot (%) slider") as HTMLInputElement;
    const end = screen.getByLabelText("Exit overshoot (%) slider") as HTMLInputElement;
    expect([start.value, end.value]).toEqual(["8", "14"]);
    fireEvent.change(start, { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel animation draft" }));
    expect(start.value).toBe("8");
    fireEvent.change(end, { target: { value: "0" } });
    expect(p.onAnimations).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Apply animations" }));
    expect(p.onAnimations).toHaveBeenCalledExactlyOnceWith("c", { entrance, exit: { ...exit, overshootPercent: 0 } });
  });
  it("defaults Pop to half a second without converting the opposite fixed phase", () => {
    const p = props();
    const copy = structuredClone(project);
    const exit = { id: "exit.fade" as const, version: 1 as const, durationFrames: 10 };
    copy.tracks[0]!.clips[0]!.animations = { exit };
    render(<ClipProperties {...p} project={copy} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance animation" }), { target: { value: "entrance.pop" } });
    fireEvent.submit(screen.getByRole("form", { name: "Clip animations" }));
    expect(p.onAnimations).toHaveBeenCalledWith("c", {
      entrance: { id: "entrance.pop", version: 2, overshootPercent: 8, durationPercent: 16.666667 }, exit,
    });
  });
  it("applies a sub-percent Pop out on long clips through the actual submit button", () => {
    const p = props();
    const copy = structuredClone(project);
    copy.tracks[0]!.clips.splice(1);
    copy.tracks[0]!.clips[0]!.sourceOut = 3000;
    copy.assets[0]!.durationFrames = 3000;
    render(<ClipProperties {...p} project={copy} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Exit animation" }), { target: { value: "exit.pop" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply animations" }));
    expect(p.onAnimations).toHaveBeenCalledWith("c", {
      exit: { id: "exit.pop", version: 2, overshootPercent: 8, durationPercent: 0.5 },
    });
  });
  it("blocks unsupported animation versions before submit and retains the draft across health updates", () => {
    const p = props();
    const renderHealth = (clipAnimations?: { id: string; version: number }[]) =>
      <ClipProperties {...p} health={{ state: "ok", health: { ok: true, version: "same-build", components: [], clipAnimations } }} />;
    const view = render(renderHealth());
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    const select = screen.getByLabelText("Entrance animation");
    fireEvent.change(select, { target: { value: "entrance.fade" } });
    expect(screen.queryByText(/cannot confirm support/)).toBeNull();
    fireEvent.change(select, { target: { value: "entrance.bounce" } });
    fireEvent.change(screen.getByLabelText("Exit animation"), { target: { value: "exit.pop" } });
    fireEvent.change(screen.getByRole("slider", { name: "Bounciness" }), { target: { value: "75" } });
    const apply = screen.getByRole("button", { name: "Apply animations" }) as HTMLButtonElement;
    expect(screen.getByText(/cannot confirm support/)).toBeDefined();
    expect(apply.disabled).toBe(false);
    const entrance = { id: "entrance.bounce", version: 1 };
    view.rerender(renderHealth([entrance, { id: "exit.pop", version: 1 }]));
    expect(screen.getByRole("alert").textContent).toContain("Pop out v2");
    expect(apply.disabled).toBe(true);
    fireEvent.submit(screen.getByRole("form", { name: "Clip animations" }));
    view.rerender(renderHealth([entrance, { id: "exit.pop", version: 2 }]));
    expect(screen.queryByText(/cannot confirm support|does not support/)).toBeNull();
    expect(p.onAnimations).not.toHaveBeenCalled();
    fireEvent.click(apply);
    expect(p.onAnimations).toHaveBeenCalledWith("c", {
      entrance: expect.objectContaining({ bounciness: 75 }), exit: expect.objectContaining({ id: "exit.pop" }),
    });
  });
  it("adjusts Bounce duration until the user sets a length and saves both controls", () => {
    const p = props();
    render(<ClipProperties {...p} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    fireEvent.change(screen.getByLabelText("Entrance animation"), { target: { value: "entrance.bounce" } });
    const length = screen.getByRole("spinbutton", { name: "Entrance length (% of clip)" }) as HTMLInputElement;
    expect(Number(length.value)).toBeCloseTo(21 / 90 * 100);
    const strength = screen.getByRole("slider", { name: "Bounciness" });
    fireEvent.change(strength, { target: { value: "100" } });
    expect(Number(length.value)).toBeCloseTo(51 / 90 * 100);
    fireEvent.change(length, { target: { value: "40" } });
    fireEvent.change(strength, { target: { value: "75" } });
    fireEvent.change(screen.getByRole("slider", { name: "Drop height" }), { target: { value: "30" } });
    expect(length.value).toBe("40");
    fireEvent.click(screen.getByRole("button", { name: "Apply animations" }));
    expect(p.onAnimations).toHaveBeenCalledWith("c", { entrance: {
      id: "entrance.bounce", version: 1, heightPercent: 30, bounciness: 75, durationPercent: 40,
    } });
  });
  it.each(["exit.zoom", "exit.shrink"] as const)("shows %s through a single Zoom out choice and preserves old timing", id => {
    const p = props();
    const copy = structuredClone(project);
    const entrance = { id: "entrance.zoom" as const, version: 1 as const, durationFrames: 12 };
    copy.tracks[0]!.clips[0]!.animations = { entrance, exit: { id, version: 1, durationFrames: 15 } };
    render(<ClipProperties {...p} project={copy} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    expect(screen.getAllByRole("option", { name: /Zoom out/ })).toHaveLength(1);
    const start = screen.getByRole("slider", { name: "Starting scale (%) slider" }) as HTMLInputElement;
    const end = screen.getByRole("slider", { name: "Ending scale (%) slider" }) as HTMLInputElement;
    expect(start.value).toBe("80");
    expect(end.value).toBe(id === "exit.zoom" ? "80" : "0");
    const apply = screen.getByRole("button", { name: "Apply animations" });
    fireEvent.click(apply);
    expect(p.onAnimations).not.toHaveBeenCalled();
    fireEvent.change(end, { target: { value: "35" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel animation draft" }));
    expect(end.value).toBe(id === "exit.zoom" ? "80" : "0");
    fireEvent.change(end, { target: { value: "50" } });
    fireEvent.click(apply);
    expect(p.onAnimations).toHaveBeenCalledExactlyOnceWith("c", {
      entrance, exit: { id: "exit.zoom", version: 2, scalePercent: 50, durationFrames: 15 },
    });
  });
  it("checks the engine version for both new Zoom controls before Apply", () => {
    const p = props();
    const view = render(<ClipProperties {...p} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    fireEvent.change(screen.getByLabelText("Entrance animation"), { target: { value: "entrance.zoom" } });
    fireEvent.change(screen.getByLabelText("Exit animation"), { target: { value: "exit.zoom" } });
    for (const label of ["Starting", "Ending"]) {
      expect((screen.getByLabelText(label + " scale (%) slider") as HTMLInputElement).value).toBe("0");
    }
    view.rerender(<ClipProperties {...p} health={{ state: "ok", health: { ok: true, version: "old", components: [],
      clipAnimations: [{ id: "entrance.zoom", version: 1 }, { id: "exit.zoom", version: 1 }] } }} />);
    expect(screen.getByRole("alert").textContent).toContain("Zoom in v2");
    fireEvent.submit(screen.getByRole("form", { name: "Clip animations" }));
    expect(p.onAnimations).not.toHaveBeenCalled();
  });
  it("unifies older direction choices without rewriting them and saves independent controls", () => {
    const p = props();
    const copy = structuredClone(project);
    copy.tracks[0]!.clips[0]!.animations = {
      entrance: { id: "entrance.rise", version: 1, durationFrames: 12 },
      exit: { id: "exit.fade", version: 1, durationPercent: 40 },
    };
    render(<ClipProperties {...p} project={copy} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    const from = screen.getByLabelText("Slide from") as HTMLSelectElement;
    expect(from.value).toBe("bottom");
    expect(from.options).toHaveLength(8);
    const apply = screen.getByRole("button", { name: "Apply animations" });
    fireEvent.click(apply);
    expect(p.onAnimations).not.toHaveBeenCalled();
    fireEvent.change(from, { target: { value: "top-right" } });
    fireEvent.change(screen.getByLabelText("Entrance distance (%) slider"), { target: { value: "55" } });
    fireEvent.change(screen.getByLabelText("Entrance easing"), { target: { value: "ease-out" } });
    fireEvent.change(screen.getByLabelText("Ending opacity (%) slider"), { target: { value: "30" } });
    fireEvent.click(apply);
    expect(p.onAnimations).toHaveBeenCalledWith("c", {
      entrance: { id: "entrance.slide", version: 2, direction: "top-right", distancePercent: 55, easing: "ease-out", durationFrames: 12 },
      exit: { id: "exit.fade", version: 2, opacityPercent: 30, durationPercent: 40 },
    });
  });
  it("offers five entrances and four exits plus None, shares at most 100% between ends and applies only on confirmation", () => {
    const p = props(); render(<ClipProperties {...p} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    const entrance = screen.getByRole("combobox", { name: "Entrance animation" });
    const exit = screen.getByRole("combobox", { name: "Exit animation" });
    expect(entrance.querySelectorAll("option")).toHaveLength(6);
    expect(exit.querySelectorAll("option")).toHaveLength(5);
    fireEvent.change(entrance, { target: { value: "entrance.zoom" } });
    fireEvent.change(exit, { target: { value: "exit.fade" } });
    fireEvent.click(screen.getByRole("button", { name: "Increase Entrance length (% of clip)" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Exit length (% of clip)" }), { target: { value: "40" } });
    expect(screen.getByRole("spinbutton", { name: "Entrance length (% of clip)" }).getAttribute("max")).toBe("60");
    expect(screen.getByRole("spinbutton", { name: "Exit length (% of clip)" }).getAttribute("max")).toBe("82");
    // One shared bar: the exit handle grows leftward from the right edge and stops at the entrance handle.
    const exitHandle = screen.getByRole("slider", { name: "Exit length (% of clip) slider" });
    fireEvent.keyDown(exitHandle, { key: "ArrowLeft" });
    expect((screen.getByRole("spinbutton", { name: "Exit length (% of clip)" }) as HTMLInputElement).value).toBe("41");
    fireEvent.keyDown(exitHandle, { key: "Home" });
    expect((screen.getByRole("spinbutton", { name: "Exit length (% of clip)" }) as HTMLInputElement).value).toBe("82");
    fireEvent.change(screen.getByRole("spinbutton", { name: "Exit length (% of clip)" }), { target: { value: "40" } });
    expect(p.onAnimations).not.toHaveBeenCalled();
    fireEvent.submit(screen.getByRole("form", { name: "Clip animations" }));
    expect(p.onAnimations).toHaveBeenCalledExactlyOnceWith("c", {
      entrance: { id: "entrance.zoom", version: 2, scalePercent: 0, durationPercent: 18 },
      exit: { id: "exit.fade", version: 1, durationPercent: 40 },
    });
    p.onAnimations.mockClear();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Exit length (% of clip)" }), { target: { value: "90" } });
    fireEvent.submit(screen.getByRole("form", { name: "Clip animations" }));
    expect(screen.getByRole("alert").textContent).toContain("cannot exceed 100%");
    expect(p.onAnimations).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Exit length (% of clip)" }), { target: { value: "" } });
    fireEvent.submit(screen.getByRole("form", { name: "Clip animations" }));
    expect(screen.getByRole("alert").textContent).toContain("1% to 100%");
  });
  it("keeps both animation handles reachable when they meet: dragging left moves entrance, right moves exit", () => {
    const p = props(); render(<ClipProperties {...p} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Entrance animation" }), { target: { value: "entrance.fade" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Exit animation" }), { target: { value: "exit.fade" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Entrance length (% of clip)" }), { target: { value: "70" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Exit length (% of clip)" }), { target: { value: "30" } });
    const bar = document.querySelector<HTMLElement>(".range-bar")!;
    // 16px thumb inset on each side: clientX 8..108 maps to 0..100%.
    Object.defineProperty(bar, "getBoundingClientRect", { value: () => ({ left: 0, width: 116, top: 0, height: 28, right: 116, bottom: 28 }) });
    const value = (name: string) => (screen.getByRole("spinbutton", { name }) as HTMLInputElement).value;
    fireEvent.pointerDown(bar, { button: 0, clientX: 78, pointerId: 1 });
    fireEvent.pointerMove(bar, { clientX: 58, pointerId: 1 });
    fireEvent.pointerUp(bar, { clientX: 58, pointerId: 1 });
    expect([value("Entrance length (% of clip)"), value("Exit length (% of clip)")]).toEqual(["50", "30"]);
    fireEvent.change(screen.getByRole("spinbutton", { name: "Entrance length (% of clip)" }), { target: { value: "70" } });
    fireEvent.pointerDown(bar, { button: 0, clientX: 78, pointerId: 2 });
    fireEvent.pointerMove(bar, { clientX: 98, pointerId: 2 });
    fireEvent.pointerUp(bar, { clientX: 98, pointerId: 2 });
    expect([value("Entrance length (% of clip)"), value("Exit length (% of clip)")]).toEqual(["70", "10"]);
    // Pressing the empty track moves the nearer handle there.
    fireEvent.pointerDown(bar, { button: 0, clientX: 18, pointerId: 3 });
    fireEvent.pointerUp(bar, { clientX: 18, pointerId: 3 });
    expect(value("Entrance length (% of clip)")).toBe("10");
    expect(pickBarHandle(99, 100, 100, 5)).toBe("undecided");
    expect(pickBarHandle(10, 30, 90, 5)).toBe("start");
    expect(pickBarHandle(80, 30, 90, 5)).toBe("end");
    expect(pickBarHandle(50, undefined, 90, 5)).toBe("end");
    expect(p.onAnimations).not.toHaveBeenCalled();
  });
  it("shows earlier fixed-length animations as a percentage, removes explicitly, blocks locked/pending changes and hides for audio", () => {
    const animated = structuredClone(project);
    animated.tracks[0]!.clips[0]!.animations = { entrance: { id: "entrance.fade", version: 1, durationFrames: 15 } };
    const p = props(), view = render(<ClipProperties {...p} project={animated} />);
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    expect((screen.getByRole("spinbutton", { name: "Entrance length (% of clip)" }) as HTMLInputElement).value).toBe("16.67");
    fireEvent.click(screen.getByRole("button", { name: "Remove animations" }));
    expect(p.onAnimations).toHaveBeenCalledExactlyOnceWith("c");
    p.onAnimations.mockClear();
    view.rerender(<ClipProperties {...p} project={animated} disabledReason="Edit pending" />);
    fireEvent.submit(screen.getByRole("form", { name: "Clip animations" }));
    expect(p.onAnimations).not.toHaveBeenCalled();
    const audio = structuredClone(project); audio.tracks[0]!.kind = "audio";
    view.rerender(<ClipProperties {...p} project={audio} />);
    expect(screen.queryByRole("form", { name: "Clip animations" })).toBeNull();
  });
  it("applies validated clip speed only on confirmation and disables speed for locked/pending edits", () => {
    const p = props(), view = render(<ClipProperties {...p} />);
    const changeSpeed = (value: string) => fireEvent.change(screen.getByRole("spinbutton", { name: "Clip speed (x)" }), { target: { value } });
    changeSpeed("2");
    expect(p.onSpeed).not.toHaveBeenCalled();
    fireEvent.submit(screen.getByRole("form", { name: "Clip speed" }));
    expect(p.onSpeed).toHaveBeenCalledExactlyOnceWith("c", 2);
    p.onSpeed.mockClear();
    for (const value of ["", "0", "0.24", "4.01"]) {
      changeSpeed(value);
      fireEvent.submit(screen.getByRole("form", { name: "Clip speed" }));
      expect(screen.getByRole("alert").textContent).toContain("0.25x to 4x");
    }
    changeSpeed("0.25");
    view.rerender(<ClipProperties {...p} disabledReason="Edit pending" />);
    fireEvent.submit(screen.getByRole("form", { name: "Clip speed" }));
    expect(p.onSpeed).not.toHaveBeenCalled();
    view.rerender(<ClipProperties {...p} project={{ ...project, tracks: project.tracks.map((track) => ({ ...track, locked: true })) }} />);
    fireEvent.submit(screen.getByRole("form", { name: "Clip speed" }));
    expect(p.onSpeed).not.toHaveBeenCalled();
    view.rerender(<ClipProperties {...p} project={{ ...project, assets: project.assets.map((asset) => ({ ...asset, kind: "image" })) }} />);
    expect(screen.queryByRole("form", { name: "Clip speed" })).toBeNull();
  });
  it("saves speed from the slider on release, and combines -/+ bursts into one edit", async () => {
    vi.useFakeTimers();
    try {
      const p = props(); render(<ClipProperties {...p} />);
      const speedSlider = screen.getByRole("slider", { name: "Clip speed (x) slider" });
      fireEvent.change(speedSlider, { target: { value: "2.5" } });
      expect(p.onSpeed).not.toHaveBeenCalled();
      fireEvent.pointerUp(speedSlider);
      fireEvent.blur(speedSlider);
      expect(p.onSpeed).toHaveBeenCalledExactlyOnceWith("c", 2.5);
      p.onSpeed.mockClear();
      fireEvent.click(screen.getByRole("button", { name: "Increase Clip speed (x)" }));
      fireEvent.click(screen.getByRole("button", { name: "Increase Clip speed (x)" }));
      expect(p.onSpeed).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(400);
      expect(p.onSpeed).toHaveBeenCalledExactlyOnceWith("c", 2.6);
    } finally { vi.useRealTimers(); }
  });
  it.each([
    [-260, -100, "Completed"], [-10, 0, "Completed"], [100, 130, "After clip"],
    [-10, 30, "Partially visible"], [70, 110, "Partially visible"], [-5, 105, "Partially visible"],
  ] as const)("explains split zoom timing %i to %i without writing edits", (startPercent, endPercent, label) => {
    const saved = structuredClone(project), onZoom = vi.fn();
    saved.tracks[0]!.clips[0]!.zoomRanges = [{ id: "z", version: 1, startPercent, endPercent,
      startScale: 1, endScale: 2, easing: "linear", focus: { x: 0.5, y: 0.5 } }];
    const view = render(<ClipProperties {...props()} project={saved} onZoom={onZoom} />);
    fireEvent.click(screen.getByText("Zoom", { selector: "summary" }));
    expect(screen.getByRole("option", { name: `Range 1 (${label})` })).toBeDefined();
    expect(view.container.querySelector(".zoom-range-summary")?.textContent).toContain(label);
    const details = screen.getByText("Show transition timing").closest("details")!;
    expect(details.open).toBe(false);
    fireEvent.click(screen.getByText("Show transition timing"));
    expect(details.open).toBe(true);
    expect(screen.getByRole("spinbutton", { name: "Transition start time (% of clip)" })).toHaveProperty("value", String(startPercent));
    expect(screen.getByRole("spinbutton", { name: "Transition end time (% of clip)" })).toHaveProperty("value", String(endPercent));
    expect(onZoom).not.toHaveBeenCalled();
  });

  it.each([45, 15, 50])("preserves adjacent zoom boundaries when editing scale after a split at %i", (frame) => {
    const saved = structuredClone(project);
    const clip = saved.tracks[0]!.clips[0]!;
    const first = { id: "first", version: 1, startPercent: 10, endPercent: 50, startScale: 1,
      endScale: 1.5, easing: "linear", focus: { x: 1 / 3, y: 0.5 } } as const;
    const side = frame === 15 ? 1 : 0;
    clip.sourceIn = side ? frame : 0;
    clip.sourceOut = side ? 60 : frame;
    clip.zoomRanges = splitZooms([first, { ...first, id: "second", startPercent: 50, endPercent: 70,
      startScale: 1.5, endScale: 2 }], 60, frame)[side];
    const onZoom = vi.fn();
    render(<ClipProperties {...props()} project={saved} selectedZoomRangeId={clip.zoomRanges[side]!.id} onZoom={onZoom} />);
    fireEvent.click(screen.getByText("Zoom", { selector: "summary" }));
    const slider = screen.getByRole("slider", { name: "End scale (%) slider" });
    fireEvent.change(slider, { target: { value: "175" } });
    fireEvent.pointerUp(slider);
    expect(onZoom).toHaveBeenCalledTimes(1);
    const expected = structuredClone(clip.zoomRanges);
    expected[side]!.endScale = 1.75;
    if (!side) expected[1]!.startScale = 1.75;
    expect(onZoom).toHaveBeenCalledWith("c", expected);
    const result = applyCommands(saved, [{ type: "SetClipZoomRanges", clipId: "c", zoomRanges: expected }]);
    if (!result.ok) throw new Error(result.error.message);
    expect(applyCommands(result.project, result.inverse)).toMatchObject({ ok: true, project: saved });
    const time = screen.getByRole("spinbutton", { name: side ? "Transition start time (% of clip)" : "Transition end time (% of clip)" });
    fireEvent.change(time, { target: { value: side ? "20" : "80" } });
    fireEvent.blur(time);
    expect(screen.getByRole("alert").textContent).toContain("non-overlapping");
    expect(onZoom).toHaveBeenCalledTimes(1);
  });

  it("adds ranges, previews edits, saves on release and adjusts points at the playhead", async () => {
    const onZoom = vi.fn(), onZoomPreview = vi.fn();
    let playhead = 80;
    const p = { ...props(), onZoom, onZoomPreview, playheadFrame: () => playhead };
    const view = render(<ClipProperties {...p} />);
    fireEvent.click(screen.getByText("Zoom", { selector: "summary" }));
    await waitFor(() => expect(screen.getByText("Zoom", { selector: "summary" }).closest("details")!.open).toBe(true));
    fireEvent.click(screen.getByRole("button", { name: "Add zoom range" }));
    const added = onZoom.mock.calls[0]![1] as NonNullable<Project["tracks"][number]["clips"][number]["zoomRanges"]>;
    expect(added).toHaveLength(1);
    expect(added[0]!.startPercent).toBeCloseTo(100 * 80 / 90);
    expect(added[0]).toMatchObject({ endPercent: 100, startScale: 1, endScale: 1.5,
      easing: "smoothstep", focus: { x: 0.5, y: 0.5 } });
    const saved = structuredClone(project);
    saved.tracks[0]!.clips[0]!.zoomRanges = added;
    view.rerender(<ClipProperties {...p} project={saved} selectedZoomRangeId={added[0]!.id} />);
    expect(screen.getByText("Zoom", { selector: "summary" }).closest("details")!.open).toBe(true);
    const endScale = screen.getByRole("slider", { name: "End scale (%) slider" });
    fireEvent.change(endScale, { target: { value: "200" } });
    const edited = [{ ...added[0]!, endScale: 2 }];
    expect(onZoomPreview).toHaveBeenLastCalledWith("c", edited);
    expect(onZoom).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(endScale);
    expect(onZoom).toHaveBeenLastCalledWith("c", edited);
    playhead = 90;
    fireEvent.click(screen.getByRole("button", { name: "Set transition start at playhead" }));
    expect(screen.getByRole("alert").textContent).toMatch(/before transition end/);
    playhead = 9;
    fireEvent.click(screen.getByRole("button", { name: "Set transition start at playhead" }));
    const moved = [{ ...added[0]!, startPercent: 10, endScale: 2 }];
    expect(onZoom).toHaveBeenLastCalledWith("c", moved);
    playhead = 200;
    fireEvent.click(screen.getByRole("button", { name: "Set transition end at playhead" }));
    expect(screen.getByRole("alert").textContent).toMatch(/inside this clip/);
    const endHandle = screen.getByRole("slider", { name: "Transition end time (% of clip) slider" });
    fireEvent.keyDown(endHandle, { key: "Home" });
    expect(onZoomPreview).toHaveBeenLastCalledWith("c", [expect.objectContaining({ startPercent: 10, endPercent: 11 })]);
    fireEvent.click(screen.getByRole("button", { name: "Remove zoom range" }));
    expect(onZoomPreview).toHaveBeenLastCalledWith("c", null);
    expect(onZoom).toHaveBeenLastCalledWith("c", undefined);
    view.rerender(<ClipProperties {...p} project={saved} selectedClipId="other" selectedZoomRangeId={null} />);
    expect(screen.getByText("Zoom", { selector: "summary" }).closest("details")!.open).toBe(false);
  });
  it("keeps basic range controls visible and advanced easing/focus options collapsed", () => {
    const range = { id: "zoom-1", version: 1 as const, startPercent: 10, endPercent: 60, startScale: 1, endScale: 1.5,
      easing: "smoothstep" as const, focus: { x: 0.5, y: 0.5 } };
    const saved = structuredClone(project);
    saved.tracks[0]!.clips[0]!.zoomRanges = [range];
    render(<ClipProperties {...props()} project={saved} selectedZoomRangeId={range.id} onZoom={vi.fn()} />);
    fireEvent.click(screen.getByText("Zoom", { selector: "summary" }));
    expect(screen.getByText("Range 1 · 10%–60% · 100% → 150%")).toBeTruthy();
    expect(screen.getByRole("slider", { name: "End scale (%) slider" })).toBeTruthy();
    const advanced = screen.getByText("Advanced options", { selector: "summary" }).closest("details")!;
    expect(advanced.open).toBe(false);
    expect(advanced.querySelector('[aria-label="Zoom easing"]')).not.toBeNull();
    fireEvent.click(screen.getByText("Advanced options", { selector: "summary" }));
    expect(advanced.open).toBe(true);
    expect(screen.getByRole("combobox", { name: "Zoom easing" })).toBeTruthy();
    expect(screen.getByRole("spinbutton", { name: "Focus X (%)" })).toBeTruthy();
  });
  it("edits easing and source focus, and enables Preview focus picking for the selected range", () => {
    const range = { id: "zoom-1", version: 1 as const, startPercent: 10, endPercent: 60, startScale: 1, endScale: 1.5,
      easing: "smoothstep" as const, focus: { x: 0.5, y: 0.5 } };
    const saved = structuredClone(project);
    saved.tracks[0]!.clips[0]!.zoomRanges = [range];
    const onZoom = vi.fn(), onZoomPreview = vi.fn(), onFocusEdit = vi.fn();
    render(<ClipProperties {...props()} project={saved} onZoom={onZoom} onZoomPreview={onZoomPreview}
      selectedZoomRangeId={range.id} onFocusEdit={onFocusEdit} />);
    fireEvent.click(screen.getByText("Zoom", { selector: "summary" }));
    fireEvent.click(screen.getByText("Advanced options", { selector: "summary" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Zoom easing" }), { target: { value: "linear" } });
    expect(onZoom).toHaveBeenLastCalledWith("c", [{ ...range, easing: "linear" }]);
    const focusX = screen.getByRole("spinbutton", { name: "Focus X (%)" });
    fireEvent.change(focusX, { target: { value: "30" } });
    expect(onZoomPreview).toHaveBeenLastCalledWith("c", [{ ...range, easing: "linear", focus: { x: 0.3, y: 0.5 } }]);
    fireEvent.blur(focusX);
    expect(onZoom).toHaveBeenLastCalledWith("c", [{ ...range, easing: "linear", focus: { x: 0.3, y: 0.5 } }]);
    fireEvent.click(screen.getByRole("button", { name: "Pick focus in Preview" }));
    expect(onFocusEdit).toHaveBeenLastCalledWith("c", range.id);
  });
  it("starts compact and independently expands or collapses sections without editing or losing drafts", () => {
    const p = props(), view = render(<ClipProperties {...p} />);
    const sections = view.container.querySelectorAll("details");
    expect(Array.from(sections).every((section) => !section.open)).toBe(true);
    expand("Appearance");
    change("Zoom (%)", "175");
    expect(sections[1]!.open).toBe(false);
    fireEvent.click(screen.getByText("Appearance", { selector: "summary" }));
    expect(sections[0]!.open).toBe(false);
    expand("Appearance");
    expect((screen.getByRole("spinbutton", { name: "Zoom (%)" }) as HTMLInputElement).value).toBe("175");
    fireEvent.click(screen.getByText("Animations", { selector: "summary" }));
    expect(Array.from(sections).every((section) => section.open)).toBe(true);
    expect(p.onTransform).not.toHaveBeenCalled();
  });
  it("explains selection, missing clips and planned features without sending edits", () => {
    const p = props(), view = render(<ClipProperties {...p} selectedClipId={null} />);
    expect(screen.getByText(/Select a timeline clip/)).toBeDefined();
    view.rerender(<ClipProperties {...p} selectedClipId="gone" />);
    expect(screen.queryByRole("form")).toBeNull();
    view.rerender(<ClipProperties {...p} />);
    expect(screen.getByText(/1x/)).toBeDefined();
    expect(p.onTransform).not.toHaveBeenCalled();
  });

  it("previews slider drags live and saves once on release; rapid -/+ clicks combine into one saved edit", () => {
    vi.useFakeTimers();
    try {
      const onAppearancePreview = vi.fn();
      const p = { ...props(), onAppearancePreview }, view = render(<ClipProperties {...p} />);
      expand("Appearance");
      const slider = screen.getByRole("slider", { name: "Zoom (%) slider" });
      expect(slider.getAttribute("min")).toBe("10");
      expect(slider.getAttribute("max")).toBe("400");
      fireEvent.change(slider, { target: { value: "140" } });
      fireEvent.change(slider, { target: { value: "150" } });
      expect(onAppearancePreview).toHaveBeenLastCalledWith("c", { x: 0.5, y: 0.5, scale: 1.5, opacity: 1 });
      expect(p.onTransform).not.toHaveBeenCalled();
      fireEvent.pointerUp(slider);
      expect(p.onTransform).toHaveBeenCalledExactlyOnceWith("c", { x: 0.5, y: 0.5, scale: 1.5, opacity: 1 });
      p.onTransform.mockClear();
      view.rerender(<ClipProperties {...p} selectedClipId="other" />);
      expand("Appearance");
      for (let i = 0; i < 3; i += 1) fireEvent.click(screen.getByRole("button", { name: "Decrease Opacity (%)" }));
      expect(onAppearancePreview).toHaveBeenLastCalledWith("other", { x: 0.5, y: 0.5, scale: 1, opacity: 0.97 });
      expect(p.onTransform).not.toHaveBeenCalled();
      vi.advanceTimersByTime(400);
      expect(p.onTransform).toHaveBeenCalledExactlyOnceWith("other", { x: 0.5, y: 0.5, scale: 1, opacity: 0.97 });
      p.onTransform.mockClear();
      fireEvent.click(screen.getByRole("button", { name: "Increase Center X (%)" }));
      view.rerender(<ClipProperties {...p} selectedClipId={null} />);
      expect(p.onTransform).toHaveBeenCalledExactlyOnceWith("other", { x: 0.51, y: 0.5, scale: 1, opacity: 0.97 });
    } finally { vi.useRealTimers(); }
  });

  it("drops an unreleased preview when the selection changes without saving", () => {
    const onAppearancePreview = vi.fn();
    const p = { ...props(), onAppearancePreview }, view = render(<ClipProperties {...p} />);
    expand("Appearance");
    fireEvent.change(screen.getByRole("slider", { name: "Opacity (%) slider" }), { target: { value: "30" } });
    view.rerender(<ClipProperties {...p} selectedClipId="other" />);
    expect(onAppearancePreview).toHaveBeenLastCalledWith("c", null);
    expect(p.onTransform).not.toHaveBeenCalled();
  });

  it("applies appearance only on confirmation, normalizes percentages and resets explicitly", () => {
    const p = props(), view = render(<ClipProperties {...p} />);
    change("Zoom (%)", "150"); change("Center X (%)", "75"); change("Opacity (%)", "25");
    expect(p.onTransform).not.toHaveBeenCalled();
    fireEvent.submit(screen.getByRole("form", { name: "Clip appearance" }));
    expect(p.onTransform).toHaveBeenCalledExactlyOnceWith("c", { x: 0.75, y: 0.5, scale: 1.5, opacity: 0.25 });
    const updated = structuredClone(project);
    updated.tracks[0]!.clips[0]!.transform = { x: 0.75, y: 0.5, scale: 1.5, opacity: 0.25 };
    view.rerender(<ClipProperties {...p} project={updated} />);
    expand("Appearance");
    fireEvent.click(screen.getByRole("button", { name: "Reset appearance" }));
    expect(p.onTransform).toHaveBeenLastCalledWith("c");
    expect((screen.getByRole("spinbutton", { name: "Zoom (%)" }) as HTMLInputElement).value).toBe("100");
  });

  it("validates appearance bounds and does not autosave each keystroke", () => {
    const p = props(); render(<ClipProperties {...p} />);
    change("Zoom (%)", "0");
    fireEvent.submit(screen.getByRole("form", { name: "Clip appearance" }));
    expect(screen.getByRole("alert").textContent).toContain("zoom 1 to 1000%");
    expect(p.onTransform).not.toHaveBeenCalled();
  });

  it("resets drafts when selection or confirmed clip values change, and blocks locked/pending edits", () => {
    const p = props(), view = render(<ClipProperties {...p} />);
    change("Zoom (%)", "170");
    view.rerender(<ClipProperties {...p} selectedClipId="other" />);
    expand("Appearance");
    expect((screen.getByRole("spinbutton", { name: "Zoom (%)" }) as HTMLInputElement).value).toBe("100");
    const locked = structuredClone(project);
    locked.tracks[0]!.locked = true;
    view.rerender(<ClipProperties {...p} project={locked} />);
    expand("Appearance");
    fireEvent.submit(screen.getByRole("form", { name: "Clip appearance" }));
    expect(screen.getByText(/Unlock this track/)).toBeDefined();
    expect((screen.getByRole("spinbutton", { name: "Zoom (%)" }) as HTMLInputElement).disabled ||
      screen.getByRole("spinbutton", { name: "Zoom (%)" }).closest("fieldset")?.disabled).toBe(true);
    view.rerender(<ClipProperties {...p} disabledReason="Edit pending" />);
    fireEvent.submit(screen.getByRole("form", { name: "Clip appearance" }));
    expect(p.onTransform).not.toHaveBeenCalled();
  });

  it("leaves trimming to the timeline and offers no visual appearance controls for audio-row clips", () => {
    const audio = structuredClone(project); audio.tracks[0]!.kind = "audio";
    render(<ClipProperties {...props()} project={audio} />);
    expect(screen.queryByRole("form", { name: "Clip trim" })).toBeNull();
    expect(screen.getByRole("form", { name: "Clip speed" })).toBeDefined();
    expect(screen.queryByRole("form", { name: "Clip appearance" })).toBeNull();
  });
});
