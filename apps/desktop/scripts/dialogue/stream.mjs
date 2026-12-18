// Disposable scale experiment. This is not the live FFmpeg runner.
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import process from "node:process";
import { dialogueSurfaceSize } from "../../../../packages/timeline-core/src/subtitleStack.ts";
import { transferDialogueImages } from "../../../engine/src/dialogueImages.ts";
import { measureDialogueDelivery } from "../../../engine/src/dialogueMeasurement.ts";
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

// Map the sparse input index N to the original project frame. Bound parser
// depth with a balanced tree and collapse evenly spaced runs to one formula.
function timestamps(frames, from = 0, to = frames.length) {
  if (to - from === 1) return String(frames[from]);
  const step = frames[from + 1] - frames[from];
  for (let i = from + 2; i < to; i++) {
    if (frames[i] - frames[i - 1] === step) continue;
    const mid = Math.floor((from + to) / 2);
    return `if(lt(N,${mid}),${timestamps(frames, from, mid)},${timestamps(frames, mid, to)})`;
  }
  return `${frames[from]}+(N-${from})*${step}`;
}

async function stream(video, plan, worker, signal, { sparse = false, cancel } = {}) {
  const rect = bounds(plan);
  const bytes = rect.width * rect.height * 4;
  assert.ok(bytes + plan.peakBytes <= 8 * 1024 * 1024);
  const strip = Buffer.alloc(bytes);
  const compare = video.width === 1080 && video.height === 1920;
  const outputFile = sparse ? "sparse.mp4" : "stream.mp4";
  const rate = video.fps.num + "/" + video.fps.den;
  // Start with transparency for a leading gap. A clear exactly at video end
  // has no displayed frame. FFmpeg holds the last state through the tail.
  const updates = [0];
  for (const { frame } of plan.events) if (frame > 0 && frame < plan.totalFrames) updates.push(frame);
  const timing = sparse ? `[1:v]setpts='${timestamps(updates)}'[timed];` : "";
  const graph = timing + `[0:v][${sparse ? "timed" : "1:v"}]overlay=${rect.x}:${rect.y}:format=yuv444:` +
    (sparse ? "eof_action=repeat" : "shortest=1") + (compare ? ",split[encode][verify]" : "[verify]");
  // A single test-owned file, reused only after the prior child settles.
  if (sparse) await writeFile("updates.ffgraph", graph, { signal });
  const args = ["-v", "error", "-nostdin", "-f", "lavfi", "-i", `color=0x808080:s=${video.width}x${video.height}:r=${rate}`,
    "-f", "rawvideo", "-pixel_format", "rgba", "-video_size", `${rect.width}x${rect.height}`,
    "-framerate", rate, "-i", "pipe:0",
    ...(sparse ? ["-/filter_complex", "updates.ffgraph"] : ["-filter_complex", graph]),
    ...(compare ? ["-map", "[encode]", "-frames:v", "7", "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", outputFile] : []),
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
    const start = performance.now();
    const { hashes, ...result } = await stream(video, plan, worker, signal);
    const second = performance.now();
    const { hashes: sparseHashes, ...sparse } = await stream(video, plan, worker, signal, { sparse: true });
    assert.deepEqual(sparseHashes, hashes);
    assert.ok(sparse.writes <= result.writes);
    process.stdout.write(JSON.stringify({ name, ...result, elapsedMs: Math.round(second - start), sparse,
      sparseMs: Math.round(performance.now() - second) }) + "\n");
    if (name === "portrait") {
      const streamPixels = checkEncodedFrames("stream.mp4");
      let differences = 0;
      for (let i = 0; i < reference.length; i++) if (reference[i] !== streamPixels[i]) differences++;
      assert.equal(differences, 0, "Streamed and two-input decoded luma differ");
      assert.ok(checkEncodedFrames("sparse.mp4").equals(reference), "Sparse and two-input decoded luma differ");
    }
    if (name === "4K") {
      for (const sparse of [false, true]) {
        const stop = new globalThis.AbortController();
        await assert.rejects(stream(video, plan, worker, stop.signal, { sparse, cancel: () => stop.abort() }), { name: "AbortError" });
      }
    }
  }
}
