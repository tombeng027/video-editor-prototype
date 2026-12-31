import type { Command } from "@ve/schema";
import type { PlayheadClock } from "./clock.js";
import type { Capture } from "./diagnosticRecorder.js";
import type { PreviewTimeout } from "./previewErrors.js";

// Each editor owns a clock. No global input, tick, or media listeners.
const sessions = new WeakMap<PlayheadClock, Capture>();
export function observeTransport(clock: PlayheadClock, capture: Capture) {
  sessions.set(clock, capture);
  let playing = clock.playing;
  const play = clock.onPlayRequest(() => {
    playing = true;
    capture.emit(clock.frame, { kind: "play" });
  });
  const state = clock.onState(() => {
    if (playing && !clock.playing) capture.emit(clock.frame, { kind: "pause" });
    playing = clock.playing;
  });
  return () => {
    play();
    state();
    if (sessions.get(clock) === capture) sessions.delete(clock);
  };
}

export function captureFor(clock: PlayheadClock) {
  return sessions.get(clock);
}

export function animationAttempt(clock: PlayheadClock, command: Command | undefined) {
  if (command?.type !== "SetClipAnimations") return;
  const capture = sessions.get(clock);
  if (!capture) return;
  const operation = capture.operation();
  capture.emit(clock.frame, { kind: "animation", operation, clip: capture.clip(command.clipId),
    settings: command.regionalAnimation ? "custom" : command.animations ?? "removed" });
  return (result: "applied" | "rejected" | "unconfirmed") =>
    capture.emit(clock.frame, { kind: "outcome", operation, result });
}

export function mediaAttempt(clock: PlayheadClock, player: "audio" | "video", kind: "wait" | "start" | "retry") {
  const capture = sessions.get(clock);
  if (!capture) return;
  const operation = capture.operation();
  capture.emit(clock.frame, { kind, player, operation });
  return (result: "recovered" | "started" | "cancelled" | "start-failed" | PreviewTimeout) => {
    if (typeof result === "string") capture.emit(clock.frame, { kind: result, operation, player });
    else capture.emit(clock.frame, { kind: "PREVIEW_READY_TIMEOUT", operation, state: result });
  };
}
