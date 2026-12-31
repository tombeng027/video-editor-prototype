import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";
import { bounceSample, popSample } from "@ve/schema";

// Experimental filter only. Keep the production export graph and preset schema unchanged.
function scaleExpression(points: ReturnType<typeof popSample>["points"], offset: number) {
  const frame = `(round(t*30)+${offset})`;
  let result = String(points[points.length - 1]!.scale);
  for (let i = points.length - 1; i > 0; i--) {
    const from = points[i - 1]!, to = points[i]!;
    const p = `((${frame}-${from.frame})/${to.frame - from.frame})`;
    const value = from.scale === to.scale ? String(from.scale)
      : `(${from.scale}+(${to.scale - from.scale})*${p}*${p}*(3-2*${p}))`;
    result = `if(lte(${frame},${to.frame}),${value},${result})`;
  }
  return result;
}

let available = false;
try { execFileSync("ffmpeg", ["-version"], { stdio: "ignore" }); available = true; } catch { /* optional binary */ }

it.skipIf(!available)("matches the Pop sample at every frame across a cut during the rise", () => {
  const { points, sample } = popSample(90, 8);
  for (const [offset, length] of [[0, 5], [5, 85]] as const) {
    const scale = scaleExpression(points, offset);
    const pixels = execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=black:s=320x160:r=30",
      "-f", "lavfi", "-i", "color=white:s=240x120:r=30", "-filter_complex",
      `[1:v]format=rgba,scale=w='round(240*${scale})':h='round(120*${scale})':eval=frame[part];` +
      "[0:v][part]overlay=x='(320-overlay_w)/2':y='(160-overlay_h)/2':format=auto,format=gray",
      "-frames:v", String(length), "-f", "rawvideo", "pipe:1"], { maxBuffer: 6 * 1024 * 1024 });
    expect(pixels.length).toBe(length * 320 * 160);
    for (let n = 0; n < length; n++) {
      const frame = offset + n;
      const start = n * 320 * 160 + 80 * 320;
      const row = pixels.subarray(start, start + 320);
      const size = Math.round(240 * sample(frame).transform.scale);
      expect(row.filter(pixel => pixel > 128).length, `width at ${frame}`).toBe(size);
      expect(Math.abs(row.findIndex(pixel => pixel > 128) - (320 - size) / 2)).toBeLessThanOrEqual(1);
    }
  }
}, 15000);

it.skipIf(!available).each([0, 25, 50, 60, 75, 100])("matches Bounce across a cut at bounciness %i", bounciness => {
  const bounds = { left: 0.25, top: 0.25, width: 0.5, height: 0.5 };
  const { arcs, sample } = bounceSample(90, 20, bounds, bounciness);
  for (const [offset, length] of [[0, 10], [10, 80]] as const) {
    const frame = `(n-1+${offset})`;
    let lift = "0";
    for (const arc of [...arcs].reverse()) {
      const time = `((${frame}-${arc.peak})/${arc.end - arc.peak})`;
      lift = `if(lt(${frame},${arc.end}),${arc.height}*(1-${time}*${time}),${lift})`;
    }
    const pixels = execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=black:s=160x200:r=30",
      "-f", "lavfi", "-i", "color=white:s=80x100:r=30", "-filter_complex",
      `[0:v]format=rgba[bg];[1:v]format=rgba[fg];[bg][fg]overlay=x=40:y='round(50-200*${lift})':format=auto,format=gray`,
      "-frames:v", String(length), "-f", "rawvideo", "pipe:1"], { maxBuffer: 4 * 1024 * 1024 });
    expect(pixels.length).toBe(length * 160 * 200);
    for (let n = 0; n < length; n++) {
      const index = n + offset;
      const image = pixels.subarray(n * 32000, (n + 1) * 32000);
      // Round once in pixel space. Subtracting normalized bounds first can
      // turn a half-pixel tie (45.5 at frame 10) into 45.49999999999999.
      const top = Math.round(200 * sample(index).transform.y - 50);
      expect(image.findIndex(pixel => pixel > 128), `top left at ${index}`).toBe(top * 160 + 40);
      let last = image.length - 1;
      while (last >= 0 && image[last]! <= 128) last--;
      expect(last, `bottom right at ${index}`).toBe((top + 99) * 160 + 119);
    }
  }
}, 15000);
