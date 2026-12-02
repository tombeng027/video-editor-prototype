import { act } from "@testing-library/react";
import { beforeAll } from "vitest";
import { $createParagraphNode, $createTextNode, $getRoot, getNearestEditorFromDOMNode } from "lexical";

beforeAll(() => {
  // jsdom has no layout; real caret/selection geometry is checked in the browser.
  if (!Range.prototype.getBoundingClientRect) Object.defineProperty(Range.prototype, "getBoundingClientRect", {
    configurable: true, value: () => new DOMRect(),
  });
  if (!Range.prototype.getClientRects) Object.defineProperty(Range.prototype, "getClientRects", {
    configurable: true, value: () => [],
  });
});

export function replaceRichText(element: HTMLElement, value: string) {
  const editor = getNearestEditorFromDOMNode(element);
  if (!editor) throw new Error("Expected a mounted rich-text editor.");
  act(() => editor.update(() => {
    const root = $getRoot();
    root.clear();
    for (const line of value.split("\n")) {
      const paragraph = $createParagraphNode();
      if (line) paragraph.append($createTextNode(line));
      root.append(paragraph);
    }
    root.selectEnd();
  }, { discrete: true }));
}

export function selectRichText(element: HTMLElement, start?: number, end?: number) {
  const editor = getNearestEditorFromDOMNode(element);
  if (!editor) throw new Error("Expected a mounted rich-text editor.");
  act(() => editor.update(() => {
    const root = $getRoot();
    if (start === undefined) root.select(0, root.getChildrenSize());
    else {
      const node = root.getAllTextNodes()[0];
      if (!node) throw new Error("Expected text to select.");
      node.select(start, end ?? start);
    }
  }, { discrete: true }));
}
