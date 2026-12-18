import { ipcRenderer } from "electron";
import { DialogueMeasurementRequestSchema } from "@ve/schema";
import { measureDialogueBatch } from "../../../client/src/dialogueMeasurement.ts";

// Bundled for the sandboxed measurement page only. Exposes no renderer API.
ipcRenderer.on("dialogue:measure", async (_, message) => {
  try {
    const request = DialogueMeasurementRequestSchema.parse(message);
    const reply = await measureDialogueBatch(request, new globalThis.AbortController().signal);
    ipcRenderer.send("dialogue:reply", reply);
  } catch {
    ipcRenderer.send("dialogue:reply", null);
  }
});
