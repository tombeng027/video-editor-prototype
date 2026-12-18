// Disposable scale experiment. This is not the live FFmpeg runner.
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { execFileSync, spawn } from "node:child_process";
import { toStoredProject } from "@ve/schema";
import { createEmptyProject, planSubtitleOutput } from "../../../../packages/timeline-core/src/index.ts";
import { writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import process from "node:process";
import { dialogueSurfaceSize } from "../../../../packages/timeline-core/src/subtitleStack.ts";
import { transferDialogueImages } from "../../../engine/src/dialogueImages.ts";
import { measureDialogueDelivery } from "../../../engine/src/dialogueMeasurement.ts";
import { dialogueBoundaryTiming, selectDialogueComposition } from "../../../engine/src/dialogueComposition.ts";
import { checkComposition, checkEncodedFrames } from "./composition.mjs";

function bounds(plan) {
  let x = Infinity, y = Infinity, right = 0, bottom = 0;
  for (const event of plan.events) {
    for (const box of event.add) {
      const size = dialogueSurfaceSize(box);
      const left = plan.area.x + box.left - size.padding;
      const top = plan.area.y + box.top - size.padding;
      x = Math.min(x, left);
      y = Math.min(y, top);
      right = Math.max(right, left + size.width);
      bottom = Math.max(bottom, top + size.height);
    }
  }
  return { x, y, width: right - x, height: bottom - y };
}

// Straight-alpha source over. Adjacent padded shadows can share pixels.
function paint(strip, rect, image) {
  for (let row = 0; row < image.height; row++) {
    let dst = ((row + image.y - rect.y) * rect.width + image.x - rect.x) * 4;
    for (let col = 0; col < image.width; col++, dst += 4) {
      const src = (row * image.width + col) * 4;
      const alpha = image.rgba[src + 3];
      if (!alpha) continue;
      const behind = strip[dst + 3] * (1 - alpha / 255);
      for (let c = 0; c < 3; c++) {
        strip[dst + c] = Math.round((image.rgba[src + c] * alpha + strip[dst + c] * behind) / (alpha + behind));
      }
      strip[dst + 3] = Math.round(alpha + behind);
    }
  }
}

async function stream(video, plan, worker, signal, strategy, cancel, conversion) {
  const rect = bounds(plan);
  const bytes = rect.width * rect.height * 4;
  assert.ok(bytes + plan.peakBytes <= 8 * 1024 * 1024);
  const strip = Buffer.alloc(bytes);
  const compare = conversion || (video.width === 1080 && video.height === 1920);
  const sparse = strategy.mode === "boundary";
  const outputFile = conversion?.file ?? (sparse ? "sparse.mp4" : "stream.mp4");
  const rate = video.fps.num + "/" + video.fps.den;
  const updates = strategy.updates;
  const timing = sparse ? `[1:v]setpts='${strategy.expression}'[timed];` : "";
  const graph = timing + `[0:v][${sparse ? "timed" : "1:v"}]overlay=${rect.x}:${rect.y}:format=yuv444:` +
    (sparse ? "eof_action=repeat" : "shortest=1") +
    (conversion ? ",trim=end_frame=" + plan.totalFrames + ",split[source][verify];[source]" + conversion.filter + "[encode]"
      : compare ? ",split[encode][verify]" : "[verify]");
  // A single test-owned file, reused only after the prior child settles.
  if (sparse) await writeFile("updates.ffgraph", graph, { signal });
  const args = ["-v", "error", "-nostdin", "-f", "lavfi", "-i", `color=0x808080:s=${video.width}x${video.height}:r=${rate}`,
    "-f", "rawvideo", "-pixel_format", "rgba", "-video_size", `${rect.width}x${rect.height}`,
    "-framerate", rate, "-i", "pipe:0",
    ...(sparse ? ["-/filter_complex", "updates.ffgraph"] : ["-filter_complex", graph]),
    ...(compare ? ["-map", "[encode]", ...(conversion ? [] : ["-frames:v", "7"]), "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", outputFile] : []),
    "-map", "[verify]", "-frames:v", String(plan.totalFrames),
    "-f", "framemd5", "pipe:1"];
  const child = spawn("ffmpeg", args, { windowsHide: true, signal, stdio: ["pipe", "pipe", "inherit"] });
  let failure, output = "";
  const closed = new Promise(resolve => child.once("close", resolve));
  child.on("error", error => { failure = error; });
  child.stdin.on("error", error => { failure = error; });
  child.stdout.setEncoding("utf8").on("data", chunk => { output += chunk; });
  const active = new Map();
  let next = 0, peak = 0, sent = 0;
  try {
    const writes = sparse ? updates.length : plan.totalFrames;
    for (let index = 0; index < writes; index++) {
      const frame = sparse ? updates[index] : index;
      signal.throwIfAborted();
      if (failure) throw failure;
      const event = plan.events[next];
      if (event?.frame === frame) {
        next++;
        for (const box of event.remove) active.delete(box);
        let index = 0;
        await transferDialogueImages({ ...plan, events: [event] }, worker, signal, async image => {
          active.set(event.add[index++], image);
          sent++;
        });
        strip.fill(0);
        let retained = 0;
        for (const image of active.values()) {
          retained += image.rgba.byteLength;
          paint(strip, rect, image);
        }
        peak = Math.max(peak, retained);
      }
      // Wait until Node releases this buffer before changing any pixels.
      await new Promise((resolve, reject) => child.stdin.write(strip, error => error ? reject(error) : resolve()));
      if (index === (sparse ? 0 : 2)) cancel?.();
    }
    signal.throwIfAborted();
    child.stdin.end();
    assert.equal(await closed, 0);
    if (failure) throw failure;
    assert.equal(peak, plan.peakBytes);
    assert.equal(sent, video.burned.length);
    const hashes = output.split(/\r?\n/).filter(line => line.startsWith("0,")).map((line, index) => {
      const fields = line.split(",");
      assert.equal(Number(fields[2]), index, "Unexpected output frame timestamp");
      return fields.at(-1).trim();
    });
    assert.equal(hashes.length, plan.totalFrames);
    const empty = video.burned[0].start > 0 ? hashes[0]
      : plan.events.at(-1).frame < plan.totalFrames ? hashes.at(-1) : undefined;
    let visible = 0, boundary = 0;
    for (const [frame, hash] of hashes.entries()) {
      const event = plan.events[boundary];
      if (event?.frame === frame) {
        visible += event.add.length - event.remove.length;
        boundary++;
      } else if (frame) assert.equal(hash, hashes[frame - 1]);
      assert.equal(hash !== empty, visible > 0, "Unexpected visibility at frame " + frame);
    }
    return { hashes, sent, frames: hashes.length, bytes, peak, pipeBytes: bytes * writes, writes, graphBytes: Buffer.byteLength(graph) };
  } finally {
    child.stdin.destroy();
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await closed;
  }
}

// One cue per clip lets decoded luma identify disappearance unambiguously.
export async function checkConversion(worker) {
  const signal = globalThis.AbortSignal.timeout(14000);
  const width = 640, height = 360;
  const sixty = { num: 60, den: 1 }, ntsc = { num: 60000, den: 1001 };
  for (const [name, fps, frameRate, total, start, end, expected] of [
    ["first", sixty, "30", 8, 0, 1, "1000"],
    ["missed", sixty, "30", 8, 3, 4, "0000"],
    ["below-half", sixty, "29.97", 8, 0, 1, "0000"],
    ["above-half", ntsc, "30", 8, 0, 1, "1000"],
    ["last", ntsc, "29.97", 7, 6, 7, "0001"],
    ["trimmed", ntsc, "29.97", 8, 7, 8, "0000"],
    ["dense", sixty, "30", 2, 1, 2, "0"],
    ["padded", sixty, "24", 1, 0, 1, "1"],
  ]) {
    const project = createEmptyProject({ id: name, name, width, height, fps });
    project.tracks = [{ id: "v", kind: "video", order: 0, muted: false, locked: false, clips: [{
      id: "bed", assetId: "synthetic", timelineStart: 0, sourceIn: 0, sourceOut: total, speed: 1, audioLinked: false,
    }] }];
    project.captionCues = [{ id: name, start, end, text: "Visible" }];
    const review = planSubtitleOutput(toStoredProject(project), { video: true, burnCaptions: true, frameRate, srt: "off" });
    const plan = await measureDialogueDelivery(review, worker, {
      signal, timeoutMs: 5000, maxActiveBytes: 4 * 1024 * 1024, acceptWarnings: true, assertCurrent() {},
    });
    assert.equal(plan.ok, true);
    const { num, den } = review.video.outputFps;
    // Mirror the final conversion in exportArgs after the synthetic overlay.
    const limit = Math.max(1, Math.round(total * fps.den / fps.num * num / den));
    const filter = `scale=${width}:${height},setsar=1,tpad=stop_mode=clone:stop_duration=${den / num},` +
      `fps=${num}/${den},trim=end_frame=${limit},setpts=PTS-STARTPTS`;
    const file = name + ".mp4";
    const strategy = selectDialogueComposition(plan);
    await stream(review.video, plan, worker, signal, strategy, undefined, { file, filter });
    const pixels = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-pix_fmt", "gray", "-fps_mode", "passthrough",
      "-f", "rawvideo", "pipe:1"], { windowsHide: true, timeout: 5000, maxBuffer: 4 * 1024 * 1024 });
    const size = width * height;
    assert.equal(pixels.length, expected.length * size, name);
    const actual = Array.from(expected, (_, i) =>
      pixels.subarray(i * size, (i + 1) * size).some(value => value > 200) ? "1" : "0").join("");
    assert.equal(actual, expected, name);
    assert.deepEqual(review.issues.map(issue => issue.code), actual.includes("1") ? [] : ["FRAME_RATE_LOSS"], name);
    process.stdout.write(name + " " + strategy.mode + " " + actual + "\n");
  }
}

