// @vitest-environment jsdom
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toStoredProject, type StoredProject } from "@ve/schema";
import type { CaptionCue, Command, SingleLaneProject as Project } from "@ve/schema";
import { applyCommands, createEmptyProject } from "@ve/timeline-core";
import { PlayheadClock } from "../clock.js";
import { CaptionWorkspace } from "./CaptionWorkspace.js";

const first: CaptionCue = { id: "one", start: 30, end: 90, text: "First caption" };
const second: CaptionCue = { id: "two", start: 120, end: 180, text: "Second caption" };
const makeProject = (cues = [first, second]): Project => ({
  ...createEmptyProject({ id: "p", name: "Captions", fps: { num: 30, den: 1 }, width: 640, height: 360 }),
  captionCues: cues,
});
const pointer = (type: string, clientX: number) => {
  const event = new MouseEvent(type, { bubbles: true, button: 0, clientX });
  Object.defineProperty(event, "pointerId", { value: 1 });
  return event;
};
beforeEach(() => {
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute("open", ""); } },
    close: { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute("open"); } },
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const srtFile = (text: string) => {
  const file = new File([text], "captions.srt", { type: "application/x-subrip" });
  Object.defineProperty(file, "arrayBuffer", { value: async () => new TextEncoder().encode(text).buffer });
  return file;
};

function setup(initial: Project | StoredProject = makeProject(), rejectFirst = false) {
  const clock = new PlayheadClock({ now: () => 0, request: () => 1, cancel: () => undefined });
  clock.configure(initial.settings.fps, 600);
  const sent = vi.fn<(commands: Command[]) => void>();
  const onExpand = vi.fn(), onScroll = vi.fn();
  function Harness() {
    const [project, setProject] = useState(initial);
    return <CaptionWorkspace project={project} clock={clock} zoom={60} width={1560} labelWidth={160}
      scrollLeft={100} onScroll={onScroll} onExpand={onExpand} onCommands={async (commands) => {
        sent(commands);
        if (rejectFirst && sent.mock.calls.length === 1) return false;
        const result = applyCommands(project, commands);
        if (!result.ok) throw new Error(result.error.message);
        setProject(result.project);
        return true;
      }} />;
  }
  const view = render(<Harness />);
  const expand = () => fireEvent.click(screen.getByRole("button", { name: "Text list" }));
  const select = () => fireEvent.click(screen.getByRole("button", { name: "Select caption: First caption" }));
  return { ...view, clock, sent, onExpand, onScroll, expand, select };
}

