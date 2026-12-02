import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const repository = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig({
  plugins: [
    react(),
    {
      name: "application-input-evidence",
      async writeBundle(options, bundle) {
        if (!options.dir) throw new Error("Application input evidence requires an output directory.");
        const ids = new Set<string>();
        const outputs = [];
        for (const [file, output] of Object.entries(bundle)) {
          if (output.type === "chunk") {
            for (const id of Object.keys(output.modules)) ids.add(id);
          }
          outputs.push({
            file,
            sha256: createHash("sha256")
              .update(await readFile(path.join(options.dir, file))).digest("hex"),
          });
        }
        const inputs = await Promise.all([...ids].sort().map(async (id) => {
          if (id.startsWith("\0")) return { virtual: id };
          const file = id.replace(/\?.*$/, "");
          return {
            file: path.relative(repository, file).split(path.sep).join("/"),
            sha256: createHash("sha256").update(await readFile(file)).digest("hex"),
          };
        }));
        await writeFile(path.join(options.dir, "bundle-inputs.json"),
          JSON.stringify({ format: 1, inputs, outputs }, null, 2) + "\n");
      },
    },
  ],
  server: { port: 5173, strictPort: true, host: "127.0.0.1" },
});
