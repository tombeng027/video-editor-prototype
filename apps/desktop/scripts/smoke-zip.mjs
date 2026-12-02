import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { access, mkdtemp, readFile, rename, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { setTimeout, clearTimeout } from "node:timers";
import { fileURLToPath, URL } from "node:url";
import { sha256 } from "./media-tools.mjs";

const { fetch, AbortSignal, WebSocket } = globalThis;
const desktop = fileURLToPath(new URL("..", import.meta.url));
const metadata = JSON.parse(await readFile(path.join(desktop, "package.json"), "utf8"));
const zip = process.argv[2] ?? path.join(desktop, "out", "forge", "make", "zip", "win32", "x64",
  `VideoEditorAlpha-${metadata.version}-local-preview-win32-x64.zip`);
assert.equal(await sha256(zip), (await readFile(zip + ".sha256", "utf8")).split(" ")[0]);
const root = await mkdtemp(path.join(os.tmpdir(), "ve-zip-smoke-"));
let extracted = path.join(root, "extracted");

async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", () => reject(new Error("Could not connect to test DevTools.")), { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    const call = pending.get(message.id);
    if (!call) return;
    pending.delete(message.id);
    if (message.error) call.reject(new Error(message.error.message));
    else call.resolve(message.result);
  });
  ws.addEventListener("close", () => {
    for (const call of pending.values()) call.reject(new Error("Test DevTools disconnected."));
    pending.clear();
  });
  return {
    command: (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Test DevTools timed out: ${method}`));
      }, 60000);
      pending.set(id, {
        resolve: (value) => { clearTimeout(timer); resolve(value); },
        reject: (error) => { clearTimeout(timer); reject(error); },
      });
      ws.send(JSON.stringify({ id, method, params }));
    }),
    close: () => ws.close(),
  };
}

async function exercise({ phase, folder, source }) {
  const { document, crypto, HTMLInputElement, HTMLTextAreaElement, Event, localStorage, veDesktop } = globalThis;
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const wait = async (test) => {
    for (let i = 0; i < 100; i++) {
      if (test()) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error("Packaged UI did not become ready.");
  };
  const button = (text) => [...document.querySelectorAll("button")].find((item) => item.textContent === text);
  await wait(() => button("Help"));
  check(document.styleSheets.length > 0 && globalThis.isSecureContext, "Built resources or secure origin missing.");
  const engine = veDesktop.engine;
  const api = async (route, body) => {
    const response = await globalThis.fetch(engine.url + route, {
      method: body ? "POST" : "GET",
      headers: { "x-engine-token": engine.token, ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await response.json();
    check(response.ok, `${route} failed: ${response.status} ${JSON.stringify(data)}`);
    return data;
  };
  const health = await api("/health");
  check(health.components.find((component) => component.name === "ffmpeg")?.status === "ok",
    "Bundled media tools were not healthy with system tool paths removed.");
  check((await globalThis.fetch(engine.url + "/health")).status === 401, "Token rejection failed.");
  button("Help").click();
  await wait(() => document.querySelector('[role="tab"]'));
  [...document.querySelectorAll('[role="tab"]')].find((item) => item.textContent === "Report a problem").click();
  await wait(() => button("Save report locally"));
  const key = "ve.manual-problem-reports.v1";
  if (phase === "first") {
    check(localStorage.getItem(key) === null, "Isolated profile inherited manual reports.");
    const fields = document.querySelectorAll(".problem-report-panel form input, .problem-report-panel form textarea");
    for (const field of fields) {
      const prototype = field.tagName === "INPUT" ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, "value").set.call(field, "Synthetic ZIP smoke");
      field.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    button("Save report locally").click();
    await wait(() => localStorage.getItem(key));
    await api("/project/create", { folder, name: "ZIP smoke", fps: { num: 30, den: 1 }, width: 160, height: 90 });
    const imported = await api("/project/import", { paths: [source], mode: "reference" });
    check(imported.project.assets.length === 1, "Import did not retain the synthetic video.");
    const asset = imported.project.assets[0];
    const video = document.createElement("video");
    video.muted = true;
    video.src = `${engine.url}/media/${asset.id}/source?token=${encodeURIComponent(engine.token)}`;
    document.body.append(video);
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(new Error("Packaged media decoding failed."));
    });
    check(video.videoWidth === 160 && video.videoHeight === 90, "Unexpected decoded media dimensions.");
    await video.play();
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
    await api("/project/commands", { commands: [
      { type: "AddTrack", track: { id: "smoke-track", kind: "video", order: 0, muted: false, locked: false, clips: [] } },
      { type: "AddClip", trackId: "smoke-track", clip: {
        id: "smoke-clip", assetId: asset.id, timelineStart: 0, sourceIn: 0, sourceOut: 30, speed: 1, audioLinked: true,
      } },
    ] });
    await api("/project/export", { attemptId: crypto.randomUUID() });
    let state;
    for (let i = 0; i < 200; i++) {
      state = await api("/project/export");
      if (state.state !== "running") break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    check(state.state === "done", `Packaged export did not finish: ${JSON.stringify(state)}`);
    const reportId = JSON.parse(localStorage.getItem(key))[0].reportId;
    return { reportId, engineUrl: engine.url, outputPath: state.outputPath };
  }
  const opened = await api("/project/open", { folder });
  check(opened.project.tracks.some((track) => track.clips.some((clip) => clip.id === "smoke-clip")), "Saved edit did not reopen.");
  check(document.body.textContent.includes("View report: Synthetic ZIP smoke"), "Saved report is missing from Help.");
  return { reportId: JSON.parse(localStorage.getItem(key))[0].reportId, engineUrl: engine.url };
}

async function launch(phase) {
  const env = { ...process.env, VE_ALPHA_PROFILE_DIR: path.join(root, "profile"),
    FFMPEG_PATH: "missing-system-ffmpeg", FFPROBE_PATH: "missing-system-ffprobe",
    OLLAMA_URL: "http://127.0.0.1:1", VISION_URL: "http://127.0.0.1:1" };
  for (const key of Object.keys(env)) {
    if (key.toLowerCase() === "path" || key === "ELECTRON_RUN_AS_NODE") delete env[key];
  }
  env.PATH = path.join(root, "no-system-tools");
  const child = spawn(path.join(extracted, "VideoEditorAlpha.exe"),
    ["--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0"], {
      cwd: extracted, env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
    });
  let log = "";
  let client;
  const exited = once(child, "exit");
  child.stdout.on("data", (chunk) => { log = (log + chunk).slice(-16000); });
  child.stderr.on("data", (chunk) => { log = (log + chunk).slice(-16000); });
  try {
    let target;
    for (let i = 0; i < 200; i++) {
      if (child.exitCode !== null) throw new Error(`Packaged app exited early: ${log}`);
      const browser = log.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+)\/devtools\/browser\//)?.[1];
      if (browser) {
        const pages = await (await fetch(browser.replace("ws:", "http:") + "/json/list",
          { signal: AbortSignal.timeout(1000) })).json();
        target = pages.find((page) => page.url === "ve-app://editor/");
        if (target) break;
      }
      await delay(100);
    }
    if (!target) throw new Error(`Packaged app did not expose its built UI: ${log}`);
    client = await connect(target.webSocketDebuggerUrl);
    let ready = false;
    for (let i = 0; i < 100; i++) {
      const state = await client.command("Runtime.evaluate", {
        expression: 'location.href === "ve-app://editor/" && document.readyState === "complete" && Boolean(document.querySelector(".landing"))',
        returnByValue: true,
      });
      if (state.result?.value === true) { ready = true; break; }
      await delay(50);
    }
    if (!ready) throw new Error("Packaged page did not finish loading before the UI smoke.");
    const ownedPids = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
      `Get-CimInstance Win32_Process -Filter "ParentProcessId = ${child.pid}" | ForEach-Object { $_.ProcessId }`,
    ], { encoding: "utf8", windowsHide: true }).trim().split(/\s+/).map(Number);
    assert(ownedPids.length > 0 && ownedPids.every((pid) => Number.isInteger(pid) && pid > 0));
    const evaluated = await client.command("Runtime.evaluate", {
      expression: `(${exercise.toString()})(${JSON.stringify({
        phase, folder: path.join(root, "project"), source: path.join(root, "source.mp4"),
      })})`, awaitPromise: true, returnByValue: true,
    });
    if (evaluated.exceptionDetails) throw new Error(JSON.stringify(evaluated.exceptionDetails));
    const result = evaluated.result.value;
    await client.command("Runtime.evaluate", { expression: "setTimeout(() => window.close(), 100)" });
    const [code] = await Promise.race([exited, delay(10000).then(() => { throw new Error("Packaged app did not quit."); })]);
    assert.equal(code, 0);
    for (let i = 0; i < 50; i++) {
      const alive = ownedPids.filter((pid) => {
        try { process.kill(pid, 0); return true; }
        catch (error) {
          if (error.code === "ESRCH") return false;
          throw error;
        }
      });
      if (alive.length === 0) break;
      if (i === 49) throw new Error(`Owned packaged child processes survived shutdown: ${alive.join(", ")}`);
      await delay(100);
    }
    await assert.rejects(fetch(result.engineUrl + "/health", { signal: AbortSignal.timeout(1000) }));
    return result;
  } finally {
    client?.close();
    if (child.exitCode === null) {
      child.kill();
      await exited;
    }
  }
}

try {
  const quote = (value) => "'" + value.replaceAll("'", "''") + "'";
  execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
    `$ErrorActionPreference = 'Stop'; Expand-Archive -LiteralPath ${quote(zip)} -DestinationPath ${quote(extracted)}`,
  ], { stdio: "inherit", windowsHide: true });
  await access(path.join(extracted, "LICENSES.chromium.html"));
  await access(path.join(extracted, "READ-ME-FIRST.txt"));
  await access(path.join(extracted, "resources", "app", "LICENSE"));
  const runtime = JSON.parse(await readFile(path.join(extracted, "resources", "app", "package.json"), "utf8"));
  assert.equal(runtime.config, undefined);
  assert.equal(runtime.devDependencies, undefined);
  const tools = path.join(extracted, "resources", "media-tools");
  const provenance = JSON.parse(await readFile(path.join(tools, "provenance.json"), "utf8"));
  for (const name of ["ffmpeg.exe", "ffprobe.exe"]) assert.equal(await sha256(path.join(tools, name)), provenance.files[name]);
  execFileSync(path.join(tools, "ffmpeg.exe"), [
    "-v", "error", "-f", "lavfi", "-i", "color=c=blue:s=160x90:r=30:d=1",
    "-f", "lavfi", "-i", "sine=frequency=440:duration=1",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", path.join(root, "source.mp4"),
  ], { windowsHide: true });
  const first = await launch("first");
  const probe = JSON.parse(execFileSync(path.join(tools, "ffprobe.exe"), [
    "-v", "error", "-show_entries", "stream=codec_name,width,height:format=duration", "-of", "json", first.outputPath,
  ], { encoding: "utf8", windowsHide: true }));
  assert(probe.streams.some((stream) => stream.codec_name === "h264" && stream.width === 160 && stream.height === 90));
  assert(probe.streams.some((stream) => stream.codec_name === "aac"));
  assert(Math.abs(Number(probe.format.duration) - 1) < 0.1);
  const moved = path.join(root, "moved-app");
  for (let i = 0; ; i++) {
    try { await rename(extracted, moved); break; }
    catch (error) {
      if (i === 19 || !["EPERM", "EBUSY"].includes(error.code)) throw error;
      await delay(100);
    }
  }
  extracted = moved;
  const second = await launch("second");
  assert.equal(first.reportId, second.reportId);
  process.stdout.write("PASS: extracted ZIP runtime without system tool paths; bundled import/playback/edit/export; report/project persistence after relocation; owned children exited and idle engine port closed.\n");
} finally {
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
