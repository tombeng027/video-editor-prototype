import { dialogueShadow } from "@ve/timeline-core";

export const captionShadow = dialogueShadow.offsets.map(([x, y]) =>
  `${x}px ${y}px ${dialogueShadow.blur}px ${dialogueShadow.color}`).join(", ");

/** Shared DOM representation for Preview and the isolated measurement page. */
export function dialogueLine(text: string) {
  const node = document.createElement("div");
  node.className = "preview-caption-text";
  node.style.position = "absolute";
  node.style.width = "100%";
  node.style.textShadow = captionShadow;
  node.textContent = text;
  return node;
}

export function dialogueBox(node: HTMLElement, width: number) {
  return { width: Math.max(width, node.scrollWidth), height: node.scrollHeight };
}
