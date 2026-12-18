import { ipcRenderer } from "electron";
import { DialogueMeasurementRequestSchema } from "@ve/schema";
import { measureDialogueBatch } from "../../../client/src/dialogueMeasurement.ts";
import { checkRaster } from "./raster.mjs";

// Bundled for the sandboxed measurement page only. Exposes no renderer API.
let checkedRaster = false;
ipcRenderer.on("dialogue:measure", async (_, message) => {
  try {
    const request = DialogueMeasurementRequestSchema.parse(message);
    const { signal } = new globalThis.AbortController();
    const reply = await measureDialogueBatch(request, signal);
    if (!checkedRaster) {
      await checkRaster(request, reply.boxes, signal);
      checkedRaster = true;
    }
    ipcRenderer.send("dialogue:reply", reply);
  } catch (error) {
    ipcRenderer.send("smoke:failure", String(error));
    ipcRenderer.send("dialogue:reply", null);
  }
});
