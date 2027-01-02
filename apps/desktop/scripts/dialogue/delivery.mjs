import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { DEFAULT_EXPORT_SETTINGS, toStoredProject } from "@ve/schema";
import { createEmptyProject } from "../../../../packages/timeline-core/src/index.ts";
import { Exporter } from "../../../engine/src/exporter.ts";
import { DeliveryReview } from "../../../engine/src/deliveryReview.ts";

async function run() {
  await mkdir("exports");
  const fps = { num: 30, den: 1 };
  const project = toStoredProject(createEmptyProject({ id: "project", name: "Test", fps, width: 640, height: 360 }));
  const sourcePath = path.resolve("black.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=black:s=640x360:r=30:d=1", sourcePath]);
  project.assets = [{ id: "v", kind: "video", mediaMode: "reference", sourcePath, durationFrames: 30,
    hasAudio: false, fps, width: 640, height: 360, name: "black.mp4", contentHash: "sample", proxyPath: null }];
  project.tracks = [{ id: "media", order: 0, kind: "video", muted: false, locked: false, clips: [
    { id: "clip", assetId: "v", timelineStart: 0, sourceIn: 0, sourceOut: 30, speed: 1, audioLinked: false },
  ] }];
  project.dialogueTracks = ["First", "Second"].map((name, order) => ({
    id: name, name, order, burn: true, locked: false, srt: true,
    cues: [{ id: name + "-cue", start: 5 + order, end: 20, text: name }],
  }));
  const session = { open: { folder: process.cwd(), project }, version: 1, assertVersion() {} };
  const exporter = new Exporter(session, { ffmpegPath: "ffmpeg", ffprobePath: "ffprobe" });
  const review = new DeliveryReview(session);
  const dialog = review.reopen();
  let revision = 0;
  let originalSrt;
  for (const mode of ["cancel", "loss", "combined", "per-track", "only", "color", "clean"]) {
    const settings = { ...DEFAULT_EXPORT_SETTINGS, burnCaptions: mode !== "clean" };
    if (mode === "color") {
      project.dialogueTracks[0].cues[0].style = { color: "#00ff00" };
      session.version++;
    }
    const draft = { settings, video: mode !== "only", srt: mode === "per-track" ? mode : "combined" };
    const { token } = review.review(dialog, ++revision, draft);
    await exporter.start(undefined, settings, review.consume(token, draft, "accept-warnings"));
    if (mode === "cancel") exporter.cancel();
    await exporter.settled();
    const { state, outputPaths, message } = exporter.state;
    if (mode === "loss") {
      assert.equal(state, "failed");
      assert.deepEqual(await readdir("exports"), []);
      continue;
    }
    if (mode === "cancel") {
      assert.equal(state, "cancelled");
      assert.deepEqual(await readdir("exports"), []);
      continue;
    }
    assert.equal(state, "done", message);
    assert.equal(outputPaths.length, mode === "per-track" ? 3 : mode === "only" ? 1 : 2);
    assert.match(await readFile(outputPaths.at(-1), "utf8"), /Second/);
    if (mode === "clean") assert.deepEqual(await readFile(outputPaths.at(-1)), originalSrt);
    if (mode === "combined") originalSrt = await readFile(outputPaths.at(-1));
    if (mode === "color") {
      assert.deepEqual(await readFile(outputPaths.at(-1)), originalSrt);
      const rgb = execFileSync("ffmpeg", ["-v", "error", "-i", outputPaths[0], "-vf", "select=eq(n\\,10)",
        "-frames:v", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"]);
      let green = 0, white = 0;
      for (let i = 0; i < rgb.length; i += 3) {
        const [r, g, b] = [rgb[i], rgb[i + 1], rgb[i + 2]];
        if (g > 160 && r < 90 && b < 90) green++;
        if (Math.min(r, g, b) > 180) white++;
      }
      assert.ok(green > 20 && white > 20, "Expected green foreground and unchanged white neighbor");
    }
    if (draft.video) {
      const pixels = execFileSync("ffmpeg", ["-v", "error", "-i", outputPaths[0], "-pix_fmt", "gray", "-f", "rawvideo", "-"],
        { maxBuffer: 10_000_000 });
      const size = 640 * 360;
      assert.equal(pixels.length, size * 30);
      for (let i = 0; i < 30; i++) {
        assert.equal(pixels.subarray(i * size, (i + 1) * size).some(value => value > 120), mode !== "clean" && i >= 5 && i < 20, "Frame " + i);
      }
    }
  }
  assert.equal((await readdir("exports")).length, 10);
}
run().catch(error => { process.stderr.write(error.stack + "\n"); process.exitCode = 1; })
  .finally(() => { if (process.connected) process.disconnect(); });