function fixtures(base) {
  const ntsc = { num: 30000, den: 1001 };
  const sample = (name, intervals, totalFrames, width = 640, height = 360, fps = base.fps) => ({
    name, video: { width, height, fps, totalFrames, burned: intervals.map(([start, end], i) => ({
      ...base.burned[0], id: String(i), start, end,
      text: name === "portrait" ? base.burned[i].text : "Cue " + i,
    })) },
  });
  const dense = count => sample("dense-" + count, Array.from({ length: count },
    (_, i) => [i * 2, i * 2 + (i % 10 === 9 ? 1 : 3)]), count * 2);
  let next = 0;
  const irregular = Array.from({ length: 1000 }, (_, i) => {
    const start = next;
    const end = start + 1 + i % 3;
    next = end + 1 + i % 2;
    return [start, end];
  });
  return [
    sample("portrait", [[0, 4], [2, 6]], 7, 1080, 1920),
    sample("gaps", [[12, 13], [121, 151], [151, 179]], 300, 640, 360, ntsc),
    sample("burst", [[6, 7], [7, 8], [8, 9], [9, 90]], 90, 640, 360, ntsc),
    sample("hold", [[0, 900]], 900),
    dense(100), dense(1000),
    sample("irregular", irregular, next, 320, 180, ntsc),
    sample("4K", [[0, 29]], 30, 3840, 2160),
  ];
}

