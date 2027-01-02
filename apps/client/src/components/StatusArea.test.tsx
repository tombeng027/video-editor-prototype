// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { StatusArea } from "./StatusArea.js";

afterEach(cleanup);

describe("StatusArea", () => {
  it("keeps optional outages out of the required summary", () => {
    render(<StatusArea result={{ state: "ok", health: { ok: true, version: "test", components: [
      { name: "engine", status: "ok" }, { name: "ffmpeg", status: "ok" },
      { name: "ffprobe", status: "ok" }, { name: "vision", status: "unavailable" },
      { name: "ollama", status: "unavailable" },
    ] } }} />);
    expect(screen.getByRole("status").textContent).toBe("Editing services ready");
  });
  it("shows recovery details in the panel for unavailable components", () => {
    render(<StatusArea result={{
        state: "ok",
        health: {
          ok: true,
          version: "test",
          components: [
            { name: "engine", status: "ok" },
            { name: "ffmpeg", status: "unavailable", detail: "FFmpeg was not found", hint: "Install FFmpeg or set FFMPEG_PATH." },
            { name: "ollama", status: "unknown", hint: "Start Ollama and pull the model (see docs)." },
            { name: "vision", status: "ok" },
          ],
        },
      }} />);
    expect(screen.getByRole("status").textContent).toBe("Check FFmpeg and FFprobe");
    expect(screen.getByLabelText("FFmpeg status details").textContent).toBe("FFmpeg was not found - Install FFmpeg or set FFMPEG_PATH.");
    expect(screen.getByLabelText("Ollama status details").textContent).toBe("Start Ollama and pull the model (see docs).");
    expect(screen.queryByLabelText("Vision status details")).toBeNull();
  });
});
