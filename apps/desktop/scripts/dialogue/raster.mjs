import { prepareDialogueDrawing, withDialogueSurface } from "../../../client/src/dialogueRaster.ts";

/** Exercise the padded shadow and foreground passes. No pixels leave the page. */
export async function checkRaster(request, boxes, signal) {
  const sentence = "A long reply with many words that should wrap automatically across multiple lines at the current width.";
  const fixtures = [
    [request.texts[0], boxes[0], [57, 131]],
    [request.texts[1], boxes[1], [57, 131]],
    [sentence, { width: 950, height: 297 }, [57, 131, 206, 280]],
    ["First\n\nThird", { width: 950, height: 223 }, [57, 206]],
    ["<b>literal</b>", { width: 950, height: 74 }, [57]],
    ["W".repeat(93), { width: 950, height: 446 }, [57, 131, 206, 280, 354, 428]],
  ];
  for (const [text, size, expected] of fixtures) {
    const drawing = await prepareDialogueDrawing(request.area, text, size, signal);
    if (drawing.lines.map(line => line.baseline).join() !== expected.join() ||
        drawing.lines.map(line => line.text).join("") !== text.replaceAll("\n", "")) {
      throw new Error("Unexpected Dialogue baselines " + drawing.lines.map(line => line.baseline).join());
    }
    let used;
    const bytes = (size.width + 12) * (size.height + 12) * 4;
    await withDialogueSurface(drawing, bytes, signal, async (surface, padding) => {
      used = surface;
      if (padding !== 6 || surface.width * surface.height * 4 !== bytes) throw new Error("Unexpected shadow budget.");
      const { data } = surface.getContext("2d").getImageData(0, 0, surface.width, surface.height);
      let shadow = false;
      for (let i = 0; i < data.length; i += 4) {
        if (!data[i + 3]) continue;
        const x = i / 4 % surface.width, y = Math.floor(i / 4 / surface.width);
        if (!x || !y || x === surface.width - 1 || y === surface.height - 1) throw new Error("Clipped shadow.");
        if (data[i] < 32 && data[i + 3] > 64) shadow = true;
      }
      if (!shadow) throw new Error("Missing shadow.");
      for (const baseline of expected) {
        const from = (padding + baseline - 30) * surface.width * 4;
        if (!data.subarray(from, from + surface.width * 4).some((byte, i) => i % 4 === 3 && byte > 128)) {
          throw new Error("Missing Dialogue ink.");
        }
      }
      if (text.includes("\n\n") && data.subarray((padding + 80) * surface.width * 4, (padding + 135) * surface.width * 4).some(Boolean)) {
        throw new Error("Expected an empty interior line.");
      }
    });
    if (used.width || used.height) throw new Error("Dialogue surface retained.");
  }
  let rejected = false;
  try {
    await prepareDialogueDrawing(request.area, request.texts[0], { ...boxes[0], height: 1 }, signal);
  } catch (error) {
    rejected = String(error).includes("layout changed");
  }
  if (!rejected) throw new Error("Accepted stale measurement.");
}
