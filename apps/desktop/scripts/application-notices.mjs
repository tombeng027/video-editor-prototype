import { createHash } from "node:crypto";
import { readFile, readdir, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import process from "node:process";

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const portable = (file) => file.split(path.sep).join("/");

async function manifestAt(directory) {
  try {
    return JSON.parse((await readFile(path.join(directory, "package.json"), "utf8")).replace(/^\uFEFF/, ""));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

async function packageFor(file) {
  let directory = path.dirname(file);
  while (true) {
    const manifest = await manifestAt(directory);
    if (manifest?.name && manifest.version) return { directory, manifest };
    const parent = path.dirname(directory);
    if (parent === directory) throw new Error(`No owning package for ${file}`);
    directory = parent;
  }
}

export async function esbuildEvidence(root, metafile) {
  return {
    format: 1,
    inputs: await Promise.all(Object.keys(metafile.inputs).sort().map(async (input) => {
      if (input.startsWith("<")) return { virtual: input };
      const file = path.resolve(input);
      return { file: portable(path.relative(root, file)), sha256: hash(await readFile(file)) };
    })),
    outputs: await Promise.all(Object.keys(metafile.outputs).sort().map(async (output) => ({
      file: path.basename(output), sha256: hash(await readFile(output)),
      imports: metafile.outputs[output].imports,
    }))),
  };
}

export async function licenseFiles(directory) {
  const found = [];
  for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isFile() && /^(licen[cs]e|copying|notice|copyright|third[._-]party[._-](licen[cs]es?|notices?))([._-]|$)/i.test(entry.name)) {
      found.push(entry.name);
    } else if (entry.isDirectory() && /^(licen[cs]es|notices)$/i.test(entry.name)) {
      for (const child of await licenseTree(path.join(directory, entry.name))) {
        found.push(path.join(entry.name, child));
      }
    }
  }
  return found;
}

async function licenseTree(directory) {
  const found = [];
  for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isFile()) found.push(entry.name);
    else if (entry.isDirectory()) {
      for (const child of await licenseTree(path.join(directory, entry.name))) found.push(path.join(entry.name, child));
    }
  }
  return found;
}

export async function supplementalNotice(root, directory, manifest) {
  if (manifest.name !== "abstract-logging" || manifest.version !== "2.0.1") return null;
  const file = path.join(root, "apps", "desktop", "notices", "abstract-logging-2.0.1.json");
  const bytes = await readFile(file);
  const { text, ...provenance } = JSON.parse(bytes.toString("utf8"));
  if (provenance.package !== manifest.name || provenance.version !== manifest.version ||
      provenance.declaredLicense !== manifest.license ||
      hash(await readFile(path.join(directory, "Readme.md"))) !== provenance.packageReadmeSha256) {
    throw new Error("Supplemental abstract-logging notice does not match the installed package/README.");
  }
  if (typeof text !== "string" || hash(text) !== provenance.textSha256) {
    throw new Error("Supplemental abstract-logging license text does not match its captured hash.");
  }
  return {
    text,
    evidence: {
      file: portable(path.relative(root, file)), contentField: "text",
      sha256: hash(text), snapshotSha256: hash(bytes), origin: "author-linked-snapshot", provenance,
    },
  };
}

