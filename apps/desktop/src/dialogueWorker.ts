import type { ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { BrowserWindow, type IpcMainEvent } from "electron";
import {
  DialogueImageRequestSchema, DialogueImageReplySchema,
  DialogueMeasurementReplySchema, DialogueMeasurementRequestSchema,
} from "@ve/schema";

/** One dedicated engine child and at most one hidden page per delivery.
 * Both paths are supplied by the trusted launcher, never by a measurement. */
export function bindDialogueWorker(child: ChildProcess, page: string, preload: string) {
  let win: BrowserWindow | undefined;
  let token: string | undefined;
  let imageBytes: number | undefined;
  let closed = false;
  const url = pathToFileURL(page).href;

  function close() {
    if (closed) return;
    closed = true;
    child.off("message", receive);
    child.off("disconnect", close);
    child.off("exit", close);
    child.off("error", close);
    if (win && !win.isDestroyed()) win.destroy();
    if (child.connected) child.disconnect();
  }

  function reply(event: IpcMainEvent, value: unknown) {
    if (closed) return;
    const parsed = imageBytes ? DialogueImageReplySchema.safeParse(value) : DialogueMeasurementReplySchema.safeParse(value);
    if (!win || event.senderFrame !== win.webContents.mainFrame || event.senderFrame.url !== url ||
        !parsed.success || parsed.data.token !== token || !child.connected ||
        ("rgba" in parsed.data && (parsed.data.rgba.byteLength !== imageBytes ||
          parsed.data.rgba.buffer.byteLength !== imageBytes))) {
      close();
      return;
    }
    token = undefined;
    imageBytes = undefined;
    try {
      child.send(parsed.data, error => { if (error) close(); });
    } catch {
      close();
    }
  }

  async function deliver(message: unknown) {
    if (closed || token) throw new Error("Unexpected Dialogue request.");
    const request = DialogueMeasurementRequestSchema.or(DialogueImageRequestSchema).parse(message);
    token = request.token;
    imageBytes = "bytes" in request ? request.bytes : undefined;
    if (!win) {
      win = new BrowserWindow({
        show: false,
        webPreferences: { preload, sandbox: true, contextIsolation: true, nodeIntegration: false,
          partition: "dialogue-" + randomUUID() },
      });
      const contents = win.webContents;
      contents.setWindowOpenHandler(() => ({ action: "deny" }));
      contents.on("will-navigate", event => event.preventDefault());
      contents.once("render-process-gone", close);
      contents.once("destroyed", close);
      contents.ipc.on("dialogue:reply", reply);
      await win.loadURL(url);
    }
    if (!closed) win.webContents.send("dialogue:request", request);
  }

  function receive(message: unknown) {
    void deliver(message).catch(close);
  }
  child.on("message", receive);
  child.once("disconnect", close);
  child.once("exit", close);
  child.once("error", close);
  if (!child.connected) close();
  return close;
}
