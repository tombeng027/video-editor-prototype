import { dialogueBatchSize, type DialogueMeasurementRequest } from "@ve/timeline-core";
import { dialogueBox, dialogueLine } from "./dialogueLayout.js";

async function waitForFonts(signal: AbortSignal) {
  // FontFaceSet.check alone can succeed when the browser substitutes a missing family.
  const face = new FontFace("Dialogue Arial check", 'local("Arial Bold"), local("Arial-BoldMT")');
  let cancel!: () => void;
  const interrupted = new Promise<never>((_, reject) => {
    cancel = () => reject(signal.reason);
    signal.addEventListener("abort", cancel, { once: true });
  });
  try {
    await Promise.race([Promise.all([face.load(), document.fonts.ready]), interrupted]);
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

/** Trusted, typed requests only. The isolated document must load the Preview stylesheet.
 * No playhead, visible editor, project access or rendering side effects are required. */
export async function withDialogueLayout<T>(
  request: Pick<DialogueMeasurementRequest, "area" | "texts" | "colors">, signal: AbortSignal, read: (nodes: HTMLDivElement[]) => T,
) {
  signal.throwIfAborted();
  const { texts, area: { width, height, fontSize } } = request;
  if (!texts.length || texts.length > dialogueBatchSize ||
      !Number.isSafeInteger(width) || width < 1 || !Number.isSafeInteger(height) || height < 1 ||
      !Number.isFinite(fontSize) || fontSize <= 0) {
    throw new RangeError("Invalid Dialogue measurement batch.");
  }
  const layer = document.createElement("div");
  layer.className = "preview-caption-layout";
  Object.assign(layer.style, {
    position: "fixed", visibility: "hidden", pointerEvents: "none",
    width: width + "px", height: height + "px", fontSize: fontSize + "px",
  });
  const nodes = texts.map((text, index) => dialogueLine(text, request.colors?.[index] ?? undefined));
  layer.append(...nodes);
  document.body.append(layer);
  try {
    const style = getComputedStyle(nodes[0]!);
    if (style.whiteSpace !== "pre-wrap" || style.overflowWrap !== "anywhere" ||
        !style.fontFamily.startsWith("Arial") || style.fontWeight !== "600") {
      throw new Error("Dialogue Preview typography is unavailable.");
    }
    await waitForFonts(signal);
    signal.throwIfAborted();
    if (layer.clientWidth !== width) throw new Error("Dialogue layout is unavailable.");
    return read(nodes);
  } finally {
    layer.remove();
  }
}

export async function measureDialogueBatch(request: DialogueMeasurementRequest, signal: AbortSignal) {
  if (!request.token) throw new RangeError("Invalid Dialogue measurement batch.");
  return withDialogueLayout(request, signal, nodes => {
    const boxes = nodes.map((node, index) => {
      const size = dialogueBox(node, request.area.width);
      if (!size.height || node.clientWidth !== request.area.width) throw new Error("Incomplete Dialogue layout.");
      return { index, ...size };
    });
    return { token: request.token, boxes };
  });
}
