import { execFile } from "node:child_process";
import type { ComponentStatus } from "@ve/schema";
import type { EngineConfig } from "./config.js";

export type Probes = {
  ffprobe: (config: EngineConfig) => Promise<ComponentStatus>;
  ffmpeg: (config: EngineConfig) => Promise<ComponentStatus>;
  ollama: (config: EngineConfig) => Promise<ComponentStatus>;
  vision: (config: EngineConfig) => Promise<ComponentStatus>;
};

const TIMEOUT_MS = 1500;

async function probeHttp(
  name: "ollama" | "vision",
  url: string,
  hint: string,
): Promise<ComponentStatus> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return { name, status: "unavailable", detail: `HTTP ${res.status}`, hint };
    return { name, status: "ok" };
  } catch {
    return { name, status: "unavailable", detail: "Not reachable", hint };
  }
}

function checkTool(name: "ffmpeg" | "ffprobe", binary: string): Promise<ComponentStatus> {
  return new Promise(resolve => {
    execFile(binary, ["-version"], { timeout: TIMEOUT_MS * 2 }, (error, stdout) => {
      if (error || !stdout.toLowerCase().startsWith(name + " version")) {
        resolve({ name, status: "unavailable", detail: name + " could not be verified",
          hint: "Install both FFmpeg tools or check " + name.toUpperCase() + "_PATH, then restart." });
      } else {
        resolve({ name, status: "ok", detail: stdout.split("\n")[0]?.trim() });
      }
    });
  });
}

export const defaultProbes: Probes = {
  ffmpeg: config => checkTool("ffmpeg", config.ffmpegPath),
  ffprobe: config => checkTool("ffprobe", config.ffprobePath),
  ollama: (config) =>
    probeHttp("ollama", `${config.ollamaUrl}/api/tags`, "Start Ollama and pull the model (see docs)."),
  vision: (config) =>
    probeHttp("vision", `${config.visionUrl}/health`, "Visual analysis is planned. No setup is needed."),
};
