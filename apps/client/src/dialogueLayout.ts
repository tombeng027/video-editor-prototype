import { dialogueShadow, resolveTimedTextStyle } from "@ve/timeline-core";

export const captionShadow = dialogueShadow.offsets.map(([x, y]) =>
  `${x}px ${y}px ${dialogueShadow.blur}px ${dialogueShadow.color}`).join(", ");

// Preview and the desktop worker share all defaults. Only foreground can vary.
const defaults = resolveTimedTextStyle({ color: "#ffffff", fontFamily: "Arial", align: "center" });
export const captionAppearance = {
  color: defaults.color,
  fontFamily: defaults.fontFamily + ", sans-serif",
  textAlign: defaults.align,
  textShadow: captionShadow,
};

/** Shared DOM representation for Preview and the isolated measurement page. */
export function dialogueLine(text: string, color?: string) {
  const node = document.createElement("div");
  node.className = "preview-caption-text";
  node.style.position = "absolute";
  node.style.width = "100%";
  Object.assign(node.style, captionAppearance);
  if (color) node.style.color = color;
  node.textContent = text;
  return node;
}

export function dialogueBox(node: HTMLElement, width: number) {
  return { width: Math.max(width, node.scrollWidth), height: node.scrollHeight };
}
