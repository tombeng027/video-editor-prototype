import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_EXPORT_SETTINGS, resolveExportSettings, type TextClip } from "@ve/schema";
import { buildRenderPlan, createEmptyProject, planSubtitleOutput } from "@ve/timeline-core";
import { captionAss } from "./captionAss.js";
import { buildExportArgs } from "./exportArgs.js";

describe("caption burn-in rendering", () => {
  it("composites simultaneous titles in authored order on one track without moving their positions", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "ve-overlap-"));
    try {
      const project = createEmptyProject({ id: "test", name: "Overlap", width: 640, height: 360, fps: { num: 30, den: 1 } });
      const title = (id: string, x: number, color: string): TextClip => ({
        id, timelineStart: 0, durationFrames: 30, text: "BOX", width: 0.4,
        style: { fontFamily: "Arial", fontSize: 48, color, bold: true, italic: false, align: "center" },
        transform: { x, y: 0.5, scale: 1, opacity: 1 },
      });
      project.textTracks = [{ id: "t", name: "Titles", order: 0, locked: false, visible: true,
        clips: [title("below", 0.25, "#ff0000"), title("right", 0.75, "#0000ff"), title("above", 0.25, "#00ff00")] }];
      const plan = buildRenderPlan(project);
      expect(plan.textClips?.map(item => item.clip.id)).toEqual(["below", "right", "above"]);
      await writeFile(path.join(directory, "overlap.ass"), captionAss([], 640, 360, plan.textClips));
      const pixels = execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=black:s=640x360:r=100",
        "-vf", "ass=overlap.ass", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"], { cwd: directory });
      let green = 0, blue = 0, red = 0;
      for (let i = 0; i < pixels.length; i += 3) {
        const left = (i / 3) % 640 < 320;
        if (left && pixels[i + 1]! > 180) green++;
        if (!left && pixels[i + 2]! > 180) blue++;
        if (pixels[i]! > 180) red++;
      }
      expect(green).toBeGreaterThan(100);
      expect(blue).toBeGreaterThan(100);
      expect(red).toBeLessThan(green / 10);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
  it("renders a content-fitted colored background box beneath text with project opacity and scale", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "ve-text-background-"));
    try {
      const base: TextClip = { id: "text", timelineStart: 0, durationFrames: 1, text: "BOX", width: 0.8,
        style: { fontFamily: "Arial", fontSize: 40, color: "#000000", bold: false, italic: false, align: "center" },
        transform: { x: 0.5, y: 0.5, scale: 1, opacity: 1 } };
      const clips: TextClip[] = [
        base,
        { ...base, timelineStart: 1, style: { ...base.style, background: { color: "#00ff00", opacity: 0.75, padding: 12 } } },
        { ...base, timelineStart: 2, style: { ...base.style, color: "#ffffff", background: { color: "#00ff00", opacity: 0.75, padding: 12 } } },
      ];
      const ass = captionAss([], 640, 360, clips.map((clip) => ({ clip, layer: 1 })));
      expect(ass).toContain("Style: TextBackground1,Arial,40,&Hff000000,&Hff000000,&H4000ff00");
      expect(ass).toContain(",3,12,0,5,");
      expect(ass.indexOf(",TextBackground1,,")).toBeLessThan(ass.indexOf(",Text1,,"));
      await writeFile(path.join(directory, "background.ass"), ass);
      const pixels = execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=black:s=640x360:r=100",
        "-vf", "ass=background.ass", "-frames:v", "3", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
      { cwd: directory, maxBuffer: 8 * 1024 * 1024 });
      const size = 640 * 360 * 3;
      const counts = Array.from({ length: 3 }, (_item, frame) => {
        let green = 0, white = 0, greenX = 0, greenY = 0, greenValue = 0, minX = 640, maxX = 0, minY = 360, maxY = 0;
        for (let offset = 0; offset < size; offset += 3) {
          const i = frame * size + offset, r = pixels[i]!, g = pixels[i + 1]!, b = pixels[i + 2]!;
          const x = (offset / 3) % 640, y = Math.floor(offset / (640 * 3));
          if (g > 100 && g > r * 2 && g > b * 2) {
            green++; greenX += x; greenY += y; greenValue += g; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
          }
          if (r > 220 && g > 220 && b > 220) white++;
        }
        return { green, white, meanGreen: green ? greenX / green : 0, meanGreenY: green ? greenY / green : 0,
          meanGreenValue: green ? greenValue / green : 0,
          width: maxX - minX + 1, height: maxY - minY + 1 };
      });
      expect(pixels.length).toBe(size * 3);
      expect(counts[0]!.green).toBe(0);
      expect(counts[1]!.green).toBeGreaterThan(500);
      expect(counts[1]!.green).toBeLessThan(20000);
      expect(counts[1]!.width).toBeGreaterThan(20);
      expect(counts[1]!.width).toBeLessThan(640 * 0.8);
      expect(counts[1]!.height).toBeGreaterThan(35);
      expect(Math.abs(counts[1]!.meanGreen - 320)).toBeLessThan(10);
      expect(Math.abs(counts[1]!.meanGreenY - 180)).toBeLessThan(10);
      expect(counts[1]!.meanGreenValue).toBeGreaterThan(130);
      expect(counts[1]!.meanGreenValue).toBeLessThan(220);
      expect(counts[2]!.green).toBeGreaterThan(500);
      expect(counts[2]!.white).toBeGreaterThan(100);
      const scaled = captionAss([], 640, 360, [{ clip: { ...clips[2]!, transform: { ...base.transform, scale: 1.5 } }, layer: 1 }]);
      expect(scaled).toContain(",3,18,0,5,");
    } finally { await rm(directory, { recursive: true, force: true }); }
  }, 15_000);
  it("renders sharp outlines and independent signed/blurred shadows with opacity and frame bounds", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "ve-text-effects-"));
    try {
      const clip: TextClip = { id: "text", timelineStart: 0, durationFrames: 1, text: "TEXT", width: 0.8,
        style: { fontFamily: "Arial", fontSize: 40, color: "#ffffff", bold: false, italic: false, align: "center" },
        transform: { x: 0.5, y: 0.5, scale: 1, opacity: 1 } };
      const effects = { ...clip.style, outline: { color: "#ff0000", width: 3 },
        shadow: { color: "#00ff00", opacity: 1, blur: 0, offsetX: 80, offsetY: 30 } };
      const clips: TextClip[] = [
        clip,
        { ...clip, timelineStart: 1, style: effects },
        { ...clip, timelineStart: 2, style: { ...effects, shadow: { ...effects.shadow, opacity: 0.5, blur: 12, offsetX: -80, offsetY: -20 } } },
        { ...clip, timelineStart: 3, style: effects, transform: { ...clip.transform, opacity: 0 } },
        { ...clip, timelineStart: 4, style: { ...effects, shadow: { ...effects.shadow, opacity: 0 } } },
      ];
      const layers = clips.map((item) => ({ clip: item, layer: 1 }));
      const ass = captionAss([], 640, 360, layers);
      expect(ass).toContain("\\pos(400,210)\\blur0");
      expect(ass).toContain("\\pos(240,160)\\blur6");
      expect(ass).toContain("Style: TextShadow2,Arial,40,&H8000ff00");
      expect(ass.indexOf(",TextShadow1,,")).toBeLessThan(ass.indexOf(",Text1,,"));
      await writeFile(path.join(directory, "effects.ass"), ass);
      const pixels = execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=black:s=640x360:r=100",
        "-vf", "ass=effects.ass", "-frames:v", "5", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
      { cwd: directory, maxBuffer: 8 * 1024 * 1024 });
      const size = 640 * 360 * 3;
      expect(pixels.length).toBe(size * 5);
      const counts = clips.map((_clip, frame) => {
        const result = { red: 0, green: 0, white: 0, greenX: 0, greenY: 0, maxGreen: 0 };
        for (let offset = 0; offset < size; offset += 3) {
          const i = frame * size + offset, r = pixels[i]!, g = pixels[i + 1]!, b = pixels[i + 2]!;
          if (r > 80 && r > g * 2 && r > b * 2) result.red++;
          if (r > 200 && g > 200 && b > 200) result.white++;
          if (g > 20 && g > r * 2 && g > b * 2) {
            result.green++; result.greenX += (offset / 3) % 640; result.greenY += Math.floor(offset / (640 * 3));
            result.maxGreen = Math.max(result.maxGreen, g);
          }
        }
        return result;
      });
      expect(counts[0]!.red + counts[0]!.green).toBe(0);
      expect(counts[1]!.red).toBeGreaterThan(100);
      expect(counts[1]!.green).toBeGreaterThan(100);
      expect(counts[1]!.white).toBeGreaterThanOrEqual(counts[0]!.white * 0.85);
      expect(counts[1]!.greenX / counts[1]!.green).toBeGreaterThan(340);
      expect(counts[1]!.greenY / counts[1]!.green).toBeGreaterThan(190);
      expect(counts[2]!.green).toBeGreaterThan(30);
      expect(counts[2]!.greenX / counts[2]!.green).toBeLessThan(300);
      expect(counts[2]!.greenY / counts[2]!.green).toBeLessThan(180);
      expect(counts[2]!.maxGreen).toBeLessThanOrEqual(150);
      expect(counts[3]!.red + counts[3]!.green + counts[3]!.white).toBe(0);
      expect(counts[4]!.red).toBeGreaterThan(100);
      expect(counts[4]!.green).toBe(0);
      const scaled = captionAss([], 640, 360, [{ clip: { ...clips[2]!, transform: { ...clip.transform, scale: 1.5 } }, layer: 1 }]);
      expect(scaled).toContain(",1,4.5,0,5,");
      expect(scaled).toContain("\\pos(200,150)\\blur9");
    } finally { await rm(directory, { recursive: true, force: true }); }
  }, 15_000);
  it("renders per-word bold/italic and resets formatting without interpreting literal ASS tags", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "ve-rich-text-"));
    try {
      const clip: TextClip = { id: "text", timelineStart: 0, durationFrames: 1, text: "MMMMMMMM", width: 0.8,
        style: { fontFamily: "Courier New", fontSize: 40, color: "#ffffff", bold: false, italic: false, align: "left" },
        transform: { x: 0.5, y: 0.5, scale: 1, opacity: 1 } };
      const clips = [clip,
        { ...clip, timelineStart: 1, runs: [{ text: "MMMM", bold: true, italic: false }, { text: "MMMM", bold: false, italic: false }] },
        { ...clip, timelineStart: 2, runs: [{ text: "MMMM", bold: false, italic: true }, { text: "MMMM", bold: false, italic: false }] },
        { ...clip, timelineStart: 3, runs: [{ text: "MMMMMMMM", bold: false, italic: false }] },
      ].map((item) => ({ clip: item, layer: 1 }));
      const ass = captionAss([], 640, 360, clips);
      expect(ass).toContain("{\\b1\\i0}MMMM{\\b0\\i0}MMMM");
      expect(ass).toContain("{\\b0\\i1}MMMM{\\b0\\i0}MMMM");
      await writeFile(path.join(directory, "rich.ass"), ass);
      const pixels = execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=black:s=640x360:r=100",
        "-vf", "ass=rich.ass", "-frames:v", "4", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"],
      { cwd: directory, maxBuffer: 8 * 1024 * 1024 });
      const size = 640 * 360 * 3, plain = pixels.subarray(0, size);
      expect(pixels.length).toBe(size * 4);
      expect(pixels.subarray(size * 3, size * 4)).toEqual(plain);
      for (const frame of [1, 2]) {
        let changed = 0;
        for (let i = 0; i < size; i += 3) if (Math.abs(plain[i]! - pixels[frame * size + i]!) > 30) changed++;
        expect(changed).toBeGreaterThan(100);
      }
      const literal = "{\\b1}";
      const escaped = captionAss([], 640, 360, [{ clip: { ...clip, text: literal, runs: [{ text: literal, bold: false, italic: false }] }, layer: 1 }]);
      expect(escaped).toContain("{\\b0\\i0}\\{\\\u2060b1\\}");
    } finally { await rm(directory, { recursive: true, force: true }); }
  }, 15_000);
  it("renders text-only pictures by default with exact timing, color, placement, visibility and layer order", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "ve text '"));
    try {
      const project = createEmptyProject({ id: "p", name: "Text", width: 640, height: 360, fps: { num: 30, den: 1 } });
      const clip: TextClip = { id: "red", timelineStart: 0, durationFrames: 3, text: "WWWW", width: 0.4,
        style: { fontFamily: "Arial", fontSize: 40, color: "#ff0000", bold: true, italic: true, align: "center" },
        transform: { x: 0.25, y: 0.25, scale: 1, opacity: 1 } };
      project.textTracks = [
        { id: "base", name: "Red", order: 0, visible: true, locked: false, clips: [clip] },
        { id: "top", name: "Green", order: 2, visible: true, locked: false, clips: [{ ...clip, id: "green", timelineStart: 1, durationFrames: 1, style: { ...clip.style, color: "#00ff00" } }] },
        { id: "hidden", name: "Hidden", order: 3, visible: false, locked: false, clips: [{ ...clip, id: "hidden-text", durationFrames: 4, style: { ...clip.style, color: "#ffffff" } }] },
      ];
      project.captionCues = [{ id: "srt", start: 0, end: 4, text: "Not burned by default" }];
      const plan = buildRenderPlan(project);
      const ass = captionAss(plan.captionCues ?? [], plan.width, plan.height, plan.textClips);
      await writeFile(path.join(directory, "text.ass"), ass);
      const output = path.join(directory, "text.mp4");
      execFileSync("ffmpeg", buildExportArgs(plan, new Map(), output, undefined, "text.ass"), { cwd: directory, stdio: "pipe" });
      const pixels = execFileSync("ffmpeg", ["-v", "error", "-i", output, "-f", "rawvideo", "-pix_fmt", "rgb24", "-fps_mode", "passthrough", "pipe:1"], { maxBuffer: 8 * 1024 * 1024 });
      const size = 640 * 360 * 3, counts: { red: number; green: number; white: number }[] = [];
      expect(pixels.length / size).toBe(4);
      for (let frame = 0; frame < 4; frame++) {
        const count = { red: 0, green: 0, white: 0 };
        for (let offset = 0; offset < size; offset += 3) {
          const i = frame * size + offset, r = pixels[i]!, g = pixels[i + 1]!, b = pixels[i + 2]!;
          const colored = (r > 140 && g < 80 && b < 80) || (g > 140 && r < 80 && b < 80);
          if (r > 140 && g < 80 && b < 80) count.red++;
          if (g > 140 && r < 80 && b < 80) count.green++;
          if (r > 140 && g > 140 && b > 140) count.white++;
          if (colored) { expect((offset / 3) % 640).toBeLessThan(320); expect(Math.floor(offset / (640 * 3))).toBeLessThan(180); }
        }
        counts.push(count);
      }
      expect(counts.map((count) => count.red > 100)).toEqual([true, false, true, false]);
      expect(counts.map((count) => count.green > 100)).toEqual([false, true, false, false]);
      expect(counts.map((count) => count.white)).toEqual([0, 0, 0, 0]);
      const combined = buildRenderPlan(project, true);
      const combinedAss = captionAss(combined.captionCues!, 640, 360, combined.textClips);
      expect(combinedAss).toContain("Dialogue: 3,0:00:00.00,0:00:00.04,Default");
    } finally { await rm(directory, { recursive: true, force: true }); }
  }, 15_000);
  it("characterizes one-frame captions when the final video is downsampled from 60 to 30 fps", async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "ve-caption-downsample-"));
    try {
      const project = createEmptyProject({
        id: "p", name: "Downsample", width: 640, height: 360, fps: { num: 60, den: 1 },
      });
      project.tracks = [{ id: "a", kind: "audio", order: 0, muted: true, locked: false, clips: [{
        id: "silent", assetId: "unused", timelineStart: 0, sourceIn: 0, sourceOut: 8, speed: 1, audioLinked: true,
      }] }];
      project.captionCues = [
        { id: "even", start: 0, end: 1, text: "First" },
        { id: "odd", start: 3, end: 4, text: "Second" },
        { id: "pair", start: 4, end: 6, text: "Both frames" },
      ];
      const plan = buildRenderPlan(project, true);
      await writeFile(path.join(directory, "captions.ass"), captionAss(plan.captionCues!, plan.width, plan.height));
      function visibility(frameRate: "project" | "30") {
        const settings = resolveExportSettings(project.settings, { ...DEFAULT_EXPORT_SETTINGS, burnCaptions: true, frameRate });
        const output = path.join(directory, frameRate + ".mp4");
        execFileSync("ffmpeg", buildExportArgs(plan, new Map(), output, settings, "captions.ass"), { cwd: directory, stdio: "pipe" });
        const gray = execFileSync("ffmpeg", ["-v", "error", "-i", output, "-pix_fmt", "gray", "-f", "rawvideo", "pipe:1"],
          { maxBuffer: 4 * 1024 * 1024 });
        const size = plan.width * plan.height;
        expect(gray.length % size).toBe(0);
        return Array.from({ length: gray.length / size }, (_, i) =>
          gray.subarray(i * size, (i + 1) * size).some(pixel => pixel > 150));
      }
      expect(visibility("project")).toEqual([true, false, false, true, true, true, false, false]);
      expect(visibility("30")).toEqual([true, false, true, false]);
      const review = planSubtitleOutput(project, { video: true, burnCaptions: true, srt: "off", frameRate: "30" });
      expect(review.issues).toMatchObject([
        { code: "EMPTY_VIDEO" }, // The synthetic black background uses only muted audio.
        { code: "FRAME_RATE_LOSS", entries: [{ id: "odd" }] },
      ]);
    } finally { await rm(directory, { recursive: true, force: true }); }
  }, 15_000);

  it.each([
    { num: 30, den: 1, frameRate: "project" }, { num: 30000, den: 1001, frameRate: "project" },
    { num: 120, den: 1, frameRate: "project" }, { num: 30, den: 1, frameRate: "60" },
  ] as const)("renders literal text at $num/$den fps with output $frameRate, including a black tail", async ({ num, den, frameRate }) => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "ve captions '"));
    try {
      const project = createEmptyProject({ id: "p", name: "Captions", width: 640, height: 360, fps: { num, den } });
      project.tracks = [{ id: "a", kind: "audio", order: 0, muted: true, locked: false, clips: [{
        id: "silent", assetId: "unused", timelineStart: 0, sourceIn: 0, sourceOut: 3, speed: 1, audioLinked: true,
      }] }];
      project.captionCues = [
        { id: "one", start: 1, end: 2, text: "Literal {\\c&H0000FF&} and \\N text" },
        { id: "tail", start: 4, end: 6, text: "Tail\n\u4e16\u754c" },
      ];
      const plan = buildRenderPlan(project, true);
      expect(buildRenderPlan(project).totalFrames).toBe(3);
      expect(plan.totalFrames).toBe(6);
      await writeFile(path.join(directory, "captions.ass"), captionAss(plan.captionCues!, plan.width, plan.height));
      const output = path.join(directory, "output.mp4");
      const settings = resolveExportSettings(project.settings, { ...DEFAULT_EXPORT_SETTINGS, burnCaptions: true, frameRate });
      execFileSync("ffmpeg", buildExportArgs(plan, new Map(), output, settings, "captions.ass"), { cwd: directory, stdio: "pipe" });
      const pixels = execFileSync("ffmpeg", ["-v", "error", "-i", output, "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-fps_mode", "passthrough", "pipe:1"], { maxBuffer: 16 * 1024 * 1024 });
      const frameSize = 640 * 360 * 3;
      const multiplier = frameRate === "60" ? 2 : 1;
      expect(pixels.length / frameSize).toBe(6 * multiplier);
      const visible: number[] = [];
      let red = 0, minY = 360, maxY = 0;
      for (let frame = 0; frame < 6 * multiplier; frame++) {
        let white = 0;
        for (let i = frame * frameSize; i < (frame + 1) * frameSize; i += 3) {
          if (pixels[i]! > 150 && pixels[i + 1]! > 150 && pixels[i + 2]! > 150) {
            white++;
            if (frame === multiplier) {
              const y = Math.floor((i - frame * frameSize) / (640 * 3));
              minY = Math.min(minY, y); maxY = Math.max(maxY, y);
            }
          }
          if (frame === multiplier && pixels[i]! > 150 && pixels[i + 1]! < 50 && pixels[i + 2]! < 50) red++;
        }
        visible.push(white);
      }
      expect(visible.map((count) => count > 50)).toEqual([false, true, false, false, true, true].flatMap((value) => Array<boolean>(multiplier).fill(value)));
      expect(red).toBe(0);
      expect(maxY - minY).toBeLessThan(30);
    } finally { await rm(directory, { recursive: true, force: true }); }
  }, 15_000);
});
