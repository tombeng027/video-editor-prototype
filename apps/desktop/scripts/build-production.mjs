import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, URL } from "node:url";
import { parseArgs } from "node:util";
import { build } from "esbuild";
import { buildDialogue } from "./build-dialogue.mjs";
import { collectApplicationNotices, esbuildEvidence } from "./application-notices.mjs";

const desktopDir = fileURLToPath(new URL("..", import.meta.url));
const root = path.resolve(desktopDir, "..", "..");
const { values } = parseArgs({ options: {
  "output-dir": { type: "string" },
  "client-dir": { type: "string" },
} });
for (const value of Object.values(values)) {
  if (!path.isAbsolute(value)) throw new Error("Isolated build paths must be absolute.");
}
const output = values["output-dir"] ?? path.join(desktopDir, "dist");
const metadata = JSON.parse(await readFile(path.join(desktopDir, "package.json"), "utf8"));

// Only generated staging files live here; never point this at a profile or project.
if (values["output-dir"]) {
  // An isolated analysis build must never erase an existing directory.
  await mkdir(output);
} else {
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
}
await cp(values["client-dir"] ?? path.join(root, "apps", "client", "dist"),
  path.join(output, "client"), { recursive: true });
const desktop = await build({
  entryPoints: [path.join(desktopDir, "src", "main.ts"), path.join(desktopDir, "src", "preload.ts")],
  bundle: true,
  platform: "node",
  format: "cjs",
  external: ["electron"],
  outdir: path.join(output, "out"),
  outExtension: { ".js": ".cjs" },
  metafile: true,
});
const engine = await build({
  entryPoints: [path.join(root, "apps", "engine", "src", "main.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  // Bundled CommonJS dependencies still need Node built-ins in the ESM entry.
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
  outfile: path.join(output, "engine", "main.mjs"),
  metafile: true,
});
const dialogue = await buildDialogue(path.join(output, "out"));
Object.assign(desktop.metafile.inputs, dialogue.metafile.inputs);
Object.assign(desktop.metafile.outputs, dialogue.metafile.outputs);
await collectApplicationNotices({
  root, output,
  builds: [
    { name: "desktop", evidence: await esbuildEvidence(root, desktop.metafile) },
    { name: "engine", evidence: await esbuildEvidence(root, engine.metafile) },
    { name: "client", evidence: JSON.parse(await readFile(path.join(output, "client", "bundle-inputs.json"), "utf8")) },
  ],
});
await writeFile(path.join(output, "package.json"), JSON.stringify({
  name: "video-editor-alpha",
  version: metadata.version,
  private: true,
  main: "out/main.cjs",
}, null, 2) + "\n");
