import type { DialogueMeasurer } from "./dialogueMeasurement.js";
import type { DialogueImageRequest, DialogueMeasurementRequest } from "@ve/schema";

/** A desktop engine retains its IPC transport between deliveries. */
export function openDialogueChannel(reusable = false) {
  if (!process.connected || !process.send) throw new Error("No Dialogue channel.");
  const loss = new AbortController();
  let pending: { resolve(value: unknown): void; token: string } | undefined;
  function close() {
    if (loss.signal.aborted) return;
    process.off("disconnect", close);
    process.off("message", receive);
    loss.abort(new Error("Dialogue worker disconnected."));
    if (process.connected && reusable) process.send?.({ type: "release-dialogue" }, () => {});
    else if (process.connected) process.disconnect?.();
  }
  function receive(message: unknown) {
    if (!pending || !message || typeof message !== "object" ||
        !("token" in message) || message.token !== pending.token) {
      close();
      return;
    }
    pending.resolve(message);
  }
  process.once("disconnect", close);
  process.on("message", receive);
  function send(request: DialogueMeasurementRequest | DialogueImageRequest, signal: AbortSignal) {
    signal.throwIfAborted();
    loss.signal.throwIfAborted();
    if (pending) throw new Error("Dialogue request already in progress.");
    return new Promise<unknown>((resolve, reject) => {
      const cancel = () => { cleanup(); reject(signal.reason ?? loss.signal.reason); close(); };
      const cleanup = () => {
        pending = undefined;
        signal.removeEventListener("abort", cancel);
        loss.signal.removeEventListener("abort", cancel);
      };
      signal.addEventListener("abort", cancel, { once: true });
      loss.signal.addEventListener("abort", cancel, { once: true });
      pending = { token: request.token, resolve(value) { cleanup(); resolve(value); } };
      try {
        process.send!(request, error => { if (error) close(); });
      } catch (error) {
        cleanup();
        close();
        reject(error);
      }
    });
  }
  return { lost: loss.signal, close, measure: send, image: send } satisfies DialogueMeasurer & {
    close(): void; image: typeof send;
  };
}
