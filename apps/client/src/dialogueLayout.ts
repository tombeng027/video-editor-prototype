/** Shared DOM representation for Preview and the isolated measurement page. */
export function dialogueLine(text: string) {
  const node = document.createElement("div");
  node.className = "preview-caption-text";
  node.style.position = "absolute";
  node.style.width = "100%";
  node.textContent = text;
  return node;
}

export function dialogueBox(node: HTMLElement, width: number) {
  return { width: Math.max(width, node.scrollWidth), height: node.scrollHeight };
}
