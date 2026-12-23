import { build } from "esbuild";
import { copyFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, URL } from "node:url";

const desktop = fileURLToPath(new URL("../", import.meta.url));
export async function buildDialogue(out) {
  const result = await build({ entryPoints: [path.join(desktop, "scripts/dialogue/live.mjs")],
    bundle: true, platform: "browser", format: "cjs", external: ["electron"], metafile: true,
    outfile: path.join(out, "dialogue.cjs") });
  await copyFile(path.join(desktop, "../client/src/styles.css"), path.join(out, "dialogue.css"));
  await writeFile(path.join(out, "dialogue.html"), `<!doctype html><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'">
    <link rel="stylesheet" href="dialogue.css"><body></body>`);
  return result;
}
