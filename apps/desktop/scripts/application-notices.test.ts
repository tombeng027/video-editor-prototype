import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { licenseFiles, supplementalNotice, verifyApplicationNotices } from "./application-notices.mjs";

const directories: string[] = [];
const digest = (text: string) => createHash("sha256").update(text).digest("hex");

async function fixture() {
  const directory = await mkdtemp(path.join(os.tmpdir(), "ve-notices-"));
  directories.push(directory);
  return directory;
}

afterEach(async () => {
  for (const directory of directories.splice(0)) await rm(directory, { recursive: true, force: true });
});

it("collects full upstream and third-party legal files, including nested notices", async () => {
  const directory = await fixture();
  await mkdir(path.join(directory, "licenses"));
  for (const file of ["LICENSE", "THIRD-PARTY-LICENSE", "NOTICE.md", "README.md", "index.js", "licenses/Feather.txt"]) {
    await writeFile(path.join(directory, file), file);
  }
  expect((await licenseFiles(directory)).map((file: string) => file.split(path.sep).join("/")).sort())
    .toEqual(["LICENSE", "NOTICE.md", "THIRD-PARTY-LICENSE", "licenses/Feather.txt"].sort());
});

async function noticeStage() {
  const directory = await fixture();
  const builds = [];
  for (const [name, folder] of [["client", "client"], ["desktop", "out"], ["engine", "engine"]]) {
    await mkdir(path.join(directory, folder));
    await writeFile(path.join(directory, folder, "main.js"), name);
    builds.push({ name, evidence: { outputs: [{ file: "main.js", sha256: digest(name) }] } });
  }
  const evidence = {
    format: 1, status: "texts-collected-review-required", missing: [] as string[],
    noticeSha256: digest("Original notices"), builds,
  };
  await writeFile(path.join(directory, "THIRD-PARTY-NOTICES.txt"), "Original notices");
  const save = () => writeFile(path.join(directory, "APPLICATION-INPUTS.json"), JSON.stringify(evidence));
  await save();
  return { directory, evidence, save };
}

it("requires complete texts before packaging, without treating README evidence as a license", async () => {
  const { directory, evidence, save } = await noticeStage();
  evidence.missing.push("abstract-logging@2.0.1");
  await save();
  await expect(verifyApplicationNotices(directory)).rejects.toThrow("incomplete");
});

it("accepts matching evidence but rejects changed output or notice bytes", async () => {
  const { directory } = await noticeStage();
  await expect(verifyApplicationNotices(directory)).resolves.toBeUndefined();
  await writeFile(path.join(directory, "client", "main.js"), "changed");
  await expect(verifyApplicationNotices(directory)).rejects.toThrow("Stale output evidence");
  await writeFile(path.join(directory, "client", "main.js"), "client");
  await writeFile(path.join(directory, "THIRD-PARTY-NOTICES.txt"), "truncated");
  await expect(verifyApplicationNotices(directory)).rejects.toThrow("notice text does not match");
});

it("rejects incomplete component evidence and output paths outside staging", async () => {
  const { directory, evidence, save } = await noticeStage();
  const engine = evidence.builds.pop();
  await save();
  await expect(verifyApplicationNotices(directory)).rejects.toThrow("must cover");
  evidence.builds.push(engine!);
  evidence.builds[0]!.evidence.outputs[0]!.file = "../outside.js";
  await save();
  await expect(verifyApplicationNotices(directory)).rejects.toThrow("escapes staging");
});

async function supplementalFixture() {
  const root = await fixture();
  const repository = fileURLToPath(new URL("../../..", import.meta.url));
  const relative = path.join("apps", "desktop", "notices", "abstract-logging-2.0.1.json");
  const snapshotFile = path.join(root, relative);
  const snapshot = JSON.parse(await readFile(path.join(repository, relative), "utf8"));
  await mkdir(path.dirname(snapshotFile), { recursive: true });
  await writeFile(snapshotFile, JSON.stringify(snapshot));
  const requireEngine = createRequire(path.join(repository, "apps", "engine", "package.json"));
  const requireFastify = createRequire(requireEngine.resolve("fastify"));
  const installed = path.dirname(requireFastify.resolve("abstract-logging"));
  await writeFile(path.join(root, "Readme.md"), await readFile(path.join(installed, "Readme.md")));
  const manifest = { name: "abstract-logging", version: "2.0.1", license: "MIT" };
  return { root, manifest, snapshot, snapshotFile };
}

it("uses the captured author-linked text only for its matching version and README", async () => {
  const { root, manifest, snapshot } = await supplementalFixture();
  const notice = await supplementalNotice(root, root, manifest);
  expect(notice.text).toBe(snapshot.text);
  expect(notice.evidence.provenance.maintainerConfirmation.status).toBe("pending-not-requested");
  await expect(supplementalNotice(root, root, { ...manifest, version: "2.0.2" })).resolves.toBeNull();
  await writeFile(path.join(root, "Readme.md"), "changed");
  await expect(supplementalNotice(root, root, manifest)).rejects.toThrow("does not match the installed");
});

it("rejects altered supplemental text rather than silently accepting it", async () => {
  const { root, manifest, snapshot, snapshotFile } = await supplementalFixture();
  await writeFile(snapshotFile, JSON.stringify({ ...snapshot, text: snapshot.text + "\n" }));
  await expect(supplementalNotice(root, root, manifest)).rejects.toThrow("captured hash");
});
