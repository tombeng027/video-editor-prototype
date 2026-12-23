import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import path from "node:path";
import process from "node:process";
import { clearTimeout, setTimeout } from "node:timers";
import { app, BrowserWindow } from "electron";
import { bindDialogueWorker } from "../../src/dialogueWorker.ts";

const file = name => path.join(process.cwd(), name);
app.on("window-all-closed", () => {});
app.on("browser-window-created", (_, win) => {
  win.webContents.ipc.on("smoke:failure", (_, message) => process.stderr.write(message + "\n"));
});
async function check(mode) {
  const child = fork(file("engine.cjs"), [mode], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }, windowsHide: true, serialization: "advanced",
  });
  const exit = once(child, "exit");
  const close = bindDialogueWorker(child, file("page.html"), file("preload.cjs"), mode === "delivery");
  const timer = setTimeout(() => child.kill(), mode === "stream" || mode === "delivery" ? 70000 : 16000);
  let fault = false;
  if (mode === "delivery") {
    child.on("message", message => {
      if (!fault && message?.kind && BrowserWindow.getAllWindows().length) {
        fault = true;
        BrowserWindow.getAllWindows()[0].destroy();
      }
    });
  }
  const inject = ["loss", "stale", "image-loss"].includes(mode);
  if (inject) {
    let first;
    child.on("message", request => {
      if (!first) {
        first = request.token;
        return;
      }
      const [win] = BrowserWindow.getAllWindows();
      if (!win) return;
      fault = true;
      if (mode !== "stale") win.destroy();
      else child.send({ token: first, boxes: [{ index: 0, width: 950, height: 149 }] });
    });
  }
  try {
    const [code] = await exit;
    assert.equal(code, 0);
    if (inject || mode === "delivery") assert.ok(fault);
    assert.equal(BrowserWindow.getAllWindows().length, 0);
    process.stdout.write("Dialogue " + mode + " passed\n");
  } finally {
    clearTimeout(timer);
    close();
  }
}
app.whenReady().then(async () => {
  const selected = ["stream", "conversion", "delivery"].filter(mode => process.argv.includes("--" + mode));
  const modes = selected.length ? selected : ["ok", "cancel", "loss", "stale", "image-loss", "compose"];
  for (const mode of modes) await check(mode);
  app.exit(0);
}).catch(error => {
  process.stderr.write(String(error) + "\n");
  app.exit(1);
});
