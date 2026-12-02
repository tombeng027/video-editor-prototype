import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ForwardedRef } from "react";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import {
  $createParagraphNode, $createTextNode, $getRoot, $getSelection, $isElementNode, $isLineBreakNode,
  $isRangeSelection, $isTextNode, $setSelection, COMMAND_PRIORITY_HIGH, FORMAT_TEXT_COMMAND,
  KEY_ENTER_COMMAND, KEY_ESCAPE_COMMAND, ParagraphNode, TextNode,
  type LexicalNode, type RangeSelection, type TextFormatType,
} from "lexical";
import { textRuns, withTextRuns, type TextClip, type TextRun } from "@ve/schema";

type Props = {
  clip: TextClip; label: string; disabled?: boolean; autoFocus?: boolean;
  invalid?: boolean; describedBy?: string; onChange: (clip: TextClip) => void;
  onFinish?: () => void; onCancel?: () => void;
};
export type RichTextHandle = { snapshot: () => TextClip; focus: () => void };

function $readRuns(clip: TextClip): TextRun[] {
  const runs: TextRun[] = [];
  const append = (node: LexicalNode) => {
    if ($isTextNode(node)) runs.push({ text: node.getTextContent(), bold: node.hasFormat("bold"), italic: node.hasFormat("italic") });
    else if ($isLineBreakNode(node)) runs.push({ text: "\n", bold: false, italic: false });
    else if ($isElementNode(node)) node.getChildren().forEach(append);
  };
  $getRoot().getChildren().forEach((node, index) => {
    if (index) {
      const previous = runs[runs.length - 1];
      runs.push({ text: "\n", bold: previous?.bold ?? clip.style.bold, italic: previous?.italic ?? clip.style.italic });
    }
    append(node);
  });
  return runs;
}

function $initialize(clip: TextClip) {
  const root = $getRoot();
  root.clear();
  let paragraph = $createParagraphNode();
  root.append(paragraph);
  for (const run of textRuns(clip)) {
    run.text.replace(/\r\n?/g, "\n").split("\n").forEach((part, index) => {
      if (index) { paragraph = $createParagraphNode(); root.append(paragraph); }
      if (!part) return;
      const node = $createTextNode(part);
      if (run.bold) node.toggleFormat("bold");
      if (run.italic) node.toggleFormat("italic");
      paragraph.append(node);
    });
  }
}

