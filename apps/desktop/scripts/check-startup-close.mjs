// Run with Node after building the development desktop. Each case uses
// a private profile, an isolated engine and a loopback-only client fixture.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import process from "node:process";
import console from "node:console";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { setImmediate } from "node:timers";
import electron from "electron";

if (!process.versions.electron) {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  for (const mode of ["close", "failure"]) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "ube-startup-"));
    try {
      const run = spawnSync(electron, [import.meta.filename, mode, root], {
        env: { ...env, ENGINE_DATA_DIR: path.join(root, "data"), PROJECTS_DIR: path.join(root, "projects") },
        windowsHide: true, encoding: "utf8", timeout: 25000,
      });
      if (run.error || run.status !== 0 || !run.stdout.includes("PASS " + mode)) {
        throw new Error(mode + " failed: " + (run.error || run.status) + "\n" + run.stdout + run.stderr);
      }
      console.log("PASS startup " + mode);
    } finally {
      fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
} else {
  const { app, dialog } = electron;
  const [mode, root] = process.argv.slice(-2);
  app.setPath("userData", root);
  let clientRequested = false;
  let closedDuringLoad = false;
  const errors = [];
  dialog.showErrorBox = (title, detail) => {
    errors.push(title);
    console.log("Startup dialog:", title, detail);
  };
  const server = createServer((request, response) => {
    clientRequested = true;
    if (mode === "failure") return request.socket.destroy();
    if (request.url === "/hold.js") return; // Hold load completion until the window closes.
    response.writeHead(200, { "Content-Type": "text/html" });
    response.end('<title>Ube Studio</title><script src="/hold.js"></script>');
  });
  app.on("browser-window-created", (_, win) => {
    win.hide();
    if (mode !== "close") return;
    win.on("page-title-updated", (_, title) => {
      if (title !== "Ube Studio") return;
      setImmediate(() => {
        if (win.isDestroyed()) return;
        closedDuringLoad = win.webContents.isLoadingMainFrame();
        console.log("Closing while loading:", closedDuringLoad);
        win.close();
      });
    });
  });
  app.on("quit", () => {
    if (mode === "close" ? closedDuringLoad && !errors.length :
      clientRequested && errors.length === 1 && errors[0] === "Could not start") console.log("PASS " + mode);
  });
  server.listen(0, "127.0.0.1", () => {
    process.env.VE_CLIENT_URL = "http://127.0.0.1:" + server.address().port;
    void import("../out/main.cjs");
  });
}
