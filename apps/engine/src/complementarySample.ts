import { spawn } from "node:child_process";
import type { FastifyInstance } from "fastify";
import { COMPLEMENTARY_SHAKE_FRACTION, COMPLEMENTARY_TINT_AMOUNT, CREATOR_LAYOUTS,
  ComplementarySampleRequestSchema, complementaryShakeAxis, complementaryWindow,
  type ClipAnimations, type ComplementaryExperiment, type ComplementarySampleRequest } from "@ve/schema";
import { animationExpressions } from "./animationExpressions.js";

const WIDTH = 640, HEIGHT = 360, FRAMES = 90;

function strengthExpression(animation: ClipAnimations, effects: ComplementaryExperiment, kind: "shake" | "tint", frame: string,
  axis?: "x" | "y") {
  const terms = (["entrance", "exit"] as const).flatMap((phase) => {
    if (axis && complementaryShakeAxis(animation, phase) !== axis) return [];
    const window = complementaryWindow(animation, FRAMES, phase, effects[phase][kind]);
    if (!window) return [];
    const p = `((${frame}-${window.start})/${window.end - window.start})`;
    const smooth = `(${p}*${p}*(3-2*${p}))`;
    const oscillation = kind === "shake" && window.end - window.start !== 1 ? `*sin(${frame}*PI/2)` : "";
    return [`(if(between(${frame},${window.start},${window.end}),${window.entering ? `1-${smooth}` : smooth},0)${oscillation})`];
  });
  return terms.length ? `(${terms.join("+")})` : "0";
}

export function complementarySampleArgs(request: ComplementarySampleRequest): string[] {
  const regions = CREATOR_LAYOUTS[request.layout];
  const chains = [
    `color=c=0x101216:s=${WIDTH}x${HEIGHT}:r=30,format=rgba,trim=end_frame=${FRAMES}[base]`,
    `color=c=black:s=${WIDTH}x${HEIGHT}:r=30,format=rgba,colorchannelmixer=aa=0,` +
      `drawbox=x=64:y=36:w=512:h=288:color=0xa5d7ed:t=fill:replace=1,` +
      `drawbox=x=320:y=108:w=192:h=144:color=0x547d89:t=fill:replace=1,trim=end_frame=${FRAMES}[source]`,
  ];
  if (regions.length > 1) chains.push(`[source]split=${regions.length}${regions.map((_, i) => `[source${i}]`).join("")}`);
  let background = "base";
  regions.forEach((region, i) => {
    const left = Math.round(region.x * WIDTH), top = Math.round(region.y * HEIGHT);
    const width = Math.round((region.x + region.width) * WIDTH) - left;
    const height = Math.round((region.y + region.height) * HEIGHT) - top;
    const base = { x: region.x + region.width / 2, y: region.y + region.height / 2, scale: 1, opacity: 1 };
    const animation = request.animations[i]!;
    const effects = request.effects[i]!;
    const size = animationExpressions(animation, FRAMES, 0, "n", base);
    const alpha = animationExpressions(animation, FRAMES, 0, "N", base);
    const position = animationExpressions(animation, FRAMES, 0, "n-1", base);
    const tint = `(${COMPLEMENTARY_TINT_AMOUNT}*${strengthExpression(animation, effects, "tint", "N")})`;
    const shake = (axis: "x" | "y") =>
      `${WIDTH * COMPLEMENTARY_SHAKE_FRACTION}*${strengthExpression(animation, effects, "shake", "(n-1)", axis)}`;
    const source = regions.length > 1 ? `source${i}` : "source";
    chains.push(`[${source}]crop=${width}:${height}:${left}:${top}:exact=1,format=gbrap,` +
      `geq=r='r(X,Y)*(1-${tint})+255*${tint}':g='g(X,Y)*(1-${tint})':b='b(X,Y)*(1-${tint})':` +
      `a='alpha(X,Y)*${alpha.opacity}',` +
      `scale=w='max(1,round(${width}*${size.scale}))':h='max(1,round(${height}*${size.scale}))':eval=frame,format=rgba[part${i}]`);
    chains.push(`[${background}][part${i}]overlay=x='${WIDTH}*${position.x}-overlay_w/2+${shake("x")}':` +
      `y='${HEIGHT}*${position.y}-overlay_h/2+${shake("y")}':eval=frame:eof_action=pass:shortest=1:format=auto[result${i}]`);
    background = `result${i}`;
  });
  chains.push(`[${background}]format=yuv420p[out]`);
  return ["-hide_banner", "-loglevel", "error", "-filter_complex_threads", "1",
    "-filter_complex", chains.join(";"), "-map", "[out]", "-frames:v", String(FRAMES),
    "-an", "-c:v", "libx264", "-threads", "1", "-pix_fmt", "yuv420p",
    "-movflags", "frag_keyframe+empty_moov", "-f", "mp4", "pipe:1"];
}

function renderSample(ffmpegPath: string, request: ComplementarySampleRequest, controller: AbortController): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => controller.abort(), 120000);
    const child = spawn(ffmpegPath, complementarySampleArgs(request), {
      stdio: ["ignore", "pipe", "pipe"], windowsHide: true, signal: controller.signal,
    });
    const chunks: Buffer[] = [];
    let size = 0;
    let error = "";
    let failure: Error | undefined;
    child.stdout.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > 8 * 1024 * 1024) {
        failure = new Error("Synthetic export exceeded its memory limit.");
        controller.abort();
      } else chunks.push(chunk);
    });
    child.stderr.on("data", (chunk: Buffer) => { error = (error + chunk.toString()).slice(-2000); });
    child.on("error", (cause) => { failure ??= cause; });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (failure) reject(failure);
      else if (code !== 0 || !size) reject(new Error(error || `FFmpeg exited with code ${code} without a sample.`));
      else resolve(Buffer.concat(chunks));
    });
  });
}

export function registerComplementarySample(app: FastifyInstance, ffmpegPath: string) {
  let active: { controller: AbortController; done: Promise<Buffer> } | undefined;
  app.post("/experiments/complementary-sample", async (req, reply) => {
    const parsed = ComplementarySampleRequestSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: { code: "INVALID_REQUEST", message: "Invalid synthetic animation settings." } });
    if (active) return reply.code(409).send({ error: { code: "EXPERIMENT_BUSY", message: "A synthetic sample export is already running." } });
    const controller = new AbortController();
    const cancelDisconnected = () => { if (!reply.raw.writableFinished) controller.abort(); };
    reply.raw.once("close", cancelDisconnected);
    const done = renderSample(ffmpegPath, parsed.data, controller);
    active = { controller, done };
    try {
      const output = await done;
      return reply.header("content-type", "video/mp4").header("cache-control", "no-store").send(output);
    } catch (error) {
      if (controller.signal.aborted && reply.raw.destroyed) return reply;
      throw error;
    } finally {
      reply.raw.removeListener("close", cancelDisconnected);
      active = undefined;
    }
  });
  app.addHook("onClose", async () => {
    if (!active) return;
    active.controller.abort();
    await Promise.allSettled([active.done]);
  });
}
