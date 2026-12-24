import { spawn, type ChildProcess } from "node:child_process";
import { bindDialogueWorker } from "./dialogueWorker.js";
import { access } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { app, BrowserWindow, dialog, ipcMain, net, protocol, screen, shell } from "electron";
import { PRODUCTION_CLIENT_URL } from "./clientOrigin.js";
import { productionPaths, resolveClientFile } from "./production.js";
import { safeErrorDetails } from "./safeError.js";
import { encodeEngineArg } from "./engineArg.js";
import {
  buildEngineLaunch,
  generateToken,
  getFreePort,
  waitForEngine,
} from "./engineLaunch.js";
import { IPC_PICK_FOLDER, IPC_PICK_MEDIA, IPC_REVEAL, MEDIA_EXTENSIONS, isRevealablePath, isTrustedSender, sanitizeTitle } from "./ipc.js";

const production = app.isPackaged || app.commandLine.hasSwitch("ve-production");
const paths = production ? productionPaths(
  app.getAppPath(), app.getPath("appData"), app.getPath("documents"), process.env.VE_ALPHA_PROFILE_DIR,
) : undefined;
const CLIENT_URL = production ? PRODUCTION_CLIENT_URL : process.env.VE_CLIENT_URL ?? "http://127.0.0.1:5173";
const mediaToolsDir = app.isPackaged ? path.join(process.resourcesPath, "media-tools") : undefined;

if (paths) {
  app.setPath("userData", paths.profileDir);
  protocol.registerSchemesAsPrivileged([{
    scheme: "ve-app",
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
  }]);
}
let engine: ChildProcess | undefined;

function stopEngine() {
  if (engine && !engine.killed) engine.kill();
  engine = undefined;
}

async function startEngine() {
  if (mediaToolsDir) {
    await Promise.all(["ffmpeg.exe", "ffprobe.exe"].map((file) => access(path.join(mediaToolsDir, file))));
  }
  const port = await getFreePort();
  const token = generateToken();
  const launch = buildEngineLaunch({
    engineDir: paths?.engineDir ?? path.resolve(__dirname, "..", "..", "engine"),
    execPath: process.execPath,
    port,
    token,
    clientUrl: CLIENT_URL,
    baseEnv: process.env,
    production: paths && { ...paths, mediaToolsDir },
  });
  engine = spawn(launch.command, launch.args, {
    cwd: launch.cwd,
    env: launch.env,
    // stdin stays open so the engine can detect this process dying (see engine parentWatch).
    stdio: ["pipe", "inherit", "inherit", "ipc"],
    serialization: "advanced",
    windowsHide: true,
  });
  bindDialogueWorker(engine, path.join(__dirname, "dialogue.html"), path.join(__dirname, "dialogue.cjs"), true);
  engine.once("error", (error) => {
    dialog.showErrorBox("Could not start engine", error.message);
    app.quit();
  });
  engine.once("exit", (code) => {
    if (!app.isReady() || BrowserWindow.getAllWindows().length === 0) return;
    if (code !== 0 && code !== null) dialog.showErrorBox("Engine stopped", `The engine exited with code ${code}.`);
  });
  const info = { url: `http://127.0.0.1:${port}`, token };
  await waitForEngine(info);
  return info;
}

ipcMain.handle(IPC_PICK_FOLDER, async (event, title: unknown) => {
  if (!isTrustedSender(event.senderFrame?.url, CLIENT_URL)) return null;
  const win = BrowserWindow.fromWebContents(event.sender);
  const options = {
    title: sanitizeTitle(title, "Choose a folder"),
    properties: ["openDirectory", "createDirectory"] as ("openDirectory" | "createDirectory")[],
  };
  const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
  return result.canceled ? null : (result.filePaths[0] ?? null);
});

ipcMain.handle(IPC_PICK_MEDIA, async (event, title: unknown) => {
  if (!isTrustedSender(event.senderFrame?.url, CLIENT_URL)) return [];
  const win = BrowserWindow.fromWebContents(event.sender);
  const options = {
    title: sanitizeTitle(title, "Import media"),
    properties: ["openFile", "multiSelections"] as ("openFile" | "multiSelections")[],
    filters: [{ name: "Video and audio", extensions: MEDIA_EXTENSIONS }, { name: "All files", extensions: ["*"] }],
  };
  const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
  return result.canceled ? [] : result.filePaths;
});

ipcMain.handle(IPC_REVEAL, (event, file: unknown) => {
  if (!isTrustedSender(event.senderFrame?.url, CLIENT_URL) || !isRevealablePath(file)) return;
  shell.showItemInFolder(file);
});

async function createWindow() {
  const info = await startEngine();
  const work = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const width = Math.min(work.width, Math.max(1440, Math.round(work.width * 0.9)));
  const height = Math.min(work.height, Math.max(900, Math.round(work.height * 0.9)));
  const win = new BrowserWindow({
    width, height,
    x: work.x + Math.floor((work.width - width) / 2),
    y: work.y + Math.floor((work.height - height) / 2),
    minWidth: Math.min(width, 960),
    minHeight: Math.min(height, 620),
    backgroundColor: "#14161a",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      additionalArguments: [encodeEngineArg(info)],
    },
  });
  // Keep the app on the client origin; open everything else in the system browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (!isTrustedSender(url, CLIENT_URL)) event.preventDefault();
  });
  win.once("closed", () => app.quit());
  await win.loadURL(CLIENT_URL);
}

app.whenReady().then(async () => {
  try {
    if (paths) {
      protocol.handle("ve-app", async (request) => {
        if (request.method !== "GET" && request.method !== "HEAD") {
          return new Response("Method not allowed.", { status: 405 });
        }
        const file = resolveClientFile(paths.clientDir, request.url);
        if (!file) return new Response("Not found.", { status: 404 });
        try {
          return await net.fetch(pathToFileURL(file).href, { method: request.method });
        } catch (error) {
          console.error("Could not load client resource:", safeErrorDetails(error));
          return new Response("Could not load client resource.", { status: 500 });
        }
      });
    }
    await createWindow();
  } catch (error) {
    dialog.showErrorBox("Could not start", error instanceof Error ? error.message : String(error));
    app.quit();
  }
});

app.on("window-all-closed", () => app.quit());
app.on("before-quit", stopEngine);
process.on("exit", stopEngine);
