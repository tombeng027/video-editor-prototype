// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toStoredProject } from "@ve/schema";
import { createEmptyProject } from "@ve/timeline-core";
import { PlayheadClock } from "../clock.js";
import { timelineDuration } from "../playback.js";
import { PreviewCaptions } from "./PreviewCaptions.js";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
describe("Preview captions", () => {
  it("stacks measured native rows, seeks backwards and clears overflow without measuring on ticks", () => {
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(564);
    const reads = vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(150);
    const project = toStoredProject(createEmptyProject({ id: "p", name: "Test", fps: { num: 30, den: 1 }, width: 640, height: 360 }));
    project.dialogueTracks = ["First", "<b>Reply</b>", "Too many"].map((text, order) => ({
      id: String(order), order, name: text, locked: true, burn: false, srt: true,
      cues: [{ id: String(order), start: order, end: 5 + order, text }],
    }));
    project.dialogueTracks[1]!.style = { color: "#00ff00" };
    project.dialogueTracks[1]!.cues[0]!.style = { color: "#ff8000" };
    const clock = new PlayheadClock();
    clock.configure(project.settings.fps, timelineDuration(project));
    const view = render(<PreviewCaptions project={project} clock={clock} />);
    const reply = () => screen.getByText("<b>Reply</b>");
    act(() => clock.seek(2));
    expect(screen.getByRole("status").textContent).toContain("1 hidden");
    expect(view.container.querySelector("b")).toBeNull();
    expect(reply().style.color).toBe("rgb(255, 128, 0)");
    expect(screen.getByText("First").style.color).toBe("rgb(255, 255, 255)");
    const top = reply().style.top;
    expect(parseInt(top)).toBeLessThan(parseInt(screen.getByText("First").style.top));
    act(() => clock.seek(5));
    expect(screen.queryByText("First")).toBeNull();
    expect(reply().style.top).toBe(top);
    act(() => clock.seek(1));
    expect(screen.getByRole("status").textContent).toBe("");
    expect(reply().style.top).toBe(top);
    expect(reads).toHaveBeenCalledTimes(3);
    view.rerender(<PreviewCaptions project={{ ...project, dialogueTracks: [] }} clock={clock} />);
    expect(screen.getByLabelText("Preview captions").textContent).toBe("");
    clock.dispose();
  });
  it("uses exclusive cue boundaries, gaps and plain multiline text without interpreting markup", () => {
    const project = { ...createEmptyProject({ id: "p", name: "Test", fps: { num: 30000, den: 1001 }, width: 1080, height: 1920 }),
      captionCues: [{ id: "one", start: 5, end: 10, text: "<b>Hello</b>\n世界" },
        { id: "two", start: 10, end: 12, text: "Adjacent" }, { id: "three", start: 15, end: 20, text: "Last" }] };
    const clock = new PlayheadClock();
    clock.configure(project.settings.fps, timelineDuration(project));
    const view = render(<PreviewCaptions project={project} clock={clock} />);
    const text = view.container.querySelector(".preview-caption-text")!;
    expect(text.textContent).toBe("");
    act(() => clock.seek(5));
    expect(text.textContent).toBe("<b>Hello</b>\n世界");
    expect(text.querySelector("b")).toBeNull();
    act(() => clock.seek(10));
    expect(text.textContent).toBe("Adjacent");
    act(() => clock.seek(12));
    expect(text.textContent).toBe("");
    act(() => clock.seek(19));
    expect(text.textContent).toBe("Last");
    act(() => clock.seek(20));
    expect(text.textContent).toBe("");
    expect(screen.getByLabelText("Preview captions").getAttribute("viewBox")).toBe("0 0 1080 1920");
    clock.dispose();
  });

  it("updates immediately when saved text/timing changes and includes caption-only duration", () => {
    const project = { ...createEmptyProject({ id: "p", name: "Test", fps: { num: 30, den: 1 }, width: 640, height: 360 }),
      captionCues: [{ id: "one", start: 0, end: 60, text: "Original" }] };
    expect(timelineDuration(project)).toBe(60);
    const clock = new PlayheadClock();
    clock.configure(project.settings.fps, 60);
    const view = render(<PreviewCaptions project={project} clock={clock} />);
    expect(view.container.textContent).toBe("Original");
    view.rerender(<PreviewCaptions project={{ ...project, captionCues: [{ ...project.captionCues[0]!, text: "Updated" }] }} clock={clock} />);
    expect(view.container.textContent).toBe("Updated");
    view.rerender(<PreviewCaptions project={{ ...project, captionCues: [] }} clock={clock} />);
    expect(view.container.textContent).toBe("");
    clock.dispose();
  });
});
