import { z } from "zod";
import { ClipAnimationsSchema } from "@ve/schema";
import metadata from "../package.json";
import { timeoutState } from "./previewErrors.js";

const positive = z.int().positive();
const contextSchema = z.strictObject({
  fps: z.strictObject({ num: positive, den: positive }),
  width: positive, height: positive,
  experiments: z.strictObject({
    endFrame: z.boolean(), conservativeEndFrame: z.boolean(), segments: z.boolean(),
    timings: z.boolean().optional(), warmPlayback: z.boolean().optional(),
  }).optional(),
});
const player = z.enum(["audio", "video"]);
const eventSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.enum(["marker", "play", "pause", "seek"]) }),
  z.strictObject({ kind: z.literal("select"), clip: positive, initial: z.literal(true).optional() }),
  z.strictObject({ kind: z.literal("animation"), clip: positive, operation: positive,
    settings: z.union([ClipAnimationsSchema, z.literal("custom"), z.literal("removed")]) }),
  z.strictObject({ kind: z.literal("outcome"), operation: positive,
    result: z.enum(["applied", "rejected", "cancelled", "unconfirmed"]) }),
  z.strictObject({ kind: z.enum(["wait", "start", "recovered", "retry", "started", "cancelled", "start-failed"]),
    player, operation: positive }),
  z.strictObject({ kind: z.literal("PREVIEW_READY_TIMEOUT"), operation: positive, state: timeoutState }),
]);
const recordSchema = z.strictObject({ frame: z.int().nonnegative(), event: eventSchema });
type Event = z.infer<typeof eventSchema>;
type Context = z.infer<typeof contextSchema>;
const MAX_EVENTS = 5000;
const MAX_BYTES = 5_000_000;

// An emitter belongs to one Start. Capture it when work begins, never look up
// the latest emitter when an asynchronous callback completes.
export type Capture = {
  emit: (frame: number, event: Event) => void;
  operation: () => number;
  clip: (key: string) => number;
};

export function createDiagnosticRecorder(now = () => performance.now(), limits = { events: MAX_EVENTS, bytes: MAX_BYTES }) {
  const capacity = Math.min(MAX_EVENTS, positive.parse(limits.events));
  const budget = Math.min(MAX_BYTES, positive.parse(limits.bytes));
  const encoder = new TextEncoder();
  const ring: { line: string; size: number; bookmark: boolean }[] = [];
  let head = 0, count = 0, bytes = 0, dropped = 0, expired = 0, invalid = 0;
  let sequence = 0, elapsed = 0, started = 0, fault = false;
  let context: Context | undefined;
  let active: Capture | undefined;
  const aliases = new Map<string, number>();

  function tick() {
    const delta = Math.floor(now() - started);
    if (!Number.isSafeInteger(delta)) throw new Error("Clock unavailable");
    elapsed = Math.max(elapsed, delta);
  }
  function stop() {
    if (!active) return;
    active = undefined;
    aliases.clear();
    try { tick(); } catch { fault = true; }
  }
  function clear() {
    stop();
    ring.length = 0;
    context = undefined;
    head = count = bytes = dropped = expired = invalid = sequence = elapsed = 0;
    fault = false;
  }
  function append(frame: number, event: Event) {
    const parsed = recordSchema.safeParse({ frame, event });
    if (!parsed.success) { invalid++; return; }
    tick();
    const kind = parsed.data.event.kind;
    const bookmark = kind === "marker" || kind === "PREVIEW_READY_TIMEOUT" || kind === "start-failed"
      || (parsed.data.event.kind === "outcome" && parsed.data.event.result === "rejected");
    const line = JSON.stringify({ seq: ++sequence, ms: elapsed, ...parsed.data, bookmark });
    const size = encoder.encode(line).length + 1;
    if (size > budget) { dropped++; if (bookmark) expired++; return; }
    while (count === capacity || bytes + size > budget) {
      const old = ring[head]!;
      bytes -= old.size;
      if (old.bookmark) expired++;
      delete ring[head];
      head = (head + 1) % capacity;
      count--;
      dropped++;
    }
    ring[(head + count) % capacity] = { line, size, bookmark };
    bytes += size;
    count++;
  }
  function start(input: Context): Capture | undefined {
    // Require an explicit Clear before replacing a stopped report.
    if (context) return;
    try {
      const parsed = contextSchema.safeParse(input);
      if (!parsed.success) return;
      started = now();
      tick();
      context = parsed.data;
      let operation = 0;
      const session: Capture = {
        operation: () => active === session ? ++operation : 0,
        clip(key) {
          if (active !== session || typeof key !== "string" || !key || key.length > 256) return 0;
          const known = aliases.get(key);
          if (known) return known;
          if (aliases.size >= MAX_EVENTS) return 0;
          const id = aliases.size + 1;
          aliases.set(key, id);
          return id;
        },
        emit(frame, event) {
          if (active !== session) return;
          try { append(frame, event); } catch { invalid++; fault = true; stop(); }
        },
      };
      active = session;
      return session;
    } catch { fault = true; return; }
  }
  function status() {
    if (active) {
      try { tick(); } catch { fault = true; stop(); }
    }
    return { recording: !!active, hasReport: !!context, elapsed, count, bytes, dropped, expired, invalid, fault };
  }
  function review() {
    if (!context || active) return "";
    const lines = [JSON.stringify({ schema: 1, client: metadata.version, revision: "unknown",
      ...context, experiments: context.experiments ?? "unknown", ...status() })];
    for (let i = 0; i < count; i++) lines.push(ring[(head + i) % capacity]!.line);
    return lines.join("\n");
  }
  return { start, stop, clear, status, review, get current() { return active; } };
}
