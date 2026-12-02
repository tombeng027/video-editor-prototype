import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { access, cp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const { fetch, AbortSignal } = globalThis;

export const MEDIA_TOOLS = {
  version: "9.0.2-essentials_build-www.gyan.dev",
  archive: "ffmpeg-9.0.2-essentials_build.zip",
  url: "https://www.gyan.dev/ffmpeg/builds/packages/ffmpeg-9.0.2-essentials_build.zip",
  sha256: "60f467265b1e312373dbcd92200c2618a74850f98d3d078e94296bb3fa2047ba",
  checksumUrl: "https://www.gyan.dev/ffmpeg/builds/packages/ffmpeg-9.0.2-essentials_build.zip.sha256",
  source: "https://github.com/FFmpeg/FFmpeg/commit/946fcce07b",
  license: "GPLv3 (vendor designation)",
};

export async function sha256(file) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}

export async function prepareMediaTools(output) {
  const cache = path.join(output, "media-cache");
  const archive = path.join(cache, MEDIA_TOOLS.archive);
  const extracted = path.join(cache, "ffmpeg-9.0.2");
  const tools = path.join(output, "media-tools");
  await mkdir(cache, { recursive: true });
  let present = true;
  try { await access(archive); }
  catch (error) {
    if (error.code !== "ENOENT") throw error;
    present = false;
  }
  if (!present) {
    const response = await fetch(MEDIA_TOOLS.url, { signal: AbortSignal.timeout(180000) });
    if (!response.ok || !response.body) throw new Error(`FFmpeg download failed: HTTP ${response.status}.`);
    const download = archive + ".download";
    try {
      await pipeline(Readable.fromWeb(response.body), createWriteStream(download, { flags: "wx" }));
      if (await sha256(download) !== MEDIA_TOOLS.sha256) throw new Error("Downloaded FFmpeg checksum does not match the pinned build.");
      await cp(download, archive);
    } finally { await rm(download, { force: true }); }
  }
  if (await sha256(archive) !== MEDIA_TOOLS.sha256) {
    throw new Error(`FFmpeg cache checksum mismatch. Remove only ${archive}, then retry.`);
  }
  const quote = (value) => "'" + value.replaceAll("'", "''") + "'";
  execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
    `$ErrorActionPreference = 'Stop'; Expand-Archive -LiteralPath ${quote(archive)} -DestinationPath ${quote(extracted)} -Force`,
  ], { stdio: "inherit", windowsHide: true });
  const source = path.join(extracted, "ffmpeg-9.0.2-essentials_build");
  await mkdir(tools, { recursive: true });
  const files = {};
  for (const name of ["ffmpeg.exe", "ffprobe.exe"]) {
    await cp(path.join(source, "bin", name), path.join(tools, name));
    files[name] = await sha256(path.join(tools, name));
    const version = execFileSync(path.join(tools, name), ["-version"], { encoding: "utf8", windowsHide: true });
    if (!version.startsWith(`${name.slice(0, -4)} version ${MEDIA_TOOLS.version} `) ||
      !version.includes("--enable-libx264") || version.includes("--enable-nonfree")) {
      throw new Error(`Unexpected version or configuration in bundled ${name}.`);
    }
    await writeFile(path.join(tools, name + ".version.txt"), version);
  }
  await cp(path.join(source, "LICENSE"), path.join(tools, "LICENSE"));
  await cp(path.join(source, "README.txt"), path.join(tools, "README.txt"));
  await writeFile(path.join(tools, "provenance.json"), JSON.stringify({
    ...MEDIA_TOOLS, files, distributionApproved: false,
    pending: "Complete R3 review: corresponding source/build materials, dependency notices and redistribution obligations.",
  }, null, 2) + "\n");
  return tools;
}
