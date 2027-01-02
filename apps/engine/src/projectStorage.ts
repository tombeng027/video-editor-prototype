import { access, constants, mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";

const preference = z.object({ folder: z.string().min(1).refine(value => path.isAbsolute(value)).nullable() }).strict();

export function registerProjectStorage(app: FastifyInstance, projectsDir: string, dataDir: string) {
  // A launcher or test override must not read or overwrite another root's preference.
  const scope = createHash("sha256").update(path.resolve(projectsDir)).digest("hex").slice(0, 24);
  const file = path.join(dataDir, "project-storage-" + scope + ".json");
  const failure = (reply: FastifyReply, message: string) =>
    reply.code(422).send({ error: { code: "PROJECT_LOCATION_UNAVAILABLE", message } });

  async function validate(custom: string | null) {
    const folder = custom ?? projectsDir;
    // Never recreate a missing custom folder on a disconnected or remapped drive.
    if (!custom) await mkdir(folder, { recursive: true });
    if (!(await stat(folder)).isDirectory()) throw new Error("Expected a folder");
    await access(folder, constants.W_OK);
    return { folder };
  }

  app.get("/projects/default-folder", async (_, reply) => {
    try {
      const saved = await readFile(file, "utf8").catch(error => {
        if (error.code === "ENOENT") return null;
        throw error;
      });
      return await validate(saved === null ? null : preference.parse(JSON.parse(saved)).folder);
    } catch {
      return failure(reply, "Check the drive and folder permissions. Choose a writable folder in Location or Settings → Storage.");
    }
  });

  app.post("/projects/default-folder", async (req, reply) => {
    const parsed = preference.safeParse(req.body);
    if (!parsed.success) return failure(reply, "Select an existing folder using Browse.");
    const temp = file + "." + randomUUID() + ".tmp";
    try {
      const result = await validate(parsed.data.folder);
      await mkdir(dataDir, { recursive: true });
      await writeFile(temp, JSON.stringify(parsed.data), { flag: "wx" });
      await rename(temp, file);
      return result;
    } catch {
      await rm(temp, { force: true }).catch(() => {});
      return failure(reply, "Could not save the location. Check drive availability and write permissions. Your previous setting was kept.");
    }
  });
}
