import { cp, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";
import { api } from "@electron-forge/core";
import { prepareMediaTools, sha256 } from "./media-tools.mjs";
import { verifyApplicationNotices } from "./application-notices.mjs";

if (process.platform !== "win32" || process.arch !== "x64") {
  throw new Error("This local-preview packaging command currently requires Windows x64.");
}
const desktop = fileURLToPath(new URL("..", import.meta.url));
const root = path.resolve(desktop, "..", "..");
const stage = path.join(desktop, "dist");
const output = path.join(desktop, "out");
const metadata = JSON.parse(await readFile(path.join(stage, "package.json"), "utf8"));
await verifyApplicationNotices(stage);
const electron = JSON.parse(await readFile(path.join(desktop, "node_modules", "electron", "package.json"), "utf8"));
await prepareMediaTools(output);

await cp(path.join(root, "LICENSE"), path.join(stage, "LICENSE"));
await cp(path.join(desktop, "LOCAL-PREVIEW.txt"), path.join(stage, "LOCAL-PREVIEW.txt"));
// The stage is fully bundled: no runtime module crawl or pnpm hoisting is needed.
await mkdir(path.join(stage, "node_modules"), { recursive: true });
metadata.devDependencies = { electron: electron.version };
metadata.description = "Local Windows video editor alpha preview";
metadata.license = "Apache-2.0";
metadata.config = { forge: "../forge.config.mjs" };
await writeFile(path.join(stage, "package.json"), JSON.stringify(metadata, null, 2) + "\n");
const results = await api.make({
  dir: stage, platform: "win32", arch: "x64", outDir: path.join(output, "forge"), interactive: true,
});
const artifacts = results.flatMap((result) => result.artifacts);
if (artifacts.length !== 1 || !artifacts[0].endsWith(".zip")) {
  throw new Error("Forge did not return exactly one Windows ZIP.");
}
const zip = path.join(path.dirname(artifacts[0]), `VideoEditorAlpha-${metadata.version}-local-preview-win32-x64.zip`);
await rename(artifacts[0], zip);
await writeFile(zip + ".sha256", `${await sha256(zip)}  ${path.basename(zip)}\n`);
process.stdout.write(`Local preview only; distribution gates remain open:\n${zip}\n`);
