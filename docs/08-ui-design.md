# 8. UI Design

[Back to index](./README.md)

**Status:** target UX, not a current feature inventory. Current UI has landing/create/open, resizable panes, multi-track visual/audio timeline with move/trim/split/delete, split audio, track mute/lock/rename/reorder, Undo/Redo, Icon transport buttons (Lucide icons via `lucide-react`; Previous/Next frame, Play/Pause, Split, Delete keep their accessible names and descriptions) and Left/Right arrow frame stepping, layered preview with canvas editing (select, move, proportional resize, snapping guides, right-click layer order), Properties (appearance, speed, animations, and multi-zoom ranges with primary timing/scale controls plus collapsed advanced easing/focus options) and export. A Settings dialog covers import and timeline-follow defaults and developer-tools visibility. Native modal input isolation and creation/start pending guards are implemented and verified locally; complete editor accessibility is not certified. Additional settings, path drag/drop from the OS, search and AI/caption-generation workflows are planned. Responsive collapse remains planned; see [Review status](./16-review-plan-and-system-status.md).

## Screens

**Editable Text tracks (implemented locally; desktop acceptance pending):**
Add text track creates an independent row above all visual/audio rows.
`+ Text` adds a three-second object at the playhead. Text rows have rename,
show/hide, lock, up/down ordering and empty-row removal. Text properties
provides a multiline draft, common fonts, size, color, bold/italic, alignment,
exact frame timing, destination Text row and position/scale/opacity/width.
Apply saves; Cancel restores saved content. Preview permits position/resize.
Main-timeline Split/Delete/Copy/Paste and Undo/Redo include text objects.
Same-row overlaps reject without ripple; paste has the existing Cancel/new-row
conflict choice. SRT remains a separate subtitle workspace.

Text selections use a lightly padded, dashed accent border and a larger,
screen-size-compensated resize handle. Selection controls remain opaque when
text opacity is reduced; locked/temporarily read-only selections use a muted
dashed border without a resize handle. Properties groups font size/color in
one row. Bold/Italic are labelled toggle buttons beside each rich-text editing
surface, with pressed, mixed, keyboard-focus and disabled states.

Double-click an unlocked Preview textbox to edit text in place with a native
caret and word selection. Enter inserts a newline; Ctrl+Enter/Command+Enter or
clicking outside commits one undoable edit; Escape discards it. Invalid content
keeps the editor open with guidance. Movement/resize and Properties edits are
disabled while typing; native text clipboard/Undo shortcuts stay in the textbox.
Seeking outside the clip, changing the project/selection, or disabling editing
cancels the inline draft.

Both canvas and Properties use the maintained Lexical editor for caret, selection
and local text Undo/Redo. Bold/Italic affect highlighted words; a collapsed caret
toggles formatting for subsequent typing. Select all to format the entire text.
Mixed selections use a dashed pressed-state border. Paste retains supported
bold/italic and discards unsupported styling. Font/size/color/alignment remain
whole-object controls. Properties formats preview as drafts until Apply; inline
text and formatting commit together as one project Undo step. Saved format 4
stores validated plain-text runs rather than HTML or editor-specific state.

Background, Outline and Shadow have separate fieldsets with aligned enable checkboxes.
Enabled Outline exposes color/width; enabled Shadow exposes color, opacity,
blur and signed horizontal/vertical offsets in paired fields. These are
whole-object effects, independent of highlighted-word Bold/Italic. Valid drafts
preview immediately; Apply saves one Undo step, Cancel restores saved effects.
Disabling removes the effect; re-enabling starts from defaults. Locked/inline-
editing states disable the controls. Saved format 5 preserves optional effects;
format 6 preserves content-fitted backgrounds.

Background exposes color, opacity and padding (0-80 project pixels; default 8).
It fits content rather than filling the configured Text box width, and wraps
each text line in a rectangular box. Saved format 6 preserves this optional
whole-object style.

1. **Landing** shows recent project cards, Create new project and Open project. Missing or unreadable folders are marked unavailable. New project previews the destination under the chosen parent folder. Landscape, Portrait and Square use the same presets as Resolution. Matching the first imported video changes the frame rate only.
2. **Editor:** four panes plus a top bar (project name, save status, export).

The **Settings** dialog is reachable from both screens. Media provides an import default; Timeline sets the initial follow-playhead behavior for newly opened projects; Developer shares the existing tools visibility preference with Help. Other settings in [Testing and Settings](./12-testing-and-settings.md) remain planned.

### Implemented modal policy

