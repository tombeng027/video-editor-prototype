// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ANIMATION_CATALOG, EDIT_ERROR_DEFINITIONS } from "@ve/schema";
import { HelpDialog } from "./HelpDialog.js";
import { APP_VERSION, CREDIT_NAME, SUPPORT_LINKS } from "../helpContent.js";
import { readManualReports } from "../manualReports.js";

function fillReport() {
  for (const [name, value] of [
    [/^Title/, "Synthetic report"], [/^Steps to reproduce/, "Open the sample form."],
    [/^Expected behavior/, "A useful explanation."], [/^Actual behavior/, "An unclear explanation."],
  ] as const) {
    fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });
  }
}

beforeEach(() => {
  localStorage.clear();
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute("open", ""); } },
    close: { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute("open"); } },
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
describe("offline Help", () => {
  it("remembers the developer-tools choice without engine or network requests", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const view = render(<HelpDialog health={null} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("tab", { name: "Errors & troubleshooting" }));
    const toggle = screen.getByRole("switch", { name: "Show developer tools", checked: false });
    expect(within(toggle).getByText("Off")).toBeDefined();
    fireEvent.click(toggle);
    view.unmount();
    render(<HelpDialog health={null} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("tab", { name: "Errors & troubleshooting" }));
    const remembered = screen.getByRole("switch", { name: "Show developer tools", checked: true });
    expect(within(remembered).getByText("On")).toBeDefined();
    fireEvent.click(remembered);
    expect(remembered.getAttribute("aria-checked")).toBe("false");
    expect(within(remembered).getByText("Off")).toBeDefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reports an unreadable visibility preference instead of claiming it was loaded", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new DOMException("Blocked", "SecurityError"); });
    render(<HelpDialog health={null} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("tab", { name: "Errors & troubleshooting" }));
    expect(screen.getByRole("alert").textContent).toContain("could not be read");
    expect(screen.getByRole("switch", { name: "Show developer tools", checked: false })).toBeDefined();
  });

  it("reports a failed visibility write without changing the selection", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Full", "QuotaExceededError"); });
    render(<HelpDialog health={null} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("tab", { name: "Errors & troubleshooting" }));
    fireEvent.click(screen.getByRole("switch", { name: "Show developer tools" }));
    expect(screen.getByRole("alert").textContent).toContain("could not be saved");
    const toggle = screen.getByRole("switch", { name: "Show developer tools", checked: false });
    expect(within(toggle).getByText("Off")).toBeDefined();
  });

  it("lists the shared animation catalog without engine requests and marks the custom editor as future", () => {
    render(<HelpDialog health={null} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("tab", { name: "Animation catalog" }));
    for (const preset of ANIMATION_CATALOG) {
      expect(screen.getByRole("heading", { name: preset.name })).toBeDefined();
      expect(screen.getByText(preset.description)).toBeDefined();
    }
    expect(screen.getByText(/Applying custom regional animations and neighboring crossfades are not available/)).toBeDefined();
  });
  it("shows truthful version and prototype information without requiring an engine or network", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const view = render(<HelpDialog health={null} onClose={vi.fn()} />);
    expect(screen.getByText(`Client version: ${APP_VERSION}. Development prototype.`)).toBeDefined();
    expect(screen.getByText(/engine connection not confirmed/)).toBeDefined();
    for (const name of ["How to use", "Current features", "Errors & troubleshooting"]) {
      fireEvent.click(screen.getByRole("tab", { name }));
      expect(screen.getByRole("tabpanel").textContent?.length).toBeGreaterThan(100);
    }
    expect(fetch).not.toHaveBeenCalled();
    expect(view.container.querySelector("textarea")).toBeNull();
  });
  it("shows developer credit, thanks and external support links on the About tab", () => {
    render(<HelpDialog health={null} onClose={vi.fn()} />);
    expect(screen.getByText(`Built by ${CREDIT_NAME}.`)).toBeDefined();
    for (const link of SUPPORT_LINKS) {
      const anchor = screen.getByRole("link", { name: link.label }) as HTMLAnchorElement;
      expect(anchor.getAttribute("href")).toBe(link.url);
      expect(anchor.getAttribute("target")).toBe("_blank");
      expect(anchor.getAttribute("rel")).toContain("noopener");
    }
    expect(screen.getByText(/Lucide icons/)).toBeDefined();
  });
  it("supports arrow/Home/End navigation with selected tab and labelled panel", () => {
    render(<HelpDialog health={null} onClose={vi.fn()} />);
    const about = screen.getByRole("tab", { name: "About" });
    about.focus();
    fireEvent.keyDown(about, { key: "ArrowRight" });
    const guide = screen.getByRole("tab", { name: "How to use" });
    expect(document.activeElement).toBe(guide);
    expect(guide.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel", { name: "How to use" })).toBeDefined();
    fireEvent.keyDown(guide, { key: "End" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Report a problem" }));
    fireEvent.keyDown(document.activeElement!, { key: "Home" });
    expect(document.activeElement).toBe(about);
    fireEvent.keyDown(about, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Report a problem" }));
  });
  it("searches live catalog definitions and distinguishes rejection from uncertain outcomes", () => {
    render(<HelpDialog health={null} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("tab", { name: "Errors & troubleshooting" }));
    expect(screen.getByText(`${EDIT_ERROR_DEFINITIONS.length} matching definitions`)).toBeDefined();
    const input = screen.getByRole("searchbox", { name: "Search errors" });
    fireEvent.change(input, { target: { value: "  INVALID_SPEED  " } });
    expect(screen.getByText("1 matching definitions")).toBeDefined();
    expect(screen.getByText("This clip speed is not supported")).toBeDefined();
    expect(screen.getByText(/Applies when: confirmed not applied/)).toBeDefined();
    fireEvent.change(input, { target: { value: "OPERATION_UNKNOWN" } });
    expect(screen.getByText(/Applies when: result unconfirmed/)).toBeDefined();
    fireEvent.change(input, { target: { value: "ALREADY_IMPORTED" } });
    expect(screen.getByText("1 matching definitions")).toBeDefined();
    expect(screen.getByText("This file is already in Assets")).toBeDefined();
    expect(screen.getByText(/Stage: file\. Operation: importing media/)).toBeDefined();
    fireEvent.change(input, { target: { value: "IMPORT_RECEIPT_MISSING" } });
    expect(screen.getByText(/Applies when: result unconfirmed/)).toBeDefined();
    expect(screen.getByText(/receipt may have expired/)).toBeDefined();
    fireEvent.change(input, { target: { value: "PREVIEW_READY_TIMEOUT" } });
    expect(screen.getByText("Preview is taking too long to load")).toBeDefined();
    expect(screen.getByText(/Applies when: preview unavailable or status stale/)).toBeDefined();
    fireEvent.change(input, { target: { value: "EXPORT_CLEANUP_FAILED" } });
    expect(screen.getByText("Export stopped, but cleanup needs attention")).toBeDefined();
    expect(screen.getByText(/render failed with no verified finished file/)).toBeDefined();
    fireEvent.change(input, { target: { value: "EXPORT_DURATION_MISMATCH" } });
    expect(screen.getByText("The rendered duration did not match the timeline")).toBeDefined();
    fireEvent.change(input, { target: { value: "INVALID_EXPORT_SETTINGS" } });
    expect(screen.getByText("These export settings are not supported")).toBeDefined();
    fireEvent.change(input, { target: { value: "EXPORT_SETTINGS_MISMATCH" } });
    expect(screen.getByText("The rendered file did not match your output settings")).toBeDefined();
    fireEvent.change(input, { target: { value: "NEVER_CATALOGUED" } });
    expect(screen.getByText(/No catalog match/)).toBeDefined();
    expect(screen.getByText(/do not resend it/)).toBeDefined();
  });
  it("labels planned features honestly and closes via button or Escape, restoring focus", () => {
    const onClose = vi.fn();
    const opener = document.createElement("button");
    document.body.append(opener);
    opener.focus();
    const view = render(<HelpDialog health={{ state: "ok", health: { ok: true, version: "engine-test", components: [] } }} onClose={onClose} />);
    expect(screen.getByText("Editing engine version: engine-test")).toBeDefined();
    fireEvent.click(screen.getByRole("tab", { name: "Current features" }));
    const planned = screen.getByRole("heading", { name: "Planned - not available yet" }).closest("section")!;
    expect(within(planned).getByText(/Conversational Ollama assistant/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Close help" }));
    expect(onClose).toHaveBeenCalledOnce();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
    view.unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it("creates offline reports, reopens stable IDs, redacts sharing text and requires explicit deletion", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const view = render(<HelpDialog health={null} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("tab", { name: "Report a problem" }));
    fillReport();
    fireEvent.click(screen.getByRole("button", { name: "Save report locally" }));
    expect(screen.getByRole("status").textContent).toContain("Saved locally - not sent");
    const feedback = screen.getByRole("link", { name: "GitHub Issues" });
    expect(feedback.getAttribute("href")).toBe("https://github.com/tombeng027/video-editor-prototype/issues");
    expect(feedback.getAttribute("target")).toBe("_blank");
    expect(feedback.getAttribute("rel")).toContain("noopener");
    expect(screen.getByText(/Support is volunteer and best-effort/)).toBeDefined();
    const sharing = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Report to share (review, redact, select and copy)" });
    const original = JSON.parse(sharing.value);
    expect(original).toMatchObject({ source: "manual", engineVersion: null, title: "Synthetic report" });
    fireEvent.change(sharing, { target: { value: "Reviewed sharing text." } });
    expect(readManualReports()).toMatchObject({ ok: true, data: [{ actual: "An unclear explanation." }] });
    view.unmount();
    render(<HelpDialog health={null} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("tab", { name: "Report a problem" }));
    fireEvent.click(screen.getByRole("button", { name: "View report: Synthetic report" }));
    const reopened = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Report to share (review, redact, select and copy)" });
    expect(JSON.parse(reopened.value).reportId).toBe(original.reportId);
    fireEvent.click(screen.getByRole("button", { name: "Delete selected report" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep report" }));
    expect(readManualReports()).toMatchObject({ ok: true, data: [{ reportId: original.reportId }] });
    fireEvent.click(screen.getByRole("button", { name: "Delete selected report" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm deletion" }));
    expect(readManualReports()).toEqual({ ok: true, data: [] });
    expect(screen.getByRole("status").textContent).toContain("Deleted locally");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps the form draft and shows no saved confirmation when storage writes fail", () => {
    render(<HelpDialog health={null} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("tab", { name: "Report a problem" }));
    fillReport();
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Full", "QuotaExceededError"); });
    fireEvent.click(screen.getByRole("button", { name: "Save report locally" }));
    expect(screen.getByRole("alert").textContent).toContain("could not be updated");
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: /^Title/ }).value).toBe("Synthetic report");
    expect(screen.queryByText(/^Saved locally - not sent/)).toBeNull();
    expect(readManualReports()).toEqual({ ok: true, data: [] });
    write.mockRestore();
    fireEvent.click(screen.getByRole("button", { name: "Save report locally" }));
    expect(screen.getByRole("status").textContent).toContain("Saved locally - not sent");
  });

  it("distinguishes damaged report storage from an empty list and allows explicit reload", () => {
    localStorage.setItem("ve.manual-problem-reports.v1", "broken JSON");
    render(<HelpDialog health={null} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("tab", { name: "Report a problem" }));
    expect(screen.getByRole("alert").textContent).toContain("storage is damaged");
    expect(screen.getByRole("button", { name: "Save report locally" }).hasAttribute("disabled")).toBe(true);
    expect(screen.queryByText("No manual reports are saved in this profile.")).toBeNull();
    expect(localStorage.getItem("ve.manual-problem-reports.v1")).toBe("broken JSON");
    localStorage.removeItem("ve.manual-problem-reports.v1");
    fireEvent.click(screen.getByRole("button", { name: "Reload local reports" }));
    expect(screen.getByText("No manual reports are saved in this profile.")).toBeDefined();
  });
});