const unsupportedFormats: TextFormatType[] = [
  "underline", "strikethrough", "highlight", "code", "subscript", "superscript", "lowercase", "uppercase", "capitalize",
];
function EditingPlugin({ props, handle }: { props: Props; handle: ForwardedRef<RichTextHandle> }) {
  const [editor] = useLexicalComposerContext();
  const current = useRef(props);
  current.current = props;
  const savedSelection = useRef<RangeSelection | null>(null);
  const initial = withTextRuns(props.clip, textRuns(props.clip));
  const lastContent = useRef(JSON.stringify({ text: initial.text, runs: initial.runs }));
  const [format, setFormat] = useState<{ bold: boolean | "mixed"; italic: boolean | "mixed" }>(() => {
    const runs = textRuns(props.clip);
    const state = (type: "bold" | "italic") => runs.every((run) => run[type]) ? true : runs.some((run) => run[type]) ? "mixed" : false;
    return { bold: state("bold"), italic: state("italic") };
  });
  useImperativeHandle(handle, () => ({
    snapshot: () => editor.read("pending", () => withTextRuns(current.current.clip, $readRuns(current.current.clip))),
    focus: () => { editor.getRootElement()?.focus({ preventScroll: true }); editor.focus(); },
  }), [editor]);
  useEffect(() => { editor.setEditable(!props.disabled); }, [editor, props.disabled]);
  useEffect(() => {
    if (props.autoFocus) {
      editor.getRootElement()?.focus({ preventScroll: true });
      editor.focus(undefined, { defaultSelection: "rootEnd" });
    }
  }, [editor, props.autoFocus]);
  useEffect(() => {
    const unregister = [
      editor.registerNodeTransform(TextNode, (node) => {
        for (const item of unsupportedFormats) if (node.hasFormat(item)) node.toggleFormat(item);
        if (node.getStyle()) node.setStyle("");
      }),
      editor.registerNodeTransform(ParagraphNode, (node) => {
        if (node.getIndent()) node.setIndent(0);
        if (node.getFormat()) node.setFormat("");
      }),
      editor.registerCommand(FORMAT_TEXT_COMMAND, (type) => type !== "bold" && type !== "italic", COMMAND_PRIORITY_HIGH),
      editor.registerCommand(KEY_ENTER_COMMAND, (event) => {
        if (!event || event.isComposing || !(event.ctrlKey || event.metaKey) || !current.current.onFinish) return false;
        event.preventDefault(); current.current.onFinish(); return true;
      }, COMMAND_PRIORITY_HIGH),
      editor.registerCommand(KEY_ESCAPE_COMMAND, (event) => {
        if (event.isComposing || !current.current.onCancel) return false;
        event.preventDefault(); event.stopPropagation(); current.current.onCancel(); return true;
      }, COMMAND_PRIORITY_HIGH),
      editor.registerUpdateListener(({ editorState, dirtyElements, dirtyLeaves }) => {
        editorState.read(() => {
          const selection = $getSelection();
          if ($isRangeSelection(selection)) {
            savedSelection.current = selection.clone();
            const [start, end] = selection.getStartEndPoints();
            const nodes = selection.isCollapsed() ? [] : selection.getNodes().filter($isTextNode).filter((node) =>
              !(start.type === "text" && start.key === node.getKey() && start.offset === node.getTextContentSize()) &&
              !(end.type === "text" && end.key === node.getKey() && end.offset === 0));
            const state = (type: "bold" | "italic") => {
              if (!nodes.length) return selection.hasFormat(type);
              const count = nodes.filter((node) => node.hasFormat(type)).length;
              return count === 0 ? false : count === nodes.length ? true : "mixed";
            };
            setFormat({ bold: state("bold"), italic: state("italic") });
          }
          if (dirtyElements.size || dirtyLeaves.size) {
            const next = withTextRuns(current.current.clip, $readRuns(current.current.clip));
            const content = JSON.stringify({ text: next.text, runs: next.runs });
            if (content !== lastContent.current) { lastContent.current = content; current.current.onChange(next); }
          }
        });
      }),
    ];
    return () => unregister.forEach((remove) => remove());
  }, [editor]);
  const toggle = (type: "bold" | "italic") => {
    editor.update(() => {
      if (savedSelection.current) $setSelection(savedSelection.current.clone());
      const currentSelection = $getSelection();
      const selection = $isRangeSelection(currentSelection) ? currentSelection : $getRoot().selectEnd();
      if (format[type] === "mixed" && selection.hasFormat(type)) selection.toggleFormat(type);
      selection.formatText(type);
    });
    editor.focus();
  };
  return <div className="text-format-toolbar" role="group" aria-label="Text style">
    <button type="button" className="text-style-bold" aria-label="Bold" aria-pressed={format.bold} disabled={props.disabled}
      onPointerDown={(event) => event.preventDefault()} onClick={() => toggle("bold")}>Bold</button>
    <button type="button" className="text-style-italic" aria-label="Italic" aria-pressed={format.italic} disabled={props.disabled}
      onPointerDown={(event) => event.preventDefault()} onClick={() => toggle("italic")}>Italic</button>
  </div>;
}

export const RichTextEditor = forwardRef<RichTextHandle, Props>(function RichTextEditor(props, ref) {
  const [initialConfig] = useState(() => ({
    namespace: "VideoEditorText",
    editable: !props.disabled,
    theme: { text: { bold: "rich-text-bold", italic: "rich-text-italic" } },
    editorState: () => $initialize(props.clip),
    onError: (error: Error) => { throw error; },
  }));
  return <div className="rich-text-editor">
    <LexicalComposer initialConfig={initialConfig}>
      <RichTextPlugin contentEditable={<ContentEditable className="rich-text-content" aria-label={props.label}
        aria-multiline="true" aria-invalid={props.invalid} aria-describedby={props.describedBy} spellCheck={false}
        onKeyDown={(event) => event.stopPropagation()} />} ErrorBoundary={LexicalErrorBoundary} />
      <EditingPlugin props={props} handle={ref} />
      <HistoryPlugin />
    </LexicalComposer>
  </div>;
});
