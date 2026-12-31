// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ControlHints } from "./ControlHints.js";
import { RangeBar } from "./RangeBar.js";
import { SettingsDialog } from "./SettingsDialog.js";
import { TooltipButton } from "./TooltipButton.js";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.removeItem("ve.show-tooltips.v1");
});

it("delays hover hints, cancels during drags and preserves keyboard adjustments", () => {
  vi.useFakeTimers();
  const change = vi.fn();
  render(<><ControlHints /><RangeBar min={0} max={100} fills={[]}
    start={{ label: "Entrance length", value: 12, onChange: change }} /></>);
  const slider = screen.getByRole("slider");
  fireEvent.mouseOver(slider);
  act(() => vi.advanceTimersByTime(999));
  expect(screen.queryByRole("tooltip")).toBeNull();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByRole("tooltip").textContent).toContain("Entrance length");
  expect(screen.getByRole("tooltip").style.pointerEvents).toBe("none");
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole("tooltip")).toBeNull();
  fireEvent.mouseOver(slider, { buttons: 1 });
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.queryByRole("tooltip")).toBeNull();
  fireEvent.pointerUp(document.body);
  fireEvent.focus(slider);
  expect(slider.getAttribute("aria-describedby")).toBe(screen.getByRole("tooltip").id);
  fireEvent.keyDown(slider, { key: "ArrowRight" });
  expect(change).toHaveBeenCalledWith(13);
  fireEvent.keyDown(slider, { key: "Escape" });
  expect(screen.queryByRole("tooltip")).toBeNull();
  expect(slider.hasAttribute("aria-describedby")).toBe(false);
});

it("switches existing and new hints together and remembers the setting", () => {
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
  vi.useFakeTimers();
  const controls = <><ControlHints />
    <button data-hint="Drag to trim">Handle</button>
    <TooltipButton label="Example" description="Original hint" disabledReason="Unavailable" />
    <SettingsDialog onClose={vi.fn()} /></>;
  const view = render(controls);
  const toggle = () => {
    fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
    return screen.getByRole("switch", { name: "Show tooltips" });
  };
  const pref = toggle();
  expect(pref.getAttribute("aria-checked")).toBe("true");
  fireEvent.click(pref);
  view.unmount();
  render(controls);
  const saved = toggle();
  expect(saved.getAttribute("aria-checked")).toBe("false");
  const button = screen.getByLabelText("Example");
  const handle = screen.getByText("Handle");
  fireEvent.focus(handle);
  fireEvent.mouseEnter(button.parentElement!);
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.queryByRole("tooltip")).toBeNull();
  fireEvent.click(saved);
  fireEvent.focus(handle);
  expect(screen.getByRole("tooltip").textContent).toBe("Drag to trim");
  fireEvent.mouseLeave(button.parentElement!);
  fireEvent.mouseEnter(button.parentElement!);
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByRole("tooltip").textContent).toBe("Original hint");
});

it("cancels a brief hover and removes a visible hint when its control unmounts", async () => {
  vi.useFakeTimers();
  const view = render(<><ControlHints /><button data-hint="Crop">Target</button></>);
  const target = screen.getByText("Target");
  fireEvent.mouseOver(target);
  fireEvent.mouseOut(target);
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.queryByRole("tooltip")).toBeNull();
  fireEvent.focus(target);
  expect(screen.getByRole("tooltip").textContent).toBe("Crop");
  view.rerender(<><ControlHints /></>);
  await act(async () => { await Promise.resolve(); });
  expect(screen.queryByRole("tooltip")).toBeNull();
});

it("uses a single popup and preserves other descriptions when switching targets", () => {
  render(<><ControlHints />
    <TooltipButton label="Action" description="Action hint" disabledReason="Unavailable" aria-describedby="existing" />
    <span id="existing">Extra context</span>
    <button data-hint="Next hint">Next</button></>);
  const action = screen.getByLabelText("Action");
  fireEvent.focus(action);
  const popup = screen.getByRole("tooltip");
  expect(action.getAttribute("aria-describedby")).toBe(`existing ${popup.id}`);
  fireEvent.focus(screen.getByText("Next"));
  expect(screen.getByRole("tooltip")).toBe(popup);
  expect(popup.textContent).toBe("Next hint");
  expect(action.getAttribute("aria-describedby")).toBe("existing");
});