- Create, export and project-close recovery use a shared native modal dialog: background controls are inert, Tab/Shift+Tab stay inside, and dismissal restores focus to a still-connected opener. Editor shortcuts do not run behind export.
- Idle creation can be cancelled with Cancel or Escape. After submission, fields and Cancel are disabled, duplicate submissions/navigation are refused and a Creating status explains that the request cannot be cancelled. Success enters the committed project with any warnings; a reported failure unlocks retry/Cancel.
- Native folder selection locks conflicting creation/open navigation until it returns. Picker failures show `FOLDER_PICK_FAILED` and allow retry.
- Export cannot close during start preflight or while running/status is unknown. Cancel requests are guarded; acknowledgement that still reports running shows cleanup pending rather than cancellation complete. Poll failures expose Retry status check; cancel/status requests time out after 15 seconds.
- Projects navigation waits for a typed confirmed close, including background cleanup. Close failure/timeout requires Check project status before Retry close. No open project does not prove cleanup finished; retry confirms it. If another project is active, Use active project adopts it with a visible reconciliation warning rather than closing it. Close requests carry the expected ID/folder, checked inside the engine's session queue, preventing a stale retry from closing a different project.
- Backdrop clicks do not dismiss these dialogs. Close/status requests have 15-second deadlines; aborting the client request does not roll back engine work. Broader request deadlines, create/open/edit/import/export-start uncertainty, event/media recovery and full accessibility/screen-reader acceptance remain separate K24 work.

## Editor layout (desktop)

```
+---------------------------------------------------------------+
| Top bar: project name | save status | undo/redo | Export       |
+-----------+--------------------------------+------------------+
| Assets    |  Preview                       |  AI Assistant    |
| (left)    |  transport controls            |  (right)         |
|           |                                |                  |
+-----------+--------------------------------+                  |
| Timeline (full width under Assets + Preview)                  |
| ruler | tracks | playhead                                     |
+---------------------------------------------------------------+
```

- The timeline gets the most horizontal space and the largest share of vertical space after the preview's minimum.
- Panes are resizable with splitters. Sizes persist per user.
- The assistant panel is collapsible.
- Minimum window size is defined. Below it, the Assets pane collapses into a tab.

## Panes

### Asset library
- Import via the native file dialog or drag and drop (Electron provides real file paths). Import progress and per-file errors (unsupported or corrupt).
- Import choice: reference the original (default) or copy into the project.
- Search and filter by kind. Candidates from AI actions appear in a separate "Candidates" group with a distinct badge, and are never confused with source files.
- Drag an asset to the timeline.

### Preview
- Play/pause, frame step, scrub, rate control, timecode display.
- Proxy-quality indicator. Decode and loading error states.
- Fit-to-pane scaling.

### Timeline
- Time ruler with zoom, tracks with mute and lock, playhead.
- Operations: drag to add, move, trim from either edge, split at playhead.
- Snapping to playhead and clip edges, toggle-able.
- Selection states, and keyboard shortcuts: Space (play), S (split), Delete, arrow keys (frame step), Ctrl+Z / Ctrl+Y.
- Missing-media states shown on clips.
- Overlay clips get position, scale and opacity controls in the preview; "Split audio" is a timeline toolbar button, enabled for a selected video clip with sound.

### AI assistant
- Streaming chat. Message types: text, action card, candidate result card, error.
- Action card shows parameters, validation result, Confirm and Discard.
- Candidate card shows the preview, segment list with confidence, sensitivity control, Insert and Discard. When no matches are found it shows an empty state with suggestions (widen the range, lower sensitivity, rephrase).
- A toggle for conversational-only mode.
- AI-applied edits are labelled in history and can be undone.

### Caption panel
Captions are separate from media tracks in a collapsed-by-default panel below
the media timeline. The expanded lane shares its zoom, scroll and playhead, with
a chronological text list and selected-cue form. Add/edit/delete, move/edge-retime,
split and merge use confirmed commands and Undo/Redo. Selecting captions does not
change the selected media clip. Saved cues appear in Preview with fixed styling.
Import SRT validates before confirmed replacement of existing cues; Export SRT
downloads saved cues separately. Apply/cancel drafts before either action.
Export's off-by-default Burn in captions option renders saved cues into video
and extends later cues over black; the option locks with the other settings
during active/unconfirmed exports. Generation and styling controls remain planned.
See [Captions](./15-captions-concept.md).

## Status and diagnostics

A small status area shows engine, FFmpeg, Ollama and vision service readiness with a short fix hint when a component is unavailable.

## Responsive and mobile readiness

- Layout is built from a layout configuration, not hard-coded desktop assumptions, so a stacked layout (preview on top, tabs for Timeline, Assets, Assistant) can be added later.
- Interactions use pointer events, so touch support is possible later.
- Prototype acceptance testing is desktop only.

## Accessibility baseline

Keyboard operability for timeline actions, visible focus, and sufficient contrast.
