// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { StorageSettings } from "./StorageSettings.js";
import { getDefaultFolder, setDefaultFolder } from "../projectApi.js";

vi.mock("../projectApi.js", () => ({ getDefaultFolder: vi.fn(), setDefaultFolder: vi.fn() }));
vi.mock("../desktop.js", () => ({ getBridge: () => ({ pickFolder: async () => "D:/Edits" }) }));
afterEach(cleanup);

it("browses and restores only after the engine confirms", async () => {
  vi.mocked(getDefaultFolder).mockResolvedValue({ ok: true, data: { folder: "C:/Projects" } });
  vi.mocked(setDefaultFolder).mockResolvedValueOnce({ ok: true, data: { folder: "D:/Edits" } })
    .mockResolvedValueOnce({ ok: true, data: { folder: "C:/Projects" } });
  render(<StorageSettings />);
  await screen.findByText("C:/Projects");
  fireEvent.click(screen.getByText("Browse…"));
  await screen.findByText("D:/Edits");
  expect(setDefaultFolder).toHaveBeenCalledWith(expect.anything(), "D:/Edits");
  fireEvent.click(screen.getByText("Restore default"));
  await screen.findByText("C:/Projects");
  expect(setDefaultFolder).toHaveBeenLastCalledWith(expect.anything(), null);
});
