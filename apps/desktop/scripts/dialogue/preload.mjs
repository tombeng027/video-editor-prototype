import { ipcRenderer } from "electron";
import { DialogueMeasurementRequestSchema, DialogueImageRequestSchema } from "@ve/schema";
import { measureDialogueBatch } from "../../../client/src/dialogueMeasurement.ts";
import { prepareDialogueDrawing, withDialogueSurface } from "../../../client/src/dialogueRaster.ts";
import { checkRaster } from "./raster.mjs";

// Bundled for the sandboxed measurement page only. Exposes no renderer API.
let checkedRaster = false;
ipcRenderer.on("dialogue:request", async (_, message) => {
  try {
    const request = DialogueMeasurementRequestSchema.or(DialogueImageRequestSchema).parse(message);
    const { signal } = new globalThis.AbortController();
    if ("kind" in request) {
      const drawing = await prepareDialogueDrawing(request.area, request.text, request, signal);
      const rgba = await withDialogueSurface(drawing, request.bytes, signal, async surface => {
        if (surface.width * surface.height * 4 !== request.bytes) throw new Error("Unexpected image size.");
        const pixels = surface.getContext("2d").getImageData(0, 0, surface.width, surface.height);
        return new globalThis.Uint8Array(pixels.data.buffer);
      });
      ipcRenderer.send("dialogue:reply", { token: request.token, rgba });
      return;
    }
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