describe("Dialogue wording", () => {
  const fixture = () => {
    const project = toStoredProject(makeProject([]));
    project.dialogueTracks = [true, false].map((locked, order) => ({
      id: "row" + order, name: "Dialogue", order, locked, burn: true, srt: true,
      cues: [{ id: "cue" + order, text: locked ? "Locked line" : "Editable line",
        start: 30, end: 30, endOffset: 30 }],
    }));
    return project;
  };
  const begin = (reject = false) => {
    const view = setup(fixture(), reject);
    fireEvent.click(screen.getByText("Text list"));
    fireEvent.click(screen.getByText("Editable line"));
    return { ...view, field: screen.getByLabelText("Subtitle text") as HTMLTextAreaElement };
  };
  it("commits one accepted color, restores inheritance and protects locked lines", async () => {
    const project = fixture();
    project.dialogueTracks[1]!.style = { color: "#123456" };
    const { sent } = setup(project);
    fireEvent.click(screen.getByText("Text list"));
    fireEvent.click(screen.getByText("Editable line"));
    fireEvent.click(screen.getByText("Typography"));
    const input = screen.getByLabelText("Text color");
    expect(input).toHaveProperty("value", "#123456");
    fireEvent.input(input, { target: { value: "#00ff00" } });
    expect(sent).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "#00ff00" } });
    await waitFor(() => expect(screen.getByText("Reset color")).toHaveProperty("disabled", false));
    expect(sent).toHaveBeenCalledOnce();
    expect(sent.mock.calls[0]![0]).toEqual([{ type: "SetDialogueColor", trackId: "row1", cueId: "cue1", color: "#00ff00" }]);
    fireEvent.click(screen.getByText("Reset color"));
    await waitFor(() => expect(screen.getByLabelText("Text color")).toHaveProperty("value", "#123456"));
    expect(sent.mock.calls[1]![0]).toMatchObject([{ color: null }]);
    fireEvent.click(screen.getByText("Locked line"));
    expect(screen.getByLabelText("Text color")).toHaveProperty("disabled", true);
  });

  it("preserves untouched subtitle edges and metadata through edits, deletion and undo", () => {
    const original = fixture();
    const row = original.dialogueTracks[1]!;
    original.speakers = [{ id: "speaker", name: "Jo" }];
    const cue = { ...row.cues[0]!, speakerId: "speaker", startOffset: -30, style: { bold: true } };
    row.cues = [cue];
    const edit = { type: "EditDialogueCue", trackId: row.id,
      cue: { id: cue.id, text: "New words", start: 30, startOffset: -30, end: 60 } } as const;
    const changed = applyCommands(original, [edit]);
    if (!changed.ok) throw new Error(changed.error.message);
    const saved = changed.project.dialogueTracks[1]!.cues[0]!;
    expect(saved).toMatchObject({ speakerId: "speaker", style: { bold: true }, startOffset: -30, end: 60 });
    expect(saved.endOffset).toBeUndefined();
    expect(applyCommands(changed.project, changed.inverse)).toMatchObject({ ok: true, project: original });
    const deleted = applyCommands(original, [{ type: "RemoveDialogueCue", trackId: row.id, cueId: cue.id }]);
    if (!deleted.ok) throw new Error(deleted.error.message);
    expect(applyCommands(deleted.project, deleted.inverse)).toMatchObject({ ok: true, project: original });
    expect(applyCommands(original, [{ ...edit, trackId: "row0" }])).toMatchObject({ ok: false, error: { code: "TRACK_LOCKED" } });
  });
  it("adds manual text to an unlocked imported row without moving another cue", async () => {
    const { sent } = begin();
    fireEvent.click(screen.getByText("New subtitle at playhead"));
    fireEvent.change(screen.getByLabelText("Subtitle text"), { target: { value: "New line" } });
    fireEvent.click(screen.getByText("Add subtitle"));
    await waitFor(() => expect(sent.mock.calls[0]?.[0]).toMatchObject([
      { type: "AddDialogueCue", trackId: "row1", cue: { text: "New line", start: 30 } },
    ]));
    expect(screen.getByText("Editable line")).toBeTruthy();
  });
  it("distinguishes matching lines, preserves literal punctuation and keeps uncertainty out of edits", async () => {
    const project = fixture();
    project.speakers = [{ id: "j", name: "Jo" }, { id: "s", name: "Sam" }];
    project.dialogueTracks[1]!.cues = project.speakers.map(({ id }, i) => ({
      id, speakerId: id, text: "Ready?", start: 30, startOffset: -30, end: 30, endOffset: (i + 1) * 30,
    }));
    const { sent } = setup(project);
    fireEvent.click(screen.getByText("Text list"));
    const jo = screen.getByRole("button", { name: /Jo Speaker unconfirmed.*00:00:00,999.*00:00:01,001.*Ready\?/ });
    const sam = screen.getByRole("button", { name: /Sam Speaker unconfirmed.*00:00:01,002.*Ready\?/ });
    expect(screen.getAllByLabelText("Speaker unconfirmed")).toHaveLength(2);
    fireEvent.click(sam);
    expect(screen.getAllByText("Sam")).toHaveLength(2);
    expect(screen.getAllByText("00:00:00,999 → 00:00:01,002")).toHaveLength(2);
    const field = screen.getByLabelText("Subtitle text") as HTMLTextAreaElement;
    expect(field.value).toBe("Ready?");
    fireEvent.change(field, { target: { value: "Are you ready?" } });
    fireEvent.click(jo);
    await waitFor(() => expect(field.value).toBe("Ready?"));
    expect(sent.mock.calls).toEqual([[[{ type: "SetDialogueText", trackId: "row1", cueId: "s", text: "Are you ready?" }]]]);
  });
  it("seeks, saves only wording on the requested row and allows reading locked cues", async () => {
    const { clock, sent, field } = begin();
    expect(screen.queryByLabelText("Overlapping dialogue")).toBeNull();
    expect(screen.getByText(/for 1 ms/)).toBeTruthy();
    expect(field.readOnly).toBe(false);
    expect(clock.frame).toBe(30);
    expect(screen.queryByText("Import SRT")).toBeNull();
    expect(screen.queryByLabelText("Caption start frame")).toBeNull();
    fireEvent.change(field, { target: { value: "Revised" } });
    fireEvent.click(screen.getByText("Locked line"));
    await waitFor(() => expect(field.readOnly).toBe(true));
    expect(field.value).toBe("Locked line");
    expect(sent.mock.calls).toEqual([[[{ type: "SetDialogueText", trackId: "row1", cueId: "cue1", text: "Revised" }]]]);
  });
  it("marks both sides of a 100 ms overlap without changing permissions", () => {
    const project = fixture();
    for (const row of project.dialogueTracks) {
      row.cues[0]!.end = 33;
      delete row.cues[0]!.endOffset;
    }
    const { sent } = setup(project);
    fireEvent.click(screen.getByText("Text list"));
    expect(screen.getAllByLabelText("Overlapping dialogue")).toHaveLength(2);
    for (const [label, readOnly] of [["Locked line", true], ["Editable line", false]] as const) {
      fireEvent.click(screen.getByText(label));
      expect((screen.getByLabelText("Subtitle text") as HTMLTextAreaElement).readOnly).toBe(readOnly);
      expect(screen.getByText(/for 100 ms/)).toBeTruthy();
    }
    expect(sent).not.toHaveBeenCalled();
  });
  it("keeps invalid and failed drafts attached and retries without moving selection", async () => {
    const { sent, field } = begin(true);
    fireEvent.change(field, { target: { value: " " } });
    fireEvent.click(screen.getByText("Locked line"));
    expect(sent).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: "Try again" } });
    fireEvent.click(screen.getByText("Locked line"));
    const retry = await screen.findByText("Retry edit");
    expect(field.value).toBe("Try again");
    expect(field.readOnly).toBe(false);
    fireEvent.click(retry);
    await waitFor(() => expect(screen.queryByText("Retry edit")).toBeNull());
    expect(sent).toHaveBeenCalledTimes(2);
    expect(sent.mock.calls[1]).toEqual(sent.mock.calls[0]);
  });
});

