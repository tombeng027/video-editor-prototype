import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import console from "node:console";
import { setTimeout, clearTimeout } from "node:timers";
import { pathToFileURL } from "node:url";
import { app, dialog } from "electron";

const [stage, root, phase] = process.argv.slice(2);
app.setAppPath(stage);
app.setPath("documents", path.join(root, "documents"));
let pickCount = 0;
let engine;
const spawn = childProcess.spawn;
childProcess.spawn = (...args) => {
  const child = spawn(...args);
  if (args[1]?.includes(path.join(stage, "engine", "main.mjs"))) engine = child;
  return child;
};
function fail(error) {
  console.error(error);
  clearTimeout(timeout);
  if (engine && engine.exitCode === null) {
    engine.stdin.end();
    engine.once("exit", () => app.exit(1));
    setTimeout(() => { engine.kill(); app.exit(1); }, 5000);
  } else app.exit(1);
}
dialog.showOpenDialog = async () => {
  pickCount++;
  return { canceled: true, filePaths: [] };
};
dialog.showErrorBox = (title, message) => {
  fail(new Error(`${title}: ${message}`));
};
const timeout = setTimeout(() => {
  fail(new Error("Production smoke timed out."));
}, 45000);

app.on("browser-window-created", (_event, win) => {
  win.webContents.once("did-finish-load", async () => {
    try {
      assert.equal(win.webContents.getURL(), "ve-app://editor/");
      assert.equal(app.getPath("userData"), process.env.VE_ALPHA_PROFILE_DIR);
      assert.equal(win.webContents.session.storagePath, process.env.VE_ALPHA_PROFILE_DIR);
      const result = await win.webContents.executeJavaScript(`(async () => {
        const check = (condition, message) => { if (!condition) throw new Error(message); };
        const wait = async (test) => {
          for (let i = 0; i < 100; i++) {
            if (test()) return;
            await new Promise(resolve => setTimeout(resolve, 50));
          }
          throw new Error("Timed out waiting for UI.");
        };
        const button = (text) => [...document.querySelectorAll("button")].find(b => b.textContent === text);
        await wait(() => button("Help"));
        check(document.styleSheets.length > 0, "Built CSS did not load.");
        check(window.isSecureContext && typeof crypto.randomUUID === "function", "Secure-context report IDs unavailable.");
        const engine = window.veDesktop.engine;
        const api = async (route, body) => {
          const response = await fetch(engine.url + route, {
            headers: { "x-engine-token": engine.token, ...(body ? { "content-type": "application/json" } : {}) },
            method: body ? "POST" : "GET",
            ...(body ? { body: JSON.stringify(body) } : {}),
          });
          check(response.ok, route + " failed: " + response.status);
          return response.json();
        };
        check((await api("/health")).ok, "Authenticated health failed.");
        const denied = await fetch(engine.url + "/health");
        check(denied.status === 401, "Engine accepted a missing token.");
        check(await window.veDesktop.pickFolder("Smoke cancel") === null, "Folder cancellation bridge failed.");
        check((await window.veDesktop.pickMedia("Smoke cancel")).length === 0, "Media cancellation bridge failed.");
        button("Help").click();
        await wait(() => document.querySelector('[role="tab"]'));
        [...document.querySelectorAll('[role="tab"]')].find(t => t.textContent === "Report a problem").click();
        await wait(() => button("Save report locally"));
        const key = "ve.manual-problem-reports.v1";
        const phase = ${JSON.stringify(phase)};
        if (phase === "first") {
          check(localStorage.getItem(key) === null, "A fresh alpha profile inherited reports.");
          const fields = [...document.querySelectorAll(".problem-report-panel form input, .problem-report-panel form textarea")];
          for (const [i, field] of fields.entries()) {
            const prototype = field.tagName === "INPUT" ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
            Object.getOwnPropertyDescriptor(prototype, "value").set.call(field, "Synthetic smoke report " + i);
            field.dispatchEvent(new Event("input", { bubbles: true }));
            await new Promise(resolve => setTimeout(resolve, 0));
          }
          button("Save report locally").click();
          await wait(() => localStorage.getItem(key));
          localStorage.setItem("ve.developer-tools.v1", "true");
        }
        const reports = JSON.parse(localStorage.getItem(key));
        check(reports.length === 1 && reports[0].reportId, "Manual report did not persist.");
        check(localStorage.getItem("ve.developer-tools.v1") === "true", "Preference did not persist.");
        check(document.body.textContent.includes("View report: Synthetic smoke report 0"), "Saved report is not visible in Help.");
        const folder = ${JSON.stringify(path.join(root, "project"))};
        if (phase === "first") {
          const home = await api("/projects/default-folder");
          check(home.folder === ${JSON.stringify(path.join(app.getPath("documents"), "Ube Studio", "Projects"))},
            "Expected the default project folder under Windows Documents.");
          await api("/project/create", { folder, name: "Production smoke", fps: { num: 30, den: 1 }, width: 160, height: 90 });
          const imported = await api("/project/import", { paths: [${JSON.stringify(path.join(root, "source.mp4"))}], mode: "reference" });
          check(imported.project.assets.length === 1, "Compiled engine import/probe failed.");
          const asset = imported.project.assets[0];
          const video = document.createElement("video");
          video.muted = true;
          video.src = engine.url + "/media/" + asset.id + "/source?token=" + encodeURIComponent(engine.token);
          document.body.append(video);
          await new Promise((resolve, reject) => {
            video.onloadeddata = resolve;
            video.onerror = () => reject(new Error("Built-origin media failed: " + video.error?.message));
          });
          check(video.videoWidth === 160 && video.videoHeight === 90, "Media frame dimensions differ.");
          await video.play();
          video.pause();
          video.removeAttribute("src");
          video.load();
          video.remove();
        } else {
          const opened = await api("/project/open", { folder });
          check(opened.project.assets.length === 1, "Saved project did not reopen.");
        }
        return { reportId: reports[0].reportId, enginePort: new URL(engine.url).port };
      })()`);
      assert.equal(pickCount, 2);
      assert.equal(typeof engine?.pid, "number");
      await writeFile(path.join(root, "result.json"), JSON.stringify({ ...result, enginePid: engine.pid }));
      clearTimeout(timeout);
      win.close();
    } catch (error) {
      fail(error);
    }
  });
});
await import(pathToFileURL(path.join(stage, "out", "main.cjs")).href);
