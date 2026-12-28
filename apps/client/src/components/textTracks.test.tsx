// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createEmptyProject } from "@ve/timeline-core";
import { PlayheadClock } from "../clock.js";
import { newTextClip, newTextTrack } from "../textOps.js";
import { DEFAULT_ZOOM, framesToPx } from "../timelineMath.js";
import { PreviewText } from "./PreviewText.js";
import { TextTimelineRows } from "./TextTimelineRows.js";
import { TextProperties } from "./TextProperties.js";
import { replaceRichText, selectRichText } from "./richTextTestUtils.js";

afterEach(cleanup);
function fixture() {
  const project = createEmptyProject({ id: "p", name: "Text", fps: { num: 30, den: 1 }, width: 640, height: 360 });
  const clip = { ...newTextClip(project, 10), durationFrames: 20, text: "Literal <b>text</b>" };
  const track = { ...newTextTrack(project), clips: [clip] };
  project.textTracks = [track];
  const clock = new PlayheadClock();
  clock.configure(project.settings.fps, 60);
  return { project, clip, track, clock };
}
function pointer(element: Element, type: string, x: number) {
  const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: 0 });
  Object.defineProperty(event, "pointerId", { value: 1 });
  fireEvent(element, event);
}
describe("text editing gestures", () => {
  it("saves text effects directly, preserves invalid values and respects locks", async () => {
    const { project, track, clip } = fixture(), onDraft = vi.fn(), onApply = vi.fn().mockResolvedValue(true);
    const view = render(<TextProperties project={project} track={track} clip={clip} onDraft={onDraft} onApply={onApply} />);
    fireEvent.click(view.getByLabelText("Enable text outline"));
    fireEvent.change(view.getByLabelText("Outline width (px)"), { target: { value: "4.5" } });
    fireEvent.change(view.getByLabelText("Outline color"), { target: { value: "#123456" } });
    fireEvent.click(view.getByLabelText("Enable text shadow"));
    fireEvent.change(view.getByLabelText("Shadow color"), { target: { value: "#654321" } });
    for (const [label, value] of [["Shadow opacity", "0.4"], ["Shadow blur (px)", "12"],
      ["Shadow horizontal offset (px)", "-12.25"], ["Shadow vertical offset (px)", "8.5"]] as const) {
      fireEvent.change(view.getByLabelText(label), { target: { value } });
    }
    fireEvent.click(view.getByLabelText("Enable text background"));
    fireEvent.change(view.getByLabelText("Background color"), { target: { value: "#102030" } });
    fireEvent.change(view.getByLabelText("Background opacity"), { target: { value: "0.35" } });
    fireEvent.change(view.getByLabelText("Background padding (px)"), { target: { value: "14.5" } });
    const expected = { ...clip, style: { ...clip.style, outline: { color: "#123456", width: 4.5 },
      shadow: { color: "#654321", opacity: 0.4, blur: 12, offsetX: -12.25, offsetY: 8.5 },
      background: { color: "#102030", opacity: 0.35, padding: 14.5 } } };
    expect(onDraft).toHaveBeenLastCalledWith(expected);
    expect(clip.style).not.toHaveProperty("outline");
    const form = view.container.querySelector("form")!;
    expect(form.checkValidity()).toBe(true);
    await act(async () => { fireEvent.submit(form); });
    expect(onApply).toHaveBeenLastCalledWith(track.id, expected);
    const count = onApply.mock.calls.length;
    fireEvent.change(view.getByLabelText("Outline width (px)"), { target: { value: "41" } });
    expect(onDraft).toHaveBeenLastCalledWith(null);
    fireEvent.submit(form);
    expect(onApply).toHaveBeenCalledTimes(count);
    expect(view.getByRole("alert").textContent).toContain("effect values");
    fireEvent.click(view.getByRole("button", { name: "Discard unsaved text changes" }));
    expect(view.getByLabelText("Enable text outline")).toHaveProperty("checked", true);
    expect(view.getByLabelText("Enable text shadow")).toHaveProperty("checked", true);
    expect(view.getByLabelText("Enable text background")).toHaveProperty("checked", true);
    view.rerender(<TextProperties project={project} track={{ ...track, locked: true }} clip={clip} onDraft={onDraft} onApply={onApply} />);
    expect(view.getByLabelText("Enable text outline").matches(":disabled")).toBe(true);
    expect(view.getByLabelText("Enable text shadow").matches(":disabled")).toBe(true);
    expect(view.getByLabelText("Enable text background").matches(":disabled")).toBe(true);
  });
  it("renders content-fit background padding in Preview and inline canvas editing", () => {
    const { project, clip, track, clock } = fixture();
    clip.timelineStart = 0;
    clip.style.background = { color: "#102030", opacity: 0.4, padding: 14.5 };
    const view = render(<PreviewText project={project} clock={clock} controls={{
      selectedClipId: clip.id, onSelect: vi.fn(), onCommit: vi.fn(),
    }} />);
    const box = view.container.querySelector(".preview-text-box")!;
    const fill = view.container.querySelector<HTMLElement>(".preview-text-content")!;
    expect(fill.style.backgroundColor).toBe("rgba(16, 32, 48, 0.4)");
    expect(fill.style.padding).toBe("14.5px");
    expect(fill.style.boxDecorationBreak).toBe("clone");
    fireEvent.doubleClick(box);
    expect(view.getByRole("textbox", { name: "Edit text on canvas" }).getAttribute("contenteditable")).toBe("true");
    const inlineBackground = view.container.querySelector<HTMLElement>(".text-canvas-background-preview > span")!;
    expect(inlineBackground.style.backgroundColor).toBe("rgba(16, 32, 48, 0.4)");
    expect(inlineBackground.style.padding).toBe("14.5px");
    expect(track.clips[0]!.style.background).toEqual({ color: "#102030", opacity: 0.4, padding: 14.5 });
  });
  it("does not create a Properties draft merely by opening formatted multiline content", async () => {
    const { project, track, clip } = fixture(), onDraft = vi.fn();
    const formatted = { ...clip, text: "Hello\nworld", runs: [
      { text: "Hello", bold: true, italic: false }, { text: "\nworld", bold: false, italic: false },
    ] };
    render(<TextProperties project={project} track={track} clip={formatted} onDraft={onDraft} onApply={vi.fn()} />);
    await act(async () => {});
    expect(onDraft).not.toHaveBeenCalled();
  });
  it("formats only selected words and preserves the rest through an inline save", async () => {
    const { project, clip, clock } = fixture(), onCommit = vi.fn();
    clock.seek(10);
    const view = render(<PreviewText project={project} clock={clock}
      controls={{ selectedClipId: clip.id, onSelect: vi.fn(), onCommit }} />);
    fireEvent.doubleClick(view.container.querySelector(".preview-text-box")!);
    const input = view.getByRole("textbox", { name: "Edit text on canvas" });
    selectRichText(input, 0, 7);
    await act(async () => { fireEvent.click(view.getByRole("button", { name: "Bold" })); });
    expect(input.querySelector(".rich-text-bold")?.textContent).toBe("Literal");
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
    expect(onCommit).toHaveBeenCalledExactlyOnceWith({ ...clip, runs: [
      { text: "Literal", bold: true, italic: false },
      { text: " <b>text</b>", bold: false, italic: false },
    ] });
    clock.dispose();
  });
  it("edits literal multiline text on double click, keeps typing separate from movement, and saves once on Ctrl+Enter or blur", async () => {
    const { project, clip, clock } = fixture(), onCommit = vi.fn(), onEditingChange = vi.fn();
    clock.seek(10);
    const view = render(<PreviewText project={project} clock={clock}
      controls={{ selectedClipId: clip.id, onSelect: vi.fn(), onCommit, onEditingChange }} />);
    const box = view.container.querySelector(".preview-text-box")!;
    fireEvent.doubleClick(box);
    const input = view.getByRole("textbox", { name: "Edit text on canvas" });
    await waitFor(() => expect(document.activeElement).toBe(input));
    expect(onEditingChange).toHaveBeenLastCalledWith(true);
    expect(box.querySelector("[data-text-resize]")).toBeNull();
    pointer(input, "pointerdown", 10);
    pointer(view.container.querySelector("svg")!, "pointermove", 100);
    pointer(view.container.querySelector("svg")!, "pointerup", 100);
    replaceRichText(input, "Hello\n<b>literal</b>");
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true, isComposing: true });
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledExactlyOnceWith({ ...clip, text: "Hello\n<b>literal</b>\n\n" });
    expect(onEditingChange).toHaveBeenLastCalledWith(false);
    expect(view.queryByRole("textbox")).toBeNull();
    fireEvent.doubleClick(box);
    replaceRichText(view.getByRole("textbox"), "Saved on outside click");
    fireEvent.blur(view.getByRole("textbox"));
    expect(onCommit).toHaveBeenCalledTimes(2);
    expect(onCommit).toHaveBeenLastCalledWith({ ...clip, text: "Saved on outside click" });
    fireEvent.doubleClick(box);
    replaceRichText(view.getByRole("textbox"), "Outside without a focus change");
    fireEvent.pointerDown(document.body);
    expect(onCommit).toHaveBeenCalledTimes(3);
    expect(onCommit).toHaveBeenLastCalledWith({ ...clip, text: "Outside without a focus change" });
    fireEvent.doubleClick(box);
    fireEvent.keyDown(view.getByRole("textbox"), { key: "Enter", ctrlKey: true });
    expect(onCommit).toHaveBeenCalledTimes(3);
    clock.dispose();
  });
  it("keeps an inline text draft when a preview view control receives focus", async () => {
    const { project, clip, clock } = fixture(), onCommit = vi.fn();
    clock.seek(10);
    const view = render(<>
      <PreviewText project={project} clock={clock} controls={{ selectedClipId: clip.id, onSelect: vi.fn(), onCommit }} />
      <div data-preview-view-control><button>Zoom view</button></div>
    </>);
    fireEvent.doubleClick(view.container.querySelector(".preview-text-box")!);
    const input = view.getByRole("textbox", { name: "Edit text on canvas" });
    await waitFor(() => expect(document.activeElement).toBe(input));
    replaceRichText(input, "Unsaved draft");
    const zoom = view.getByRole("button", { name: "Zoom view" });
    fireEvent.pointerDown(zoom);
    fireEvent.blur(input, { relatedTarget: zoom });
    fireEvent.click(zoom);
    expect(onCommit).not.toHaveBeenCalled();
    expect(view.getByRole("textbox", { name: "Edit text on canvas" }).textContent).toContain("Unsaved draft");
    fireEvent.pointerDown(document.body);
    expect(onCommit).toHaveBeenCalledExactlyOnceWith({ ...clip, text: "Unsaved draft" });
    clock.dispose();
  });
  it("rejects invalid text, supports Escape cancellation, and prevents editing when locked or disabled", () => {
    const { project, track, clip, clock } = fixture(), onCommit = vi.fn();
    clock.seek(10);
    const controls = { selectedClipId: clip.id, onSelect: vi.fn(), onCommit };
    const view = render(<PreviewText project={project} clock={clock} controls={controls} />);
    const box = view.container.querySelector(".preview-text-box")!;
    fireEvent.doubleClick(box);
    replaceRichText(view.getByRole("textbox"), " \n ");
    fireEvent.blur(view.getByRole("textbox"));
    expect(view.getByRole("alert").textContent).toContain("nonblank text");
    expect(view.getByRole("textbox").getAttribute("aria-invalid")).toBe("true");
    replaceRichText(view.getByRole("textbox"), "bad\u0001control");
    fireEvent.keyDown(view.getByRole("textbox"), { key: "Enter", ctrlKey: true });
    expect(view.getByRole("alert")).toBeTruthy();
    fireEvent.keyDown(view.getByRole("textbox"), { key: "Escape" });
    expect(view.queryByRole("textbox")).toBeNull();
    expect(box.textContent).toBe(clip.text);
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.doubleClick(box);
    replaceRichText(view.getByRole("textbox"), "Uncommitted");
    view.rerender(<PreviewText project={project} clock={clock} controls={{ ...controls, disabled: true }} />);
    expect(view.queryByRole("textbox")).toBeNull();
    fireEvent.doubleClick(box);
    expect(view.queryByRole("textbox")).toBeNull();
    const locked = { ...project, textTracks: [{ ...track, locked: true }] };
    view.rerender(<PreviewText project={locked} clock={clock} controls={controls} />);
    fireEvent.doubleClick(box);
    expect(view.queryByRole("textbox")).toBeNull();
    expect(onCommit).not.toHaveBeenCalled();
    clock.dispose();
  });
  it("serializes rapid controls without saving new typing until the editor settles", async () => {
    const { project, track, clip } = fixture();
    let confirm!: (ok: boolean) => void;
    const first = new Promise<boolean>(resolve => { confirm = resolve; });
    const onApply = vi.fn().mockReturnValueOnce(first).mockResolvedValue(true);
    const view = render(<TextProperties project={project} track={track} clip={clip} onDraft={vi.fn()} onApply={onApply} />);
    fireEvent.click(view.getByLabelText("Enable text outline"));
    fireEvent.click(view.getByLabelText("Enable text background"));
    expect(onApply).toHaveBeenCalledOnce();
    await act(async () => { confirm(true); await first; });
    expect(onApply).toHaveBeenCalledTimes(2);
    expect(onApply.mock.calls[1]![1].style).toMatchObject({ outline: expect.anything(), background: expect.anything() });
    const text = view.getByLabelText("Text content");
    replaceRichText(text, "First");
    replaceRichText(text, "Final");
    expect(onApply).toHaveBeenCalledTimes(2);
    await act(async () => { fireEvent.blur(text); });
    expect(onApply).toHaveBeenCalledTimes(3);
    expect(onApply.mock.calls[2]![1].text).toBe("Final");
  });

  it("groups timing edits and commits a destination-only change without a text change", async () => {
    const { project, track, clip } = fixture();
    const destination = newTextTrack(project);
    project.textTracks.push(destination);
    const onApply = vi.fn().mockResolvedValue(true);
    const view = render(<TextProperties project={project} track={track} clip={clip} onDraft={vi.fn()} onApply={onApply} />);
    const start = view.getByLabelText("Start frame"), duration = view.getByLabelText("Duration frames");
    fireEvent.change(start, { target: { value: "40" } });
    fireEvent.blur(start, { relatedTarget: duration });
    expect(onApply).not.toHaveBeenCalled();
    fireEvent.change(duration, { target: { value: "15" } });
    await act(async () => { fireEvent.blur(duration); });
    const changed = { ...clip, timelineStart: 40, durationFrames: 15 };
    expect(onApply).toHaveBeenCalledExactlyOnceWith(track.id, changed);
    await act(async () => { fireEvent.change(view.getByLabelText("Text track"), { target: { value: destination.id } }); });
    expect(onApply).toHaveBeenLastCalledWith(destination.id, changed);
  });

  it("keeps failed number edits for explicit retry and ignores unchanged values", async () => {
    const { project, track, clip } = fixture();
    const onApply = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    const view = render(<TextProperties project={project} track={track} clip={clip} onDraft={vi.fn()} onApply={onApply} />);
    const size = view.getByLabelText("Font size");
    fireEvent.blur(size);
    expect(onApply).not.toHaveBeenCalled();
    fireEvent.change(size, { target: { value: "77" } });
    expect(onApply).not.toHaveBeenCalled();
    await act(async () => { fireEvent.keyDown(size, { key: "Enter" }); });
    fireEvent.blur(size);
    expect(onApply).toHaveBeenCalledOnce();
    expect(size).toHaveProperty("value", "77");
    await act(async () => { fireEvent.click(view.getByRole("button", { name: "Retry text change" })); });
    expect(onApply).toHaveBeenCalledTimes(2);
    expect(view.queryByRole("alert")).toBeNull();
    fireEvent.blur(size);
    expect(onApply).toHaveBeenCalledTimes(2);
  });

  it("keeps Properties submittable after the canvas saves fractional position and scale", () => {
    const { project, track, clip } = fixture();
    const moved = { ...clip, transform: { ...clip.transform, x: 0.5497791052205837, y: 0.5495588926684919, scale: 1.0995582104411672 } };
    const onApply = vi.fn().mockResolvedValue(true);
    const view = render(<TextProperties project={project} track={track} clip={moved} onDraft={vi.fn()} onApply={onApply} />);
    const form = view.container.querySelector("form")!;
    expect(form.checkValidity()).toBe(true);
    replaceRichText(view.getByLabelText("Text content"), "Edited after dragging");
    fireEvent.submit(form);
    expect(onApply).toHaveBeenCalledWith(track.id, { ...moved, text: "Edited after dragging" });
  });
  it("draws literal text at exclusive frame bounds and commits or cancels normalized canvas movement and resize", () => {
    const { project, clip, clock } = fixture(), onCommit = vi.fn(), onSelect = vi.fn();
    const view = render(<PreviewText project={project} clock={clock} controls={{ selectedClipId: clip.id, onSelect, onCommit }} />);
    const root = view.container.querySelector("svg")!, group = root.querySelector("g")!;
    Object.defineProperty(root.querySelector(".preview-text-box"), "setPointerCapture", { value: vi.fn() });
    vi.spyOn(root, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 640, bottom: 360, width: 640, height: 360, toJSON: () => ({}) });
    expect(group.style.display).toBe("none");
    act(() => clock.seek(10));
    expect(group.style.display).toBe("");
    const box = view.container.querySelector(".preview-text-box")!;
    expect(box.textContent).toBe("Literal <b>text</b>");
    expect(box.querySelector("b")).toBeNull();
    pointer(box, "pointerdown", 0); pointer(root, "pointermove", 64); pointer(root, "pointerup", 64);
    expect(onSelect).toHaveBeenCalledWith(clip.id);
    expect(onCommit).toHaveBeenLastCalledWith({ ...clip, transform: { ...clip.transform, x: 0.6 } });
    pointer(root.querySelector("[data-text-resize]")!, "pointerdown", 0); pointer(root, "pointermove", 128); pointer(root, "pointerup", 128);
    expect(onCommit).toHaveBeenLastCalledWith({ ...clip, transform: { ...clip.transform, scale: 1.5 } });
    pointer(box, "pointerdown", 0); pointer(root, "pointermove", 64);
    fireEvent.keyDown(window, { key: "Escape" }); pointer(root, "pointerup", 64);
    expect(onCommit).toHaveBeenCalledTimes(2);
    pointer(box, "pointerdown", 0); pointer(root, "pointermove", 64); fireEvent.pointerCancel(root);
    expect(onCommit).toHaveBeenCalledTimes(2);
    act(() => clock.seek(30));
    expect(group.style.display).toBe("none");
    clock.dispose();
  });
  it("separates overlapping clips on one row while Preview keeps authored order and exclusive ends", () => {
    const { project, clip, track, clock } = fixture();
    track.clips.push({ ...clip, id: "next", text: "Second", timelineStart: 15 },
      { ...clip, id: "third", text: "Third", timelineStart: 30 });
    const view = render(<>
      <TextTimelineRows project={project} clock={clock} zoom={DEFAULT_ZOOM} labelWidth={160}
        selectedClipId={null} selectedTrackId={null} disabled={false} onSelect={vi.fn()} onSelectTrack={vi.fn()} />
      <PreviewText project={project} clock={clock} controls={{ selectedClipId: null, onSelect: vi.fn(), onCommit: vi.fn() }} />
    </>);
    const blocks = Array.from(view.container.querySelectorAll<HTMLElement>(".text-clip"));
    expect(blocks.map(block => block.style.top)).toEqual(["2px", "30px", "2px"]);
    const visible = () => Array.from(view.container.querySelectorAll<SVGGElement>("[data-text-start]"))
      .filter(group => group.style.display !== "none").map(group => group.dataset.textStart);
    act(() => clock.seek(15));
    expect(visible()).toEqual(["10", "15"]);
    act(() => clock.seek(30));
    expect(visible()).toEqual(["15", "30"]);
    clock.dispose();
  });

  it("keeps locked Text selectable without offering trim or move", () => {
    const { project, clip, track, clock } = fixture();
    const onSelect = vi.fn(), onCommands = vi.fn();
    const view = render(<TextTimelineRows project={{ ...project, textTracks: [{ ...track, locked: true }] }}
      clock={clock} zoom={DEFAULT_ZOOM} labelWidth={160} selectedClipId={clip.id} selectedTrackId={track.id}
      disabled={false} onSelect={onSelect} onSelectTrack={vi.fn()} onCommands={onCommands} />);
    const item = view.container.querySelector(".text-clip")!;
    expect(item.getAttribute("title")).toContain("Track locked");
    expect(item.querySelector("[data-text-trim]")).toBeNull();
    fireEvent.keyDown(item, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith(clip.id);
    expect(onCommands).not.toHaveBeenCalled();
    clock.dispose();
  });

  it("trims text in shared project frames and cancels an unfinished gesture when editing becomes disabled", () => {
    const { project, clip, track, clock } = fixture(), onCommands = vi.fn().mockResolvedValue(true);
    const props = { project, clock, zoom: DEFAULT_ZOOM, labelWidth: 160, selectedClipId: clip.id, selectedTrackId: track.id,
      disabled: false, onSelect: vi.fn(), onSelectTrack: vi.fn(), onCommands };
    const view = render(<TextTimelineRows {...props} />);
    const root = view.container.querySelector(".text-timeline-rows")!;
    Object.defineProperty(root, "setPointerCapture", { value: vi.fn() });
    const distance = framesToPx(10, project.settings.fps, DEFAULT_ZOOM);
    pointer(root.querySelector('[data-text-trim="right"]')!, "pointerdown", 0);
    pointer(root, "pointermove", distance); pointer(root, "pointerup", distance);
    expect(onCommands).toHaveBeenLastCalledWith([{ type: "SetTextClip", trackId: track.id, clip: { ...clip, durationFrames: 30 } }]);
    pointer(root.querySelector(".text-clip")!, "pointerdown", 0);
    pointer(root, "pointermove", distance);
    view.rerender(<TextTimelineRows {...props} disabled />);
    pointer(root, "pointerup", distance);
    expect(onCommands).toHaveBeenCalledOnce();
    expect(project.textTracks[0]!.clips[0]).toEqual(clip);
    clock.dispose();
  });
});