export async function checkStream(base, worker) {
  const reference = await checkComposition(base, worker, false);
  for (const { name, video } of fixtures(base.video)) {
    const signal = globalThis.AbortSignal.timeout(45000);
    const measure = maxActiveBytes => measureDialogueDelivery({ ...base, video }, worker, {
      signal, timeoutMs: 10000, maxActiveBytes, assertCurrent() {},
    });
    if (name === "4K") assert.deepEqual(await measure(2_000_000), { ok: false, reason: "budget", frame: 0 });
    const plan = await measure(4 * 1024 * 1024);
    assert.equal(plan.ok, true, "Unexpected measurement failure: " + plan.reason);
    const selected = selectDialogueComposition(plan);
    assert.equal(selected.mode, name.startsWith("dense-") ? "per-frame" : "boundary");
    // Force the alternate only for comparison in the isolated harness.
    const raw = selected.mode === "per-frame" ? selected : { mode: "per-frame" };
    const boundary = selected.mode === "boundary" ? selected : { mode: "boundary", ...dialogueBoundaryTiming(plan) };
    assert.ok(boundary.expression);
    const start = performance.now();
    const { hashes, ...result } = await stream(video, plan, worker, signal, raw);
    const second = performance.now();
    const { hashes: sparseHashes, ...sparse } = await stream(video, plan, worker, signal, boundary);
    assert.deepEqual(sparseHashes, hashes);
    assert.ok(sparse.writes <= result.writes);
    process.stdout.write(JSON.stringify({ name, selected: selected.mode, ...result, elapsedMs: Math.round(second - start), sparse,
      sparseMs: Math.round(performance.now() - second) }) + "\n");
    if (name === "portrait") {
      const streamPixels = checkEncodedFrames("stream.mp4");
      let differences = 0;
      for (let i = 0; i < reference.length; i++) if (reference[i] !== streamPixels[i]) differences++;
      assert.equal(differences, 0, "Streamed and two-input decoded luma differ");
      assert.ok(checkEncodedFrames("sparse.mp4").equals(reference), "Sparse and two-input decoded luma differ");
    }
    if (name === "4K") {
      for (const strategy of [raw, boundary]) {
        const stop = new globalThis.AbortController();
        await assert.rejects(stream(video, plan, worker, stop.signal, strategy, () => stop.abort()), { name: "AbortError" });
      }
    }
  }
}
