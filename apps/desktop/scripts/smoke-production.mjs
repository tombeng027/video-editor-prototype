import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rename, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, URL } from "node:url";
import electron from "electron";

const desktopDir = fileURLToPath(new URL("..", import.meta.url));
const root = await mkdtemp(path.join(os.tmpdir(), "ve-production-smoke-"));
const stage = path.join(root, "app");
const profile = path.join(root, "profile");
const receipt = path.join(root, "result.json");
const harness = path.join(desktopDir, "scripts", "smoke-production-app.mjs");

async function launch(phase, appDir) {
  await rm(receipt, { force: true });
  const env = { ...process.env, VE_ALPHA_PROFILE_DIR: profile };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(electron, [harness, appDir, root, phase, "--ve-production"], {
    env,
    stdio: "inherit",
    windowsHide: true,
  });
  await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => code === 0 ? resolve() : reject(new Error(`Production smoke ${phase} exited ${code}.`)));
  });
  const result = JSON.parse(await readFile(receipt, "utf8"));
  // The app must stop its own engine, not merely close its renderer.
  for (let i = 0; i < 50; i++) {
    try { process.kill(result.enginePid, 0); }
    catch (error) {
      if (error.code === "ESRCH") return result;
      throw error;
    }
    await delay(100);
  }
  throw new Error("The smoke engine survived app shutdown.");
}

try {
  await cp(path.join(desktopDir, "dist"), stage, { recursive: true });
  await mkdir(path.join(root, "documents"));
  execFileSync(process.env.FFMPEG_PATH || "ffmpeg", [
    "-v", "error", "-f", "lavfi", "-i", "color=c=blue:s=160x90:r=30:d=1",
    "-f", "lavfi", "-i", "sine=frequency=440:duration=1",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", path.join(root, "source.mp4"),
  ], { windowsHide: true });
  const first = await launch("first", stage);
  const movedStage = path.join(root, "moved-app");
  await rename(stage, movedStage);
  const second = await launch("second", movedStage);
  assert.equal(first.reportId, second.reportId);
  process.stdout.write("PASS: built UI outside checkout, native bridge, authenticated CORS/media, saved project/report, restart/relocation persistence and owned engine shutdown.\n");
} finally {
  await rm(root, { recursive: true, force: true });
}
