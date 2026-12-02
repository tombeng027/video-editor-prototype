import { cp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, URL } from "node:url";

const desktop = fileURLToPath(new URL(".", import.meta.url));

export default {
  packagerConfig: {
    name: "VideoEditorAlpha",
    executableName: "VideoEditorAlpha",
    asar: false,
    prune: false,
    // Forge's default excludes /out/, which is this stage's compiled entry.
    ignore: [],
    extraResource: [path.join(desktop, "out", "media-tools")],
  },
  makers: [{ name: "@electron-forge/maker-zip", platforms: ["win32"] }],
  publishers: [],
  hooks: {
    postPackage: async (_config, { outputPaths }) => {
      for (const output of outputPaths) {
        await cp(path.join(desktop, "dist", "LOCAL-PREVIEW.txt"), path.join(output, "READ-ME-FIRST.txt"));
      }
    },
    packageAfterCopy: async (_config, buildPath) => {
      const file = path.join(buildPath, "package.json");
      const runtime = JSON.parse(await readFile(file, "utf8"));
      delete runtime.config;
      delete runtime.devDependencies;
      await writeFile(file, JSON.stringify(runtime, null, 2) + "\n");
    },
  },
};