export async function collectApplicationNotices({ root, output, builds }) {
  await verifyBundleOutputs(output, builds);
  const packages = new Map();
  const virtual = [];
  async function include(file, usedBy) {
    const { directory, manifest } = await packageFor(await realpath(file));
    if (!directory.split(path.sep).includes("node_modules")) return;
    const key = portable(path.relative(root, directory));
    if (!packages.has(key)) packages.set(key, { directory, manifest, usedBy: new Set() });
    packages.get(key).usedBy.add(usedBy);
  }
  for (const build of builds) {
    if (build.evidence.format !== 1) throw new Error(`Unsupported input evidence: ${build.name}`);
    for (const input of build.evidence.inputs) {
      if (input.virtual) {
        virtual.push({ build: build.name, id: input.virtual });
      } else {
        const file = path.resolve(root, input.file);
        if (hash(await readFile(file)) !== input.sha256) throw new Error(`Changed input: ${input.file}`);
        await include(file, build.name);
      }
    }
  }
  // Include full tool notices conservatively for generated bundler/runtime helpers.
  const desktopRequire = createRequire(path.join(root, "apps", "desktop", "package.json"));
  const clientRequire = createRequire(path.join(root, "apps", "client", "package.json"));
  await include(desktopRequire.resolve("esbuild"), "generated-helper candidate");
  await include(clientRequire.resolve("vite"), "generated-helper candidate");
  const viteRequire = createRequire(clientRequire.resolve("vite"));
  await include(viteRequire.resolve("rolldown"), "generated-helper candidate");

  const notices = [
    "APPLICATION THIRD-PARTY NOTICES",
    "Generated from recorded build inputs plus conservative helper candidates.",
    "Original upstream texts follow without rewriting their contents.",
    "Not distribution clearance. Electron and media-tool obligations are separate.",
    "",
  ];
  const inventory = [];
  const missing = [];
  for (const [location, item] of [...packages].sort(([a], [b]) => a.localeCompare(b))) {
    const { directory, manifest, usedBy } = item;
    const files = await licenseFiles(directory);
    const texts = [];
    const hasLicense = files.some((file) => /^(licen[cs]e|copying)([._-]|$)/i.test(path.basename(file)));
    const supplement = hasLicense ? null : await supplementalNotice(root, directory, manifest);
    if (!hasLicense) {
      if (!supplement) missing.push(`${manifest.name}@${manifest.version}`);
      const readme = (await readdir(directory)).find((file) => /^readme(\.md|\.txt)?$/i.test(file));
      if (readme) files.push(readme);
    }
    notices.push(`===== ${manifest.name}@${manifest.version} =====`);
    if (missing.includes(`${manifest.name}@${manifest.version}`)) {
      notices.push("MISSING ORIGINAL LICENSE TEXT - RELEASE BLOCKED; README is evidence only.", "");
    }
    for (const file of files) {
      const bytes = await readFile(path.join(directory, file));
      texts.push({ file: portable(file), sha256: hash(bytes) });
      notices.push(`--- ${portable(file)} ---`, bytes.toString("utf8"), "");
    }
    if (supplement) {
      texts.push(supplement.evidence);
      notices.push(
        `--- Author-linked MIT snapshot (${supplement.evidence.provenance.retrievedDate}) ---`,
        `Source: ${supplement.evidence.provenance.retrievedUrl}`,
        "Version association/provenance: APPLICATION-INPUTS.json; maintainer confirmation pending.",
        supplement.text, "",
      );
    }
    inventory.push({
      name: manifest.name, version: manifest.version, declaredLicense: manifest.license,
      repository: manifest.repository, location, usedBy: [...usedBy].sort(), texts,
    });
  }
  const result = {
    format: 1, status: missing.length ? "missing-license-texts" : "texts-collected-review-required",
    missing, virtual, packages: inventory, builds,
    lockfileSha256: hash(await readFile(path.join(root, "pnpm-lock.yaml"))),
    limitations: [
      "Conservative input set includes tree-shaken inputs and helper candidates; not a legal clearance or complete SBOM.",
      "Root legal files and license/notice directories collected; embedded attributions still require review.",
      "Historical ZIP is not rebuilt or retroactively traced by this evidence.",
    ],
  };
  const noticeText = notices.join("\n") + "\n";
  result.noticeSha256 = hash(noticeText);
  await writeFile(path.join(output, "THIRD-PARTY-NOTICES.txt"), noticeText);
  await writeFile(path.join(output, "APPLICATION-INPUTS.json"), JSON.stringify(result, null, 2) + "\n");
  process.stdout.write(`Application notices: ${inventory.length} package locations; ${missing.length} missing license texts.\n`);
  if (missing.length) process.stderr.write(`Release blocked: ${missing.join(", ")}\n`);
  return result;
}

async function verifyBundleOutputs(output, builds) {
  const directories = { client: "client", desktop: "out", engine: "engine" };
  for (const build of builds) {
    const directory = directories[build.name];
    if (!directory || !build.evidence.outputs.length) throw new Error(`Missing output evidence: ${build.name}`);
    for (const entry of build.evidence.outputs) {
      const base = path.join(output, directory);
      const file = path.resolve(base, entry.file);
      const relative = path.relative(base, file);
      if (relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("Output evidence escapes staging.");
      if (hash(await readFile(file)) !== entry.sha256) throw new Error(`Stale output evidence: ${build.name}/${entry.file}`);
    }
  }
}

export async function verifyApplicationNotices(output) {
  const evidence = JSON.parse(await readFile(path.join(output, "APPLICATION-INPUTS.json"), "utf8"));
  if (evidence.format !== 1 || evidence.status !== "texts-collected-review-required" ||
      !Array.isArray(evidence.missing) || evidence.missing.length) {
    throw new Error("Application notice texts are incomplete. See APPLICATION-INPUTS.json; release remains blocked.");
  }
  if (new Set(evidence.builds.map((build) => build.name)).size !== 3 ||
      !["client", "desktop", "engine"].every((name) => evidence.builds.some((build) => build.name === name))) {
    throw new Error("Application input evidence must cover client, desktop and engine.");
  }
  await verifyBundleOutputs(output, evidence.builds);
  if (hash(await readFile(path.join(output, "THIRD-PARTY-NOTICES.txt"))) !== evidence.noticeSha256) {
    throw new Error("Application notice text does not match its evidence.");
  }
}
