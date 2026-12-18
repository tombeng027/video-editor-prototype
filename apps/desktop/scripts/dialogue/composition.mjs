import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { transferDialogueImages } from "../../../engine/src/dialogueImages.ts";
import { measureDialogueDelivery } from "../../../engine/src/dialogueMeasurement.ts";

const ffmpeg = (...args) => execFileSync("ffmpeg", ["-v", "error", "-nostdin", ...args],
  { windowsHide: true, timeout: 8000, maxBuffer: 16 * 1024 * 1024 });

/** Two overlapping images only. Keep graph size and all files inside the smoke fixture. */
export async function checkComposition(plan, worker, simulateLoss) {
  const burned = plan.video.burned.slice(0, 2).map((cue, index) => ({
    ...cue, start: 2 * index, end: 4 + 2 * index,
  }));
  const signal = globalThis.AbortSignal.timeout(10000);
  const schedule = await measureDialogueDelivery({
    ...plan, video: { ...plan.video, totalFrames: 7, burned },
  }, worker, { signal, timeoutMs: 5000, maxActiveBytes: 2_000_000, assertCurrent() {} });
  assert.equal(schedule.ok, true);
  const inputs = [], filters = [];
  const pending = transferDialogueImages(schedule, worker, signal, async image => {
    const { x, y, width, height, start, end, rgba } = image;
    const index = filters.length;
    assert.deepEqual([x, y, width, height], [59, index ? 1489 : 1650, 962, 161]);
    for (let row = 0; row < height; row++) {
      const edge = row === 0 || row === height - 1;
      for (let col = 0; col < width; col += edge ? 1 : width - 1) {
        assert.equal(rgba[(row * width + col) * 4 + 3], 0, "Ink touches the transferred surface edge");
      }
    }
    const file = `cue-${index}.rgba`;
    await writeFile(file, rgba, { flag: "wx", signal });
    inputs.push("-f", "rawvideo", "-pix_fmt", "rgba", "-s", width + "x" + height, "-framerate", "30", "-i", file);
    filters.push(`[v${index}][${index + 1}:v]overlay=${x}:${y}:format=yuv444:enable='between(n,${start},${end - 1})'[v${index + 1}]`);
  });
  if (simulateLoss) {
    await assert.rejects(pending, /disconnected/);
    assert.equal(filters.length, 0);
    return;
  }
  await pending;
  assert.equal(filters.length, 2);
  ffmpeg("-f", "lavfi", "-i", "color=0x808080:s=1080x1920:r=30", ...inputs,
    "-filter_complex", "[0:v]null[v0];" + filters.join(";"), "-map", "[v2]",
    "-frames:v", "7", "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "sample.mp4");
  return checkEncodedFrames("sample.mp4");
}

export function checkEncodedFrames(file) {
  const gray = ffmpeg("-i", file, "-pix_fmt", "gray", "-f", "rawvideo", "pipe:1");
  const frameBytes = 1080 * 1920;
  assert.equal(gray.length, frameBytes * 7);
  for (let n = 0; n < 7; n++) {
    const frame = gray.subarray(n * frameBytes, (n + 1) * frameBytes);
    const expected = [];
    if (n >= 2 && n < 6) expected.push([1502, 1559], [1577, 1633]);
    if (n < 4) expected.push([1671, 1725], [1745, 1799]);
    const bands = [];
    let dark = 0;
    for (let y = 0; y < 1920; y++) {
      const row = frame.subarray(y * 1080, (y + 1) * 1080);
      if (row.some(pixel => pixel < 96)) dark++;
      if (!row.some(pixel => pixel > 160)) continue;
      if (bands.at(-1)?.[1] === y - 1) bands.at(-1)[1] = y;
      else bands.push([y, y]);
    }
    assert.equal(bands.length, expected.length);
    assert.equal(dark > 0, expected.length > 0);
    for (const [i, band] of bands.entries()) {
      assert.ok(band.every((value, j) => Math.abs(value - expected[i][j]) <= 1),
        "Unexpected encoded caption bounds on frame " + n + ": " + JSON.stringify(bands));
    }
  }
  return gray;
}