describe("caption workspace", () => {
  it("imports valid SRT directly into an empty lane without losing text to a read/draft race", async () => {
    const { sent, expand } = setup(makeProject([]));
    expand();
    fireEvent.change(screen.getByLabelText("Import SRT file"), {
      target: { files: [srtFile("1\n00:00:00,000 --> 00:00:01,000\nFirst imported caption")] },
    });
    await waitFor(() => expect(screen.getByText("1 cue")).toBeDefined());
    expect(sent).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("validates SRT before confirmation, cancels safely and replaces captions with one reversible batch", async () => {
    const { sent, expand } = setup();
    expand();
    const input = screen.getByLabelText("Import SRT file");
    const file = srtFile("1\n00:00:00,000 --> 00:00:01,000\nImported <b>plain</b>");
    fireEvent.change(input, { target: { files: [file] } });
    await screen.findByRole("dialog", { name: "Replace captions" });
    expect(sent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("2 cues")).toBeDefined();
    fireEvent.change(input, { target: { files: [file] } });
    await screen.findByRole("dialog", { name: "Replace captions" });
    fireEvent.click(screen.getByRole("button", { name: "Replace captions" }));
    await waitFor(() => expect(screen.getByText("1 cue")).toBeDefined());
    expect(sent).toHaveBeenCalledOnce();
    const commands = sent.mock.calls[0]![0];
    expect(commands).toMatchObject([
      { type: "RemoveCaptionCue", cueId: "one" }, { type: "RemoveCaptionCue", cueId: "two" },
      { type: "AddCaptionCue", cue: { start: 0, end: 30, text: "Imported <b>plain</b>" } },
    ]);
    const applied = applyCommands(makeProject(), commands);
    if (!applied.ok) throw new Error(applied.error.message);
    const undone = applyCommands(applied.project, applied.inverse);
    expect(undone.ok && undone.project.captionCues).toEqual(makeProject().captionCues);
  });

  it("rejects malformed or unreadable SRT without changing saved captions", async () => {
    const { sent, expand } = setup();
    expand();
    fireEvent.change(screen.getByLabelText("Import SRT file"), { target: { files: [srtFile("1\ninvalid\nNo partial changes")] } });
    expect((await screen.findByRole("alert")).textContent).toContain("timing");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sent).not.toHaveBeenCalled();
    const file = srtFile("");
    Object.defineProperty(file, "size", { value: 3 * 1024 * 1024 });
    fireEvent.change(screen.getByLabelText("Import SRT file"), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("2 MiB"));
    expect(sent).not.toHaveBeenCalled();
  });

  it("downloads saved cues as SRT without sending project commands", async () => {
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:captions");
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const { sent, expand } = setup();
    expand();
    fireEvent.click(screen.getByRole("button", { name: "Export SRT" }));
    expect(click).toHaveBeenCalledOnce();
    const blob = createObjectURL.mock.calls[0]![0];
    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
    expect(text).toContain("00:00:01,000 --> 00:00:03,000\r\nFirst caption");
    expect(sent).not.toHaveBeenCalled();
  });

  it("starts collapsed with density markers on the shared axis, expands and seeks independently of media selection", () => {
    const { container, clock, onExpand, onScroll, expand, select } = setup();
    expect(screen.queryByRole("form", { name: "Caption editor" })).toBeNull();
    expect(screen.queryByText("2 cues")).toBeNull();
    expect(container.querySelector<HTMLElement>(".caption-axis-content")!.style.transform).toBe("translateX(-100px)");
    expect(container.querySelector<HTMLElement>('[data-caption-id="one"]')!.style.left).toBe("220px");
    expand();
    expect(onExpand).toHaveBeenCalledOnce();
    act(() => clock.play());
    select();
    expect(clock.playing).toBe(false);
    expect(clock.frame).toBe(30);
    expect(screen.getByLabelText("Caption start frame")).toHaveProperty("value", "30");
    fireEvent.wheel(screen.getByLabelText("Caption timeline"), { deltaX: 80 });
    expect(onScroll).toHaveBeenCalledExactlyOnceWith(80);
    act(() => clock.seek(150));
    expect(container.querySelector<HTMLElement>(".tl-playhead")!.style.left).toBe("460px");
  });

  it("adds a Unicode multiline cue only on Apply, caps its default end at the next cue and cancels drafts", async () => {
    const { clock, sent, expand } = setup();
    expand();
    fireEvent.click(screen.getByRole("button", { name: "New caption at playhead" }));
    expect(screen.getByLabelText("Caption end frame")).toHaveProperty("value", "30");
    fireEvent.change(screen.getByLabelText("Caption text"), { target: { value: "Hello\n世界 <b>plain text</b>" } });
    expect(sent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Add caption" }));
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    expect(sent.mock.calls[0]![0][0]).toMatchObject({ type: "AddCaptionCue", cue: { start: 0, end: 30, text: "Hello\n世界 <b>plain text</b>" } });
    await waitFor(() => expect(screen.getByText("3 cues")).toBeDefined());
    act(() => clock.seek(200));
    fireEvent.click(screen.getByRole("button", { name: "New caption at playhead" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel draft" }));
    expect(screen.queryByLabelText("Caption text")).toBeNull();
    expect(sent).toHaveBeenCalledOnce();
  });

  it.each([
    ["Caption text", "   "],
    ["Caption start frame", ""],
    ["Caption start frame", "30.5"],
    ["Caption end frame", "30"],
    ["Caption end frame", "130"],
    ["Caption end frame", "9007199254740992"],
  ])("rejects invalid %s value %s without sending commands", (label, value) => {
    const { sent, expand, select } = setup();
    expand(); select();
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fireEvent.submit(screen.getByRole("form", { name: "Caption editor" }));
    expect(screen.getByRole("alert")).toBeDefined();
    expect(sent).not.toHaveBeenCalled();
  });

  it("preserves invalid timing and text on reselection and blocks switching until Cancel", () => {
    const { container, clock, sent, expand, select } = setup();
    expand(); select();
    fireEvent.change(screen.getByLabelText("Caption text"), { target: { value: "Draft" } });
    fireEvent.change(screen.getByLabelText("Caption end frame"), { target: { value: "" } });
    fireEvent.blur(screen.getByLabelText("Caption end frame"));
    const list = container.querySelectorAll(".caption-list button");
    const secondBlock = screen.getByRole("button", { name: "Select caption: Second caption" });
    for (const reselect of [select, () => fireEvent.click(list[0]!)]) {
      act(() => clock.seek(200));
      reselect();
      expect(clock.frame).toBe(first.start);
      expect(screen.getByLabelText("Caption text")).toHaveProperty("value", "Draft");
      expect(screen.getByLabelText("Caption end frame")).toHaveProperty("value", "");
      expect(screen.getByRole("alert")).toBeDefined();
    }
    expect(list[1]).toHaveProperty("disabled", true);
    expect(secondBlock).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "New caption at playhead" })).toHaveProperty("disabled", true);
    expect(screen.getByText(/Correct or cancel the draft/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Cancel draft" }));
    fireEvent.click(secondBlock);
    expect(screen.getByLabelText("Caption text")).toHaveProperty("value", second.text);
    expect(sent).not.toHaveBeenCalled();
  });

  it("protects a new caption until Add and restores navigation afterwards", async () => {
    const { expand, select, sent } = setup();
    expand();
    const create = screen.getByRole("button", { name: "New caption at playhead" });
    fireEvent.click(create);
    fireEvent.change(screen.getByLabelText("Caption text"), { target: { value: "Keep me" } });
    expect(create).toHaveProperty("disabled", true);
    fireEvent.click(create); select();
    expect(screen.getByLabelText("Caption text")).toHaveProperty("value", "Keep me");
    expect(screen.getByText(/Add caption or Cancel draft/)).toBeDefined();
    expect(sent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Add caption" }));
    await waitFor(() => expect(create).toHaveProperty("disabled", false));
    select();
    expect(screen.getByLabelText("Caption text")).toHaveProperty("value", first.text);
    expect(sent).toHaveBeenCalledOnce();
  });

  it("does not add over an existing cue and keeps text drafts out of the saved lane until blur", async () => {
    const { sent, expand, select } = setup();
    expand(); select();
    fireEvent.click(screen.getByRole("button", { name: "New caption at playhead" }));
    expect(screen.getByRole("alert").textContent).toContain("already covers");
    fireEvent.change(screen.getByLabelText("Caption text"), { target: { value: "Reworded" } });
    expect(screen.getByRole("button", { name: "Select caption: First caption" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Split caption" })).toHaveProperty("disabled", true);
    fireEvent.blur(screen.getByLabelText("Caption text"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Select caption: Reworded" })).toBeDefined());
    expect(sent.mock.calls[0]![0]).toEqual([{ type: "SetDialogueText", trackId: "legacy-dialogue", cueId: first.id, text: "Reworded" }]);
  });

  it.each(["list", "block"])("commits a corrected range and multiline text once before switching via %s", async source => {
    const { container, sent, clock, expand, select } = setup();
    expand(); select();
    const start = screen.getByLabelText("Caption start frame"), end = screen.getByLabelText("Caption end frame");
    const text = screen.getByLabelText("Caption text");
    fireEvent.change(start, { target: { value: "95" } });
    fireEvent.blur(start, { relatedTarget: end });
    expect(screen.getByRole("alert")).toBeDefined();
    fireEvent.change(end, { target: { value: "120" } });
    fireEvent.blur(end, { relatedTarget: text });
    fireEvent.change(text, { target: { value: "Two\nlines" } });
    fireEvent.keyDown(text, { key: "Enter" });
    const target = container.querySelectorAll(source === "list" ? ".caption-list button" : ".caption-select")[1]!;
    fireEvent.blur(text, { relatedTarget: target });
    expect(sent).not.toHaveBeenCalled();
    fireEvent.click(target);
    await waitFor(() => expect(text).toHaveProperty("value", second.text));
    expect(clock.frame).toBe(second.start);
    expect(sent).toHaveBeenCalledExactlyOnceWith([{ type: "SetCaptionCue", cue: { ...first, start: 95, end: 120, text: "Two\nlines" } }]);
  });

  it("exports the confirmed edit in chronological order on the first SRT click", async () => {
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => "blob:captions");
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const { expand, select, sent } = setup();
    expand(); select();
    fireEvent.change(screen.getByLabelText("Caption start frame"), { target: { value: "180" } });
    fireEvent.change(screen.getByLabelText("Caption end frame"), { target: { value: "210" } });
    fireEvent.change(screen.getByLabelText("Caption text"), { target: { value: "Changed" } });
    fireEvent.click(screen.getByRole("button", { name: "Export SRT" }));
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledOnce());
    const result = await new Promise<string>(resolve => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(createObjectURL.mock.calls[0]![0]);
    });
    expect(result).toContain("00:00:06,000 --> 00:00:07,000\r\nChanged");
    expect(result.indexOf(second.text)).toBeLessThan(result.indexOf("Changed"));
    expect(result).not.toContain(first.text);
    expect(sent).toHaveBeenCalledOnce();
  });

  it("keeps selection on a failed switch, rejects repeats and retries only explicitly", async () => {
    const clock = new PlayheadClock();
    clock.configure(makeProject().settings.fps, 600);
    let resolve!: (ok: boolean) => void;
    const onCommands = vi.fn(() => new Promise<boolean>(done => { resolve = done; }));
    render(<CaptionWorkspace project={makeProject()} clock={clock} zoom={60} width={1000} labelWidth={160}
      scrollLeft={0} onScroll={vi.fn()} onCommands={onCommands} />);
    fireEvent.click(screen.getByText("Text list"));
    fireEvent.click(screen.getByRole("button", { name: "Select caption: First caption" }));
    const text = screen.getByLabelText("Caption text");
    fireEvent.change(text, { target: { value: "Unsaved" } });
    const other = screen.getByRole("button", { name: "Select caption: Second caption" });
    fireEvent.click(other); fireEvent.click(other);
    expect(onCommands).toHaveBeenCalledOnce();
    await act(async () => resolve(false));
    expect(clock.frame).toBe(first.start);
    expect(text).toHaveProperty("value", "Unsaved");
    fireEvent.blur(text);
    expect(onCommands).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByText("Retry caption"));
    expect(onCommands).toHaveBeenCalledTimes(2);
    await act(async () => resolve(false));
    fireEvent.click(screen.getByText("Cancel draft"));
    expect(text).toHaveProperty("value", first.text);
    expect(onCommands).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["move", 300, 60, 120],
    ["start", -500, 0, 90],
    ["end", 500, 30, 120],
  ] as const)("commits one %s gesture with whole-frame neighbor constraints", async (kind, x, start, end) => {
    const { container, sent, expand } = setup();
    expand();
    const block = container.querySelector<HTMLElement>('[data-caption-id="one"]')!;
    Object.defineProperty(block, "setPointerCapture", { configurable: true, value: vi.fn() });
    const handle = kind === "move" ? block : block.querySelector(`[data-caption-edge="${kind}"]`)!;
    fireEvent(handle, pointer("pointerdown", 220));
    fireEvent(block, pointer("pointermove", x));
    expect(sent).not.toHaveBeenCalled();
    fireEvent(block, pointer("pointerup", x));
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    expect(sent.mock.calls[0]![0]).toEqual([{ type: "SetCaptionCue", cue: { ...first, start, end } }]);
  });

  it("cancels a gesture on Escape, pointer cancellation or lost capture without a command", () => {
    const { container, sent, expand } = setup();
    expand();
    const block = container.querySelector<HTMLElement>('[data-caption-id="one"]')!;
    Object.defineProperty(block, "setPointerCapture", { configurable: true, value: vi.fn() });
    for (const cancel of ["escape", "pointercancel", "lostpointercapture"]) {
      fireEvent(block, pointer("pointerdown", 220));
      fireEvent(block, pointer("pointermove", 240));
      expect(block.style.left).not.toBe("220px");
      if (cancel === "escape") fireEvent.keyDown(block, { key: "Escape" });
      else fireEvent(block, pointer(cancel, 240));
      expect(block.style.left).toBe("220px");
      fireEvent(block, pointer("pointerup", 240));
      expect(block.style.left).toBe("220px");
    }
    expect(sent).not.toHaveBeenCalled();
  });

  it("preserves exact cue duration when dragging near the safe-integer timing ceiling", async () => {
    const cue = { ...first, start: Number.MAX_SAFE_INTEGER - 100, end: Number.MAX_SAFE_INTEGER - 40 };
    const { container, sent, expand } = setup(makeProject([cue]));
    expand();
    const block = container.querySelector<HTMLElement>('[data-caption-id="one"]')!;
    Object.defineProperty(block, "setPointerCapture", { configurable: true, value: vi.fn() });
    fireEvent(block, pointer("pointerdown", 0));
    fireEvent(block, pointer("pointerup", 40));
    await waitFor(() => expect(sent).toHaveBeenCalledOnce());
    expect(sent.mock.calls[0]![0]).toEqual([{ type: "SetCaptionCue", cue: { ...cue, start: cue.start + 20, end: cue.end + 20 } }]);
  });

  it("splits with one atomic batch, merges chronologically across gaps and deletes", async () => {
    const { clock, sent, expand, select } = setup();
    expand(); select();
    fireEvent.click(screen.getByRole("button", { name: "Split caption" }));
    expect(screen.getByRole("alert").textContent).toContain("inside");
    act(() => clock.seek(60));
    fireEvent.click(screen.getByRole("button", { name: "Split caption" }));
    await waitFor(() => expect(screen.getByText("3 cues")).toBeDefined());
    expect(sent.mock.calls[0]![0]).toMatchObject([{ type: "SetCaptionCue", cue: { end: 60 } }, { type: "AddCaptionCue", cue: { start: 60, end: 90 } }]);
    fireEvent.click(screen.getByRole("button", { name: "Merge with next" }));
    await waitFor(() => expect(screen.getByText("2 cues")).toBeDefined());
    fireEvent.click(screen.getByRole("button", { name: "Merge with next" }));
    await waitFor(() => expect(screen.getByText("1 cue")).toBeDefined());
    expect(sent.mock.calls[2]![0]).toEqual([{ type: "RemoveCaptionCue", cueId: "two" },
      { type: "SetCaptionCue", cue: { ...first, end: 180, text: "First caption\nFirst caption\nSecond caption" } }]);
    fireEvent.click(screen.getByRole("button", { name: "Delete caption" }));
    await waitFor(() => expect(screen.getByText("0 cues")).toBeDefined());
  });

  it("keeps a failed draft, prevents duplicate submission while pending and disables mutations when locked", async () => {
    const p = makeProject([]);
    const clock = new PlayheadClock();
    let resolve!: (ok: boolean) => void;
    const onCommands = vi.fn(() => new Promise<boolean>((done) => { resolve = done; }));
    const props = { project: p, clock, zoom: 60, width: 1000, labelWidth: 160, scrollLeft: 0, onScroll: vi.fn(), onCommands };
    const view = render(<CaptionWorkspace {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Text list" }));
    fireEvent.click(screen.getByRole("button", { name: "New caption at playhead" }));
    fireEvent.change(screen.getByLabelText("Caption text"), { target: { value: "Keep draft" } });
    fireEvent.submit(screen.getByRole("form", { name: "Caption editor" }));
    fireEvent.submit(screen.getByRole("form", { name: "Caption editor" }));
    expect(onCommands).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Caption text")).toHaveProperty("disabled", true);
    await act(async () => resolve(false));
    expect(screen.getByRole("alert").textContent).toContain("not confirmed");
    expect(screen.getByLabelText("Caption text")).toHaveProperty("value", "Keep draft");
    view.rerender(<CaptionWorkspace {...props} disabled />);
    expect(screen.getByRole("button", { name: "Add caption" })).toHaveProperty("disabled", true);
  });

  it("preserves drafts on unrelated refresh and adopts a late-confirmed new cue instead of adding it twice", async () => {
    const project = makeProject();
    const clock = new PlayheadClock();
    clock.configure(project.settings.fps, 600);
    const onCommands = vi.fn<(commands: Command[]) => Promise<boolean>>().mockResolvedValue(false);
    const props = { project, clock, zoom: 60, width: 1000, labelWidth: 160, scrollLeft: 0, onScroll: vi.fn(), onCommands };
    const view = render(<CaptionWorkspace {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Text list" }));
    fireEvent.click(screen.getByRole("button", { name: "Select caption: First caption" }));
    fireEvent.change(screen.getByLabelText("Caption text"), { target: { value: "Unsaved words" } });
    view.rerender(<CaptionWorkspace {...props} project={structuredClone(project)} />);
    expect(screen.getByLabelText("Caption text")).toHaveProperty("value", "Unsaved words");
    fireEvent.click(screen.getByRole("button", { name: "Cancel draft" }));
    act(() => clock.seek(200));
    fireEvent.click(screen.getByRole("button", { name: "New caption at playhead" }));
    fireEvent.change(screen.getByLabelText("Caption text"), { target: { value: "Late caption" } });
    await act(async () => fireEvent.submit(screen.getByRole("form", { name: "Caption editor" })));
    const add = onCommands.mock.calls[0]![0][0]!;
    if (add.type !== "AddCaptionCue") throw new Error("Expected AddCaptionCue");
    view.rerender(<CaptionWorkspace {...props} project={{ ...project, captionCues: [...project.captionCues, add.cue] }} />);
    expect(screen.queryByRole("button", { name: "Add caption" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Apply caption" })).toBeNull();
    expect(screen.getByRole("button", { name: "Delete caption" })).toHaveProperty("disabled", false);
  });

  it("cancels a captured gesture when a project refresh or editing lock changes", () => {
    const project = makeProject();
    const clock = new PlayheadClock();
    clock.configure(project.settings.fps, 600);
    const onCommands = vi.fn().mockResolvedValue(true);
    const props = { project, clock, zoom: 60, width: 1000, labelWidth: 160, scrollLeft: 0, onScroll: vi.fn(), onCommands };
    const view = render(<CaptionWorkspace {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Text list" }));
    const block = view.container.querySelector<HTMLElement>('[data-caption-id="one"]')!;
    Object.defineProperty(block, "setPointerCapture", { configurable: true, value: vi.fn() });
    fireEvent(block, pointer("pointerdown", 220));
    fireEvent(block, pointer("pointermove", 240));
    view.rerender(<CaptionWorkspace {...props} project={structuredClone(project)} />);
    fireEvent(block, pointer("pointerup", 240));
    expect(onCommands).not.toHaveBeenCalled();
    fireEvent(block, pointer("pointerdown", 220));
    fireEvent(block, pointer("pointermove", 240));
    view.rerender(<CaptionWorkspace {...props} disabled />);
    fireEvent(block, pointer("pointerup", 240));
    expect(onCommands).not.toHaveBeenCalled();
  });
});
