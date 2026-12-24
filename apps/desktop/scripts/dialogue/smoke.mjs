import { execFileSync } from "node:child_process";
import { copyFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import electron from "electron";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = await mkdtemp(path.join(os.tmpdir(), "ve-dialogue-smoke-"));
try {
  for (const name of ["host", "engine", "preload"]) {
    await build({
      entryPoints: [path.join(here, (process.argv.includes("--delivery") ? ({ engine: "delivery", preload: "live" }[name] ?? name) : name) + ".mjs")], bundle: true,
      platform: name === "preload" ? "browser" : "node", format: "cjs",
      external: ["electron"], outfile: path.join(root, name + ".cjs"),
    });
  }
  await copyFile(path.resolve(here, "../../../client/src/styles.css"), path.join(root, "preview.css"));
  await writeFile(path.join(root, "page.html"), `<!doctype html><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'">
    <link rel="stylesheet" href="preview.css"><body></body>`);
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const extra = process.argv.filter(arg => arg === "--delivery" || arg === "--stream" || arg === "--conversion");
  execFileSync(electron, [path.join(root, "host.cjs"), "--user-data-dir=" + path.join(root, "profile"), ...extra], {
    cwd: root, env, windowsHide: true, stdio: "inherit", timeout: 95000,
  });
} finally {
  await rm(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
}
