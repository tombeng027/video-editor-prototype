import { spawn } from "node:child_process";

export type FfmpegRun = {
  ffmpegPath: string;
  args: string[];
  cwd?: string;
  /** Expected output length, used to turn FFmpeg's `out_time` into a 0..1 fraction. */
  durationSeconds: number;
  signal: AbortSignal;
  onProgress: (fraction: number) => void;
  frames?: AsyncIterable<Uint8Array>;
};

/** Runs FFmpeg with `-progress pipe:1` already in `args`; rejects with the last stderr line on failure. */
export function runFfmpeg(input: FfmpegRun): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(input.ffmpegPath, input.args, {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
      signal: input.signal,
      cwd: input.cwd,
    });
    let buffer = "";
    let errorTail = "";
    let processError: Error | undefined;
    child.stdin.on("error", error => { if (input.frames) processError ??= error; });
    const feed = async () => {
      try {
        if (input.frames) for await (const frame of input.frames) {
          input.signal.throwIfAborted();
          await new Promise<void>((done, fail) => child.stdin.write(frame, error => error ? fail(error) : done()));
        }
        child.stdin.end();
      } catch (error) {
        processError = error instanceof Error ? error : new Error("Dialogue rendering failed.");
        child.kill();
      }
    };
    const feeding = feed();
    child.stdout.on("data", (chunk: Buffer) => {
      buffer += chunk.toString();
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const m = /^out_time_(?:us|ms)=(\d+)/.exec(line.trim());
        // Both keys are reported in microseconds by ffmpeg.
        if (m && input.durationSeconds > 0) {
          input.onProgress(Math.min(1, Number(m[1]) / 1e6 / input.durationSeconds));
        }
      }
    });
    child.stderr.on("data", (chunk: Buffer) => {
      errorTail = (errorTail + chunk.toString()).slice(-600);
    });
    child.on("error", (e) => { processError = e; });
    child.on("close", async (code) => {
      await feeding;
      if (processError) reject(processError);
      else if (code === 0) resolve();
      else reject(new Error(errorTail.trim().split("\n").pop() || `ffmpeg exited with ${code}`));
    });
  });
}
