import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import path from "node:path";
import type { EngineInfo } from "./engineArg.js";
import { clientOrigin } from "./clientOrigin.js";
export { clientOrigin } from "./clientOrigin.js";

export function generateToken(): string {
  return randomBytes(32).toString("hex");
}

export function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => {
        if (address && typeof address === "object") resolve(address.port);
        else reject(new Error("Could not determine a free port."));
      });
    });
  });
}

export function buildEngineLaunch(opts: {
  engineDir: string;
  execPath: string;
  port: number;
  token: string;
  clientUrl: string;
  baseEnv: NodeJS.ProcessEnv;
  production?: { dataDir: string; projectsDir: string; mediaToolsDir?: string };
}) {
  return {
    command: opts.execPath,
    args: opts.production
      ? [path.join(opts.engineDir, "main.mjs")]
      : ["--import", "tsx", path.join(opts.engineDir, "src", "main.ts")],
    cwd: opts.engineDir,
    env: {
      ...opts.baseEnv,
      ELECTRON_RUN_AS_NODE: "1",
      ENGINE_PORT: String(opts.port),
      ENGINE_TOKEN: opts.token,
      ENGINE_EXIT_WHEN_PARENT_GONE: "1",
      ENGINE_ALLOWED_ORIGINS: clientOrigin(opts.clientUrl),
      VE_EXPERIMENTAL_SEGMENTS: opts.production ? "0" : "1",
      VE_EXPERIMENTAL_COMPLEMENTARY: opts.production ? "0" : "1",
      ...(opts.production && {
        ENGINE_DATA_DIR: opts.production.dataDir,
        PROJECTS_DIR: opts.production.projectsDir,
        ...(opts.production.mediaToolsDir && {
          FFMPEG_PATH: path.join(opts.production.mediaToolsDir, "ffmpeg.exe"),
          FFPROBE_PATH: path.join(opts.production.mediaToolsDir, "ffprobe.exe"),
        }),
      }),
    },
  };
}

export async function waitForEngine(info: EngineInfo, timeoutMs = 20000, fetchImpl: typeof fetch = fetch) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetchImpl(`${info.url}/health`, {
        headers: { "x-engine-token": info.token },
        signal: AbortSignal.timeout(1000),
      });
      if (res.ok) return;
    } catch {
      // engine not up yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("The engine did not start in time.");
}
