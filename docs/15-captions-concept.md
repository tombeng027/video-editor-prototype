# 15. Text, captions and subtitle import

[Back to index](./README.md)

## Visual consistency scope

Current decision, 2026-12-23. The editor already imports, reviews, edits
and delivers subtitles. Keep those workflows stable. Milestone A covers
styling and matching Preview to burned-in video.

1. Centralize existing defaults and resolve clip overrides over track values.
   An omitted value inherits. Explicit null clears an inherited effect.
   Preserve default typography, contrast, dimensions and timing.
2. Carry resolved appearance through layout measurement and drawing.
   Compare a short line, a wrapped pair, simultaneous speakers and overflow
   at the same project size. Preserve the export memory budget and SRT bytes.
3. Enable only styles verified in both outputs. An unsupported effect must
   remain blocked in review rather than disappear in the MP4.

Stop at a working visual checkpoint for owner review. Further changes to
placement, import defaults, output policy and disk layout are separate.
Keep the automatic stack. Do not start a migration or AI work here.
See [technical constraints](25-system-ownership.md#subtitle-styling-assessment).

## Unified Text import plan

**Historical proposal, 2026-12-22.** The working implementation now supports
managed SRT assets, explicit placement on occupied Text tracks and shared
track controls. Use [Milestones](09-milestones.md) for current behavior.

### Reuse and gaps

- [SRT preview](../packages/timeline-core/src/srtPreview.ts) already sorts,
  analyzes overlaps and suggests speaker groups. Speaker grouping alone does
  not prevent simultaneous cues sharing a row.
- [Engine import](../apps/engine/src/dialogueImport.ts) allocates fresh
  Title tracks for overlapping whole-frame entries. A chosen existing row
  never spills onto other tracks. Subtitle-only cues and residual offsets
  still require Dialogue. Approval tokens, validation and history are unchanged.
- [Import review](../apps/client/src/components/DialogueImport.tsx) already
  previews impact and confirms changes. Text is the default. Choose
  Subtitles (optional burn-in) for the existing precision and delivery path.

### Compatibility assessment (2026-12-22)

Temporary isolated engine probes used synthetic projects, actual disk writes,
readProject and the combined SRT serializer. They did not change application
code or test a new UI. Times below are milliseconds.

| Input and path | 30 fps | 30000/1001 fps |
| --- | --- | --- |
| Title 111–1000 | 100–1000 | 100–1001 |
| Dialogue 1001–1002 after wording edit | 1001–1002 | 1001–1002 |
| Dialogue 0–2000 overlapping 1000–3000, alongside the tiny cue | 0–2000 and 1000–3000 | 0–2002 and 1000–3003 |

Before integration the Title importer rejected both overlap and the tiny cue independently.
Combined SRT warned about overlap. Dialogue retains residuals selectively,
so neither path promises exact original milliseconds for all inputs. The
parser keeps the source times for review. Ordinary Title clips require a
positive whole-frame duration and do not store source offsets or speaker IDs.

**Feasibility proof.** At 30 fps, a temporary fixture parsed the four
out-of-order intervals below and distributed them across two preallocated
ordinary Text rows. The engine requires AddTextTrack with an empty row,
then AddTextClip per entry when using manual commands. A single batch
survived disk read, combined SRT export with all four original intervals,
inverse and redo. A pre-existing locked manual row was identical throughout.
This proves the storage path for those intervals, not automatic allocation.
Use the reviewed import transaction in production, not a second client
command loop. Its state already carries an array of Text tracks. Remove
the single-row assumption in preview and application together.

**Delivery risk.** Visible Titles render with the picture. Enabling their
SRT output does not turn them off in video. Dialogue has independent burn
and SRT choices. A silent default switch could bake subtitles into a video
intended to have a separate SRT only. Verify this before changing defaults.

**Recommendation.** Keep existing Dialogue data readable in place. First
test the pure allocator and preview for fresh positive whole-frame Text
rows. Preserve existing destinations and defaults until delivery is settled.
For sub-frame or speaker-bearing data, compare a shared Text-facing adapter
over existing cue storage with extending Text storage. The adapter avoids a
rewrite but needs explicit mapping of row IDs, edits, locks and Undo. New
metadata would need schema, copy, split, trim and export rules and still
would not make a zero-frame Title valid. Do not silently stretch short cues.

83 existing checks passed across dialogueImport, dialogueStorage, srt,
srtPreview and subtitleOutput. No new video render or packaged-app run.

### Title import integration

[allocateTimedTextRows](../packages/timeline-core/src/timedTextAllocation.ts)
is implemented and tested in isolation. It returns references to the supplied
entries grouped by fresh row, without editing them. Only pass valid positive
whole-frame spans with no residuals. Keep original millisecond review data
separately. Sorting starts and ends plus a heap of free row numbers gives
O(n log n) time and O(n) space. The first available row policy gives 3+1
in the example below. Earliest finish would give 2+2 with the same total.
The engine allocates once during Title review. The same named rows feed
the impact list and the approved snapshot, with higher track orders first.
One row uses the file stem. Multiple rows append a number in display order.
Cancel or stale approval cannot write. One Undo reverses the whole insertion.

### Intended experience

1. Parse and validate without editing the project. Sort by start time and
   break ties by original input order. Keep words and source timing intact.
2. Allocate only new Text tracks. Release rows whose exclusive end is at
   or before the next start. Reuse the lowest numbered free row to keep
   text on the main row when possible. Otherwise create a row. For positive
   intervals the default row count must match maximum simultaneous demand
   in the accepted editing timebase. Never use gaps on pre-existing tracks.
3. Before confirmation show the file, number of clips, overlaps, new row
   names and counts, unchanged existing content, timing adjustments and
   output implications. Disclose any unrepresentable cues. Never silently
   drop, retime or merge them. Speaker grouping is optional and may require
   extra rows. Recompute impact on option changes.
4. Confirm exactly the reviewed change in one undoable operation. Cancel
   leaves the project untouched. A stale review requires fresh confirmation.
5. Select, edit, move, trim and delete imported text like manual text.
   Keep the timeline full width. A transcript may navigate selections but
   must not take over editing. Users resolve visual collisions in Preview.
   Screen position is independent of simultaneous time intervals.

### Acceptance and migration gates

- In seconds, [1,4), [3,6), [5,8), [9,12) require two new rows with
  counts 3 and 1. Reversed input yields the same allocation. Touching
  entries share a row. Three simultaneous entries require three rows.
- Existing manual, locked and previously imported rows remain unchanged.
  Repeat import is additive. Verify Cancel, stale review, failed confirmation,
  Undo, Redo and reopen with no partial changes.
- Compare original milliseconds and frame spans at integer and fractional
  frame rates. Test an interval shorter than one frame and a rounding
  boundary. Do not claim exact delivery until verified by SRT round-trip.
- Decide how imported Text preserves speaker metadata, original timing after
  edits, visibility and independent video/SRT choices. Verify old Dialogue
  projects, legacy single-lane captions, manual titles and mixed projects
  before retiring any editor, command or strip.

## Integrated workspace

**2026-12-22.** This status supersedes older availability notes. Text list
in Properties shows text clips and subtitles in time order. Selecting a text clip keeps its
editor in Properties with independent collapsible formatting, timing and
placement sections. Subtitle row menus open track management. The list
never changes timeline dimensions. Subtitle wording and frame fields
share one cue draft. Editing words preserves both timing residuals.
An explicit frame edit clears the corresponding residual. Positive SRT-only
intervals remain editable as text. New Dialogue tracks permit overlap.
Original single-lane drag, split, merge, replacement and download remain.

Add track offers Visual, Audio and Text. SRT placement from Assets defaults
to fresh Text tracks, rendered when visible. The review shows
how many titles and cues survive, proposed tracks, conflicts, concurrency,
source span, frame rounding and subtitle-only cues. Optional grouping and
speaker records use repeated labels. They never rewrite words or add a
question mark to output. Title import uses the manual Title default style
and shows video visibility. New tracks as needed distributes concurrent
whole-frame entries without changing their frame times. Check positions in
Preview because simultaneous titles may cover each other. A single existing
destination must have room for every entry without overlap.

Existing output choices are per attempt. See [delivery](05-preview-and-export.md#text-delivery-2026-12-22)
and [desktop checks](13-run-and-manual-testing.md#unified-text-and-dialogue).
Selecting the same file again is an additive import and can duplicate cues.
Automatic reconciliation, individual group remapping, transcript filters,
native timeline gestures, custom Dialogue styles and AI remain separate.
No automatic speaker verification or changes to schema 9.

## Owner direction — 2026-12-17

Organize manually typed and imported content in one Text workspace. The
source of the words should not determine which editing tools are available.
The earlier editor used separate Text tracks and one subtitle lane. [Schema 9](#schema-9-storage) is active on disk.
The live API keeps v9 snapshots when a single lane would lose information.

### Target workflow

1. Offer Add text at playhead, Add text track and Import SRT together. Show
   text and speaker rows on the shared timeline. Selecting an entry opens
   common content, timing and appearance controls in Properties.
2. Offer a chronological Transcript view over the same entries. Filter by
   track or speaker, or proofread the whole conversation in time order.
   Changes in either view use the same IDs and history. Do not maintain
   parallel copies. Preserve multiline editing, direct saves and grouped Undo.
3. Set typography, appearance and placement once per track. Individual
   overrides survive changes to other defaults. Reset to track style removes
   only the selected override. Keep existing manual formatting intact.
4. Distinguish video inclusion from subtitle export. A title can be in the
   picture only, dialogue can be in both, and translations can be SRT only.
   Preserve existing projects' output, layer order and duration by default.
   Explain that SRT carries words and time intervals, not layered styling.

### Import contract

Analyze the file locally before mutating the project. Preview entry count,
time span, proposed rows, speaker evidence, unresolved entries and conflicts.
Keep the existing project unchanged on cancellation, stale preview, validation
failure or rejected save. Recheck the project and frame rate at confirmation.
An accepted import is one atomic Undo/Redo step, including newly created rows.

| Import choice | Expected behavior |
| --- | --- |
| Single track (default) | Create a fresh row named from the file. A name match never authorizes replacement. Keep all manual text, subtitle cues and media unchanged. |
| By speaker (optional) | Suggest one new row per confirmed label and an Unassigned row. Show counts and samples before creating rows. Allow grouping minor speakers. |
| Custom mapping | Rename, combine or redirect labels to new or unlocked existing rows. Validate again after combining. Never infer that Speaker 1 and John are the same person. |
| Replace selected contents (secondary) | Require explicit confirmation showing the destination and affected count. Preserve compatible track settings. Keep other tracks untouched. |

For an occupied destination, show affected intervals and counts before import.
Offer a separate row for conflicts or an explicit skip with a summary. Never
silently overwrite, retime, truncate, ripple, duplicate or skip content. Respect
locks. Adjacent intervals are valid. Concurrent dialogue in a fresh row is
valid input under the [target timing contract](#timing-organization-and-placement).
The live single-lane importer still rejects overlapping cues. Reimport that matches corrected lines
to styled clips is a later design problem, especially after splits and merges.

### Speaker evidence and future generation

Start with deterministic suggestions from written labels such as `John:`,
`Speaker 1:`, `[Sarah]` or `(Narrator)`. Preserve the source spelling, full
wording and timing. Prefer repeated patterns. Let the editor review aliases
and false positives. Unlabelled dialogue, dashes, timestamps, metadata and
sound descriptions such as `[Music]` must not cause automatic assignments.
Keep a cue containing multiple speakers intact and mark it for review. A
single interval cannot tell us when the second person started speaking.
Show labels by default. Hiding them requires reversible speaker metadata and
an explicit choice about including them in SRT.

Future auto-captions can supply words and timing through speech recognition.
Speaker diarization can suggest anonymous voice groups. It does not establish
people's names. Let users rename, merge and correct groups before insertion.
Use the same review, mapping, conflict and Undo path as file import. Audio
analysis, transcription, model downloads and dependencies are deferred.

### Speaker uncertainty

Design decision, 2026-12-18. Apply the [verification policy](25-system-ownership.md#confidence-and-verification)
to each cue's speaker assignment. A saved edit confirms that the write succeeded.
It says nothing about who spoke.

- Keep source, evidence strength and user confirmation separate. An imported
  label suggests a name. A recurring voice suggests a group. Neither verifies
  identity. Confirming one cue leaves other assignments unchanged.
- Use unassessed when evidence has never been evaluated, insufficient when it
  supports no candidate, and low, moderate or high for supported suggestions.
  A high rating still needs confirmation. With insufficient evidence, leave
  the cue unassigned. Preserve source wording in every case.
- In the editor show a small `?` beside an unconfirmed name or group, with
  accessible text such as “Speaker unconfirmed”. Show a confirmed name alone.
  Omit the marker when no identity is proposed. Keep scores, source and
  review controls out of the cue list. No mandatory review step.
- Keep the marker separate from the name and caption text. Never add it to
  the video image, burned captions or SRT. Preserve literal punctuation and
  authored labels. Uncertainty alone must never block editing or export.
  Existing advanced rendering limits still apply.

**Compatibility.** The [strict v9 schema](../packages/schema/src/dialogueStorage.ts)
stores an optional speaker ID without confirmation or evidence. Treat existing
IDs as unassessed and unconfirmed. Phase A derives the marker while showing
speaker names and read-only timing. Defer confirmation controls and persistent
fields until a separately reviewed schema change covers older readers, Undo,
reopening and backup recovery. Never encode review state in names or IDs.

**Acceptance.** Two cues assigned to Jo can have different confirmation
states. Changing one must leave the other intact. For authored `Jo: Ready?`,
the editor can show a separate uncertainty marker while the caption remains
exactly `Jo: Ready?` in every supported output. Changing only the confidence
classification must leave output unchanged.

### Feasibility at e69caad

The [current schema](./03-data-model.md) supports multiple styled Text rows
and a single independent cue array. A unified interface can start with those
representations. Do not convert every cue to a Text clip by default.

- [SRT parsing](../packages/timeline-core/src/srt.ts) preserves literal text.
  Two overlapping labelled cues at 0–2 s and 1–3 s failed before grouping.
  Preserve raw and rounded interval checks if parsing and destination
  validation are eventually separated.
- [Text commands](../packages/timeline-core/src/text.ts) add empty tracks
  then clips. Each insertion validates the growing track collection. Text
  overlap is checked per row. [Caption commands](../packages/timeline-core/src/reducer.ts)
  validate one lane. Both support inverse batches.
- [Render planning](../packages/timeline-core/src/renderPlan.ts) includes
  visible Text by default. Even hidden Text contributes to textEnd today.
  Optional subtitle burn-in has different duration and inclusion rules.
  Simply hiding imported text cannot reproduce subtitle behavior.

Focused in-memory probe, one local run per case after 10 entries of warm-up.
Use 640×360, 30 fps, one manual title and one existing cue. Generate adjacent
two-second entries alternating John and Sarah with numbered lines. Serialize
and parse SRT, then time only applyCommands and its returned inverse. Text
cases use default newTextClip styles and short deterministic IDs.

| Destination | 100 entries, apply / undo (ms) | 1,000 entries, apply / undo (ms) | Existing title and cue preserved on import |
| --- | ---: | ---: | --- |
| Replace caption lane | 4 / 1 | 235 / 10 | Title only |
| One new Text row | 15 / 8 | 684 / 685 | Both |
| Two new speaker rows | 10 / 7 | 698 / 661 | Both |

Undo restored the original serialized project in all six cases. These are
directional reducer measurements, excluding transport, disk, rendering and
desktop interaction. A separate size-only check with 30,000 entries produced
1,732,782 SRT bytes and 9,304,273 JSON bytes for AddTextClip commands alone.
The file fits 2 MiB, but the [command endpoint](../apps/engine/src/projectRoutes.ts)
allows 8 MiB. Preflight expanded payloads and inverse operations. Evaluate a
bulk command before raising limits or splitting one import across saves.

### Desktop and storage comparison at 987e93b

Reuse the fixtures above with the caption replacement and two Text rows.
Replacement is a comparison baseline only. Both retain the manual title.
Text also retains the existing cue. Compact project JSON survived a current
schema round trip. Median reducer times over 11 middle-line edits include
separate inverse and redo calls. Serialized history states matched exactly.

| Entries and storage | JSON bytes | Edit / Undo / Redo (ms) | Editor mount (ms) | Expand captions (ms) |
| --- | ---: | ---: | ---: | ---: |
| 100 captions | 6,783 | 0.28 / 0.28 / 0.34 | 28–32 | 33–34 |
| 100 Text clips | 25,921 | 0.64 / 0.67 / 0.55 | 28–32 | — |
| 1,000 captions | 66,500 | 1.70 / 1.65 / 1.79 | 34–39 | 91–100 |
| 1,000 Text clips | 254,904 | 4.68 / 4.55 / 4.75 | 112–117 | — |

Two opposite-order runs of the production React Editor in offscreen Electron
at 1440×900, 60 Hz after 10-entry warm-up. Measure through two animation
callbacks (roughly 33 ms baseline). Four alternating selections via caption
buttons or Enter on Text stayed near baseline. Six alternating timeline zoom
actions reached 66 ms for 1,000 captions and 78 ms for 1,000 Text clips.
Caption expansion adds to mount. All entries mount in the editing surfaces.
[PreviewText](../apps/client/src/components/PreviewText.tsx) also keeps
inactive layers in the DOM. Test rendering only active layers if larger
projects show stalls, preserving selection, editing and boundary behavior.

Over 2.4 seconds of playback, 95th percentile callback gaps were 17–18 ms.
Checked active preview elements before and after the first speaker change
for both sizes and representations. This measures renderer scheduling only.
No media decoding, engine, disk saves, migration, export or sustained playback
was tested. Discarded a throttled hidden-window run.

Agreed direction. Unify selection and editing over
existing IDs first. Keep compact dialogue cues and styled titles. Converting
all cues to clips costs about 3.8× the JSON here and changes output behavior.
The single lane cannot persist independent speaker rows. Next design compact
row membership, shared style defaults with overrides and explicit video/SRT
inclusion. Compare against extending Text tracks. Require legacy output parity,
atomic bulk history and payload checks before implementing persistence.

### Unified Text architecture

The read-only transcript reads v8 and v9 snapshots. The following
workspace and output behavior remains the target for editor integration.

#### One workspace, two row presets

Offer **Title** and **Dialogue** when adding a row. Both accept typed text
and SRT. Add text uses the selected unlocked row. With no selection, create
a Title row for manual text and a fresh Dialogue row for SRT. A locked target
requires another choice. Before importing into a Title row, show the resulting
video inclusion and styling. Never silently change an existing row's role.

| Concern | Proposed decision |
| --- | --- |
| Source of truth | Retain styled Text clips for titles. Replace the single caption array in the next schema with ordered dialogue rows containing compact cues. Each entry belongs to exactly one row. Derive the transcript and timeline from those records. |
| Selection | Address entries by kind, row ID and entry ID. Preserve existing IDs, including legacy IDs shared across kinds. Sort by start, row order and stable ID. Editing either view targets the same record. Keep selection through renames and sorting. |
| Speaker | A row is an editing group. Keep an optional speaker ID per cue referencing a project-local display name so grouping two speakers preserves their identities. Assign only after review. Renaming a row or speaker never rewrites literal dialogue. Leave ambiguous cues unassigned unless resolved. |
| Styling | Resolve project defaults, then row defaults, then explicit entry fields. Reset only the chosen override. Keep legacy title styles explicit and match legacy caption appearance. Common Properties cover words, timing and supported styles. Preserve advanced title transforms and animation. Block lossy moves between kinds until conversion is explicitly designed. |
| Output | Title defaults to video on and SRT off. Dialogue defaults to optional burn-in and SRT on. Show row participation separately from track locks. Keep the export dialog's Burn in captions switch as the final gate for eligible dialogue. Allow SRT-only dialogue. Preview identifies excluded rows. |
| Duration and order | Preserve current title duration even for hidden titles. Only burned dialogue extends video duration. Keep dialogue above titles in the legacy composition order. Use half-open project frames and existing rational conversions throughout. |

#### Delivery choices and output review

C4.1, 2026-12-18. The internal [subtitle output planner](../packages/timeline-core/src/subtitleOutput.ts)
reads a confirmed project and choices for one delivery. Project settings supply
defaults. The editor's display preferences and track locks have no effect on
output. The current Export dialog and engine still enforce the existing gates.

| Video | Burn in captions | SRT | Requested delivery |
| --- | --- | --- | --- |
| Yes | Off | Off | Video with visible titles and no Dialogue |
| Yes | On | Off | Video with selected Dialogue |
| Yes | Off | On | Video without Dialogue plus subtitle files |
| Yes | On | On | Video with selected Dialogue plus subtitle files |
| No | Ignored | On | Subtitle files without a video render |

- Offer combined SRT or one file per nonempty selected track. Track identity
  includes kind and ID. Report stale or duplicate overrides before proceeding.
  Each Dialogue row can participate in video, SRT, both or neither. Title video
  inclusion still follows visibility. Title SRT is opt-in. Keep literal text
  and punctuation. Never synthesize speaker names or export editor markers.
- Burn-in gates every Dialogue video choice. Use positive half-open project
  frame intervals. Only burned cues can extend the existing video duration.
  Preserve hidden title and muted audio tails. Video still needs media, unmuted
  audio or visible titles. SRT-only delivery has no such prerequisite.
- A cue with equal frame endpoints can retain a positive millisecond interval.
  Report its exclusion from requested burn-in as information if also selected
  for SRT, otherwise warn. Never invent a frame. Combined files retain
  overlapping timestamps and warn about player differences. Check overlaps
  independently inside each file, including those below the editor threshold.
- Future dialog review must derive counts, duration, files and issues from
  the same plan used to produce output. Explain differences, require explicit
  continuation for readability warnings and block invalid requested outputs.
  Allow deselecting an affected output and reviewing again. Never silently
  substitute a partial delivery. Rebuild on project or choice changes.

**C4.2 implemented internally.** [serializePlannedSrt](../packages/timeline-core/src/subtitleOutput.ts)
returns the complete set of file contents in memory. Each file starts at cue
one, uses CRLF line endings and keeps the plan's order and timestamps. Combined
output has a null track reference. Separate files retain track kind and ID,
including when names match. No automatic speaker prefixes or styling are added.
Blocking issues reject the entire request. Warning acceptance belongs to the
specific reviewed plan and must be renewed if choices or project state change.
Replan as standalone SRT if video cannot be delivered. The shared SRT writer
rejects whitespace-only lines that could split or truncate a cue.

**C4.3 implemented internally.** [planSubtitleStack](../packages/timeline-core/src/subtitleStack.ts)
uses visible cues in transcript order, a caller-defined rectangle and gap,
and wrapped boxes in whole project pixels, excluding shadow padding. It
centers each box in the lowest available vertical slot until its exclusive
end. Earlier cues never move to compact the stack. Zero-frame cues take no
space. Width, height and occupied-space failures retain the affected cue
and its entire interval. A cue that cannot fit at its start stays unresolved
for its lifetime, even if space opens later. Never render the partial list
as a complete layout. Review placement and replan. SRT remains independent.

**C4.4 Preview.** Native rows use the default caption font and a 6% inset
on each side. Measure full-width wrapped lines before playback, with a gap
of 20% of font size rounded up to a project pixel. Preview includes all
rows regardless of burn and SRT choices. It skips zero-frame intervals
and shows a count of active cues that cannot fit. This warning is editor
only. Legacy preview and saved text are unchanged. Custom styles and exact
native renderer parity have not been verified.

#### C4.5 static Dialogue feasibility (2026-12-18)

Decision pending. Keep native export disabled. Legacy projects keep the
existing caption path. No new project fields, dependencies or cache files
in project folders. Retain the current Preview until a replacement passes
visual and interaction checks. Keep SRT independent of rendering.

**Option D experiment.** For static Dialogue only, render a transparent
text surface once and reuse it in Preview and export. Keep timing, position
and speaker metadata outside the image key unless they change appearance.
The stack planner owns placement. A future renderer would own wrapping,
font fallback, glyphs and padding. Key by all visual inputs including
resolved font identity, dimensions, renderer version and style. Pin active
surfaces until consumers release them. Bound caches by bytes. Never make a
cache hit or an open Preview a prerequisite for export.

**Disposable evidence.** One English fixture used “A long reply with many
words that should wrap automatically across multiple lines at the current
width.” Edge Canvas used 600 Arial at 5.5% of the shorter dimension, 6%
side insets, greedy word wrapping and a shadow. FFmpeg composited the same
transparent PNG after browser exit over RGB (34,68,102). Compare against
Canvas over that background before encoding.

| Project | Current Preview lines | Current ASS lines | Shared surface lines | Raw surface bytes |
| --- | ---: | ---: | ---: | ---: |
| 640×360 | 2 | 2 | 2 | 139872 |
| 1920×1080 | 2 | 2 | 2 | 1088360 |
| 1080×1920 | 4 | 3 | 4 | 1174200 |
| 3840×2160 | untested | untested | 2 | 4177680 |

Maximum absolute RGB channel difference between the two shared-surface
composites was 1/255 in each case. This checks compositing only. The
prototype does not reproduce all CSS effects or prove final MP4 parity.
Current ASS uses automatic wrapping. A disposable Option B variant kept
the existing ASS style, inserted the same explicit breaks, disabled auto
wrapping (q2) and anchored bottom center at the 6% inset. White pixel
bands on black confirmed 2, 2, 4 and 2 lines in table order. Both methods
fixed this example. Line counts alone cannot establish equivalent glyph
shape, spacing, clipping or stacked placement.

A separate synthetic FIFO cache used 1690×100 canvases, a 16 MiB trial
budget and 30 consecutive requests per unique label. 100 and 1,000 labels
required 100 and 1,000 draws, with 2,900 and 29,000 hits respectively.
Both evicted old entries and returned distinct canvases after wording or
font size changes. Peak retained pixel accounting was 16,224,000 bytes,
excluding overhead, in-flight allocations and GPU memory. Single runs took
331 and 1,398 ms including forced readback. Avoid eager work on the editing
thread. These are neither playback benchmarks nor process memory limits.

**Encoded comparison, 2026-12-18.** Disposable 640×360 and 1080×1920
fixtures used black video, 30 fps, H.264 CRF 18 and 4:2:0. Two lines of
Filipino occupied frames [0,4), Japanese and Chinese [2,6). B used explicit
ASS anchors per line. D reused transparent Edge Canvas images. Compare
decoded pixels above gray 128 against unencoded composites of those same
images. This tests D's asset reuse, not equivalence to current DOM Preview.

| Portrait line | Reference width (px) | B | B with 12% larger font | D |
| --- | ---: | ---: | ---: | ---: |
| Malapit na tayo, | 438 | 391 | 438 | 438 |
| sandali lang! | 356 | 318 | 356 | 356 |
| もうすぐ着きます。 | 479 | 295 | 330 | 479 |
| 我们马上就到了。 | 435 | 330 | 369 | 435 |

The trial scale matched Latin widths but shifted portrait text down five
pixels. FFmpeg selected Yu Gothic UI and Microsoft JhengHei UI fallbacks.
No universal scale is justified. D retained measured line bounds at both
sizes. The first disposable overlay lacked an exclusive end and persisted
on frame 6. After correction both paths showed the expected cues on all
seven frames and the surviving cue's bounds held between frames 2 and 5.
Derive visibility from shared intervals and test the first empty frame.
These examples do not certify glyph correctness or clipping for other fonts.

**Preview and cost follow-up, 2026-12-18.** Mounted the production-built
PreviewCaptions component with its CSS and PlayheadClock in isolated Edge.
At frame 2 of the portrait fixture above, measured the screenshot on black
at 1:1. Discarded an incorrectly decoded test page and verified UTF-8 DOM
text before sampling. In table order, actual widths were 438, 356, 477 and
435 px. D differed by at most 2 px in width but its top ink rows sat 5–6 px
higher. B differed by up to 182 px. This supports prototyping D for static
Dialogue only. Check the baseline and shadow before claiming parity.

Repeated the portrait fixture over 90 frames with cues [0,60) and [30,90).
Elapsed FFmpeg times in ms (order B,D,D,B,B,D) were 407,387,376,385,373,351.
Both retained the expected boxes at frames 29,30,59,60,89. Times overlap.
Inputs were already prepared. Two PNG overlays on black do not predict
throughput for hundreds of cues, cold generation or real footage.

One headless run per size used 30-frame cues. Times below are median/max
milliseconds for 12 synchronous component updates replacing one wording
and 100 seeks with text readback and disposable Canvas lookup or draw.
JavaScript heap samples are decimal MB before, after 300 sequential clock
seeks and after random-access seeks. They exclude native and GPU memory.

| Cues | Update ms | Seek ms | Sampled JS heap (MB) |
| --- | --- | --- | --- |
| 100 | 0.9/1.5 | 0.9/7.0 | 4.07 → 4.49 → 4.53 |
| 1,000 | 7.3/9.6 | 0.8/7.5 | 5.74 → 8.11 → 8.16 |

The component still measures all cues when rows change. The separate
fixed-style cache held at most 24 surfaces of 950×150 (13,680,000 raw bytes).
After clearing it, a simulated failure left no entry and retry reproduced
the same PNG. Replacing the project with reused IDs and different wording
showed the new text and a different image. This synchronous harness cannot
verify stale async jobs, frame pacing, process peaks or file recovery.
Keep the next trial isolated. Compare per-cue measurements and rendering
against the same inputs, include full asset generation costs and reject
late results after project changes. No production renderer selected.

**Isolated end-to-end trial, 2026-12-18.** The 90-frame portrait fixture
above ran through a temporary production Vite build of PreviewCaptions in
headless Edge. Read positions at frame 30, measure each explicit line's
alphabetic baseline using an inline marker, draw white glyphs into
950×149 transparent Canvas surfaces, then hand PNGs to FFmpeg after the
browser exits. This tests two known, simultaneously visible cues. It is
not a general export source. A real worker must consume the confirmed
delivery plan independently of the playhead, DOM and editor visibility.

With the default overlay format the odd upper anchor at (65,1495) moved
one pixel up. Using full chroma for overlay before final 4:2:0 encoding
matched all four vertical ink bands in the actual 1:1 Preview screenshot.
Three horizontal bounds matched. The Japanese line extended one pixel
farther at each edge. Both cues kept their positions across sampled frames
29, 30, 59, 60 and 89. This check excludes shadows, automatic wrapping,
other resolutions, real footage and arbitrary fonts.

| Trial (ms) | D browser launch through PNG handoff | D encode + probe | D total | B prepared ASS encode + probe |
| --- | ---: | ---: | ---: | ---: |
| First isolated profile | 1328 | 559 | 1889 | — |
| Repeat 1 | 908 | 545 | 1454 | 466 |
| Repeat 2 | 871 | 527 | 1399 | 438 |

The separate browser process includes startup, test checks, serialization
and shutdown. Timings exclude the fixture build and B input preparation.
Do not extrapolate ratios to long videos. Launching a new browser per
cue is unsuitable. Measure a reusable isolated worker and compare against
explicit ASS with identical input preparation before selecting a renderer.

A separate 100-edit stress run forced 101 evictions with a 1,200,000-byte
budget. Peak accounted cache pixels were 1,132,400 bytes, excluding retained
PNGs, browser, GPU and encoder memory. Rebuilding the first image reproduced
its PNG. Replacing the project before a queued callback ran invalidated
its generation and cleared the test cache. This does not prove production
concurrency or memory safety.

Forced termination after FFmpeg reported frames left an unpublished partial
file. A missing PNG failed encoding. A conflicting destination rejected
exclusive copying. The synthetic JSON input and existing MP4 stayed byte
identical and a retry to a fresh path passed the 90-frame probe. These
were harness checks, not tests of ProjectStore or the live exporter.
Require owned temporary file cleanup after process exit, safe retry and
independent regeneration after worker loss. Keep advanced export disabled.

**Reusable worker comparison, 2026-12-18.** Two isolated Electron runs
used a hidden sandboxed window, temporary profile and the same 90-frame
portrait fixture. Both paths ran in an already started Electron host.
B wrote ASS from known lines and coordinates. D loaded the bundled Preview
fixture on demand, generated or reused two PNGs and wrote them to disk.
Totals include FFmpeg composition, encoding and a 90-frame probe. B did
not measure line layout. No real media, long project or concurrent exports.

| Path | Samples | Preparation ms | Total ms |
| --- | ---: | ---: | ---: |
| B explicit ASS | 6 | 0.25–0.45 | 426–459 |
| D new window | 2 | 149–253 | 677–768 |
| D reused window and images | 6 | 1.8–2.9 | 512–558 |
| D reused window, images cleared | 4 | 8.8–14.2 | 524–594 |
| D replacement window after loss | 2 | 129–133 | 628–659 |

Median warm D was 527 ms vs 445 ms for B. The elapsed difference includes
full-chroma overlays. Reusing a window matters more here than keeping
images across exports. Electron process private bytes summed to 78–79 MiB
before opening, 157 MiB after three idle seconds, 120 MiB about 2.5 seconds
after closing and 119 MiB six seconds after closing the replacement in run
two. This includes host and GPU process allocations, excludes FFmpeg and
does not establish a leak or predict incremental cost in the live app.

Destroying a window with an outstanding request left the caller waiting
past 1.5 s. In the second run, racing the request against destruction
signalled cancellation in 3.6 ms. A replacement regenerated identical PNG
payloads. FFmpeg frame checksums matched across all 90 frames of cold,
last warm, last flushed and recovered exports in that run. Destruction is
a controlled loss simulation, not proof of OS crash recovery.

**Approved direction for incremental implementation.** Use D for static
Dialogue fidelity. Create a worker lazily, reuse it within a delivery and
release it at completion or cancellation. Avoid a permanently warm worker
and cross-project cache. Keep existing single-lane behavior. Require a
bounded request lifetime, explicit loss handling, generation checks and
cleanup of owned partials before retry. Do not fall back silently to B.
Before enabling delivery, bound in-flight bytes and
FFmpeg inputs as cue count grows. Validate real wrapping, font fallback,
effects, long-project costs and the adoption gates below.

**C4.5A implemented internally.** The output plan snapshots project dimensions.
After the same error and warning checks as SRT, prepareDialogueDelivery
returns null when no cues need burning. Otherwise the caller supplies
default-style measurements in project pixels and a positive active RGBA
budget. The planner uses only the selected, copied cues. Positions are
relative to the shared inset rectangle. Add its origin once at composition.
Release ending boxes before starting new ones, including the final clear.
Any overflow or excess active pixels returns a failure without usable events.
An invalid measurement aborts the request. Never publish an incomplete set.

This check counts four bytes per pixel of concurrent padded surfaces only. It does
not bound temporary buffers, cached surfaces, engine memory or input count.
No worker or live export changes are included here.

**C4.5B measurement contract.** The engine copies the reviewed video snapshot
and issues before waiting. A selected row or cue with a style override
blocks default-style burn-in. Standalone SRT remains independent.
Each request contains at most 64 texts in transcript order, shared layout
geometry and a fresh token. Only one batch is outstanding. The reply must
echo that token and return one positive whole-pixel box per index in order.
Reject incomplete or replayed replies. The index identifies the cue within
this request only. No raster data or project paths cross this interface.

The delivery owner supplies a session check, cancellation signal, active
pixel budget and one timeout for all batches. Check currency before sending
each batch and before returning a schedule. Signal cancellation immediately
on invalidation so a hung request cannot delay a project switch. A worker
adapter must signal loss on destruction or process exit and reject missing
fonts or incomplete layout. No automatic fallback. The adapter and delivery
owner still need to enforce transport limits, stop underlying work and
release resources. The current tests simulate these signals without IPC.

**C4.5C browser adapter.** In an isolated page with the Preview stylesheet,
measureDialogueBatch creates a hidden layout at project width, waits for
the default bold Arial face and document fonts, reads the wrapped boxes,
then removes its nodes even after failure or cancellation. It uses the same
literal text and scroll dimensions as Preview. It requires a trusted typed
request. The isolated transport validates messages before use. It has no
access to project data beyond the supplied text and geometry.

Disposable Electron checks compared six inputs at 640×360, 1920×1080,
1080×1920 and 3840×2160. Filipino and Japanese/Chinese multiline cues,
a wrapping sentence, 93 unbroken W characters, literal markup and a blank
interior line all matched Preview width and height. Two simultaneous
cues matched both stack positions at each size. The portrait sentence
wrapped to four lines against two in landscape. Electron reported the same
Yu Gothic Bold and Microsoft YaHei Bold glyph counts on the two multilingual
nodes. This is machine-specific evidence. Missing fallback glyph detection,
other font installations, rasterization and production integration remain
open. No SRT or export behavior changes.

**C4.5D isolated transport.** A dedicated child runs the engine measurement
contract on synthetic plans. The desktop opens a sandboxed page lazily for
the first valid batch. A separate preload calls the adapter without exposing
native dialogs or an editor API. Accept replies only from that page's main
frame with the outstanding token. The engine checks ordered box indices
and completeness. Closing the channel destroys the window and a lost window
disconnects the child. The whole attempt fails on stale messages.

The [repeatable smoke check](13-run-and-manual-testing.md#isolated-dialogue-measurement)
uses 65 overlapping cues to cross the batch boundary. Faults occur after the
first batch succeeds. The replay uses a previous token with a valid-sized
second reply. A fresh delivery verifies recovery. This harness owns a whole
child channel per attempt. Never disconnect a shared live engine this way.
Actual renderer crashes, media encoding and publication are outside this check.

**C4.5E isolated foreground instructions.** Recheck a single scheduled
cue's dimensions using the same hidden typography layer. Group grapheme
ranges by visual line and keep the browser's left positions. Read alphabetic
baselines from inline markers in a separate copy with wrapping disabled.
Round each absolute baseline once. Repeatedly adding a rounded line height
causes drift. The drawing contains local coordinates, text and font only.
Track identity, timing and position stay in the delivery schedule.

Allow one RGBA surface in the worker at a time. Check the caller's raw
pixel budget before allocation and reject ink outside the surface.
Reset the canvas on completion, consumer failure or cancellation. A consumer
must stop its own work on cancellation. Extra copies, PNGs and GPU memory
are outside this bound. The isolated smoke fixture exercises Filipino,
Japanese and Chinese, a wrapping sentence, an empty interior row, literal
markup and a six-line token at 1080×1920. Rechecking dimensions
alone cannot detect a font change with identical dimensions. Verify more
fonts, complex scripts, edge cases and Preview pixels before enabling use.

**C4.5F shadow and padding.** Four black shadows use ±2 px offsets and
2 px blur. Preview and Canvas share these settings. The layout box keeps
its original width and baseline. Add six transparent pixels on each side
for the shadow and guard edge. Subtract six from both project coordinates
when composing. Budget a 950×149 cue as 962×161×4 = 619,528 bytes.
The isolated handoff follows in C4.5G. Live export remains disabled.

An isolated Electron comparison used 1:1 offscreen capture over gray (128)
with the two overlapping Filipino and Japanese/Chinese cues from the
portrait experiment. Compare the actual Preview component with padded
Canvas surfaces at the scheduled offsets. Top and bottom bright pixel
rows (above 160) agreed at 1920×1080 (712–1009), 1080×1920 (1502–1799)
and 3840×2160 (1427–2020). Over the union of pixels differing from the
background, mean absolute intensity differences were 7.63, 7.63 and 8.49
out of 255. Rounding horizontal origins increased error in these samples.
Keep fractional positions. This is not pixel identity or encoded video
acceptance. The repeatable smoke check separately requires dark ink and
clear outer edges on all six portrait fixtures.

**C4.5G isolated image transfer and composition.** Preflight all selected
padded dimensions against a trial limit of 16 MiB per RGBA payload before
requesting any images. Each request carries one cue, expected layout box,
geometry, byte count and a fresh token. The worker remeasures and renders.
The desktop checks the sender, token and image length before forwarding.
Node advanced IPC can expose a typed view inside a larger message. Use
only that view, never its entire backing buffer. The engine validates
the token and exact view size and awaits consumption before requesting the
next image. The limit excludes IPC copies and downstream storage.

The isolated Windows fixture disconnects during the first image request
and verifies no image reached the consumer. A fresh attempt writes two
962×161 images of 619,528 bytes each. Their transparent edges survive
transfer. On gray 1080×1920 video at 30 fps, full-chroma overlays at
(59,1650) and (59,1489) use intervals [0,4) and [2,6). After H.264 4:2:0
encoding, all seven decoded frames matched expected bright line bands
within one vertical pixel. Dark shadow pixels were present on active
frames. Frame 6 cleared. This checks bounds and timing on this fixture,
not pixel identity or long-project performance.

One raw file and FFmpeg input per cue are acceptable for this two-image
test only. Keep the production path gated pending bounded composition,
cancellation during encoding, cleanup, downsampling and compatibility checks.

#### C4.5H bounded composition experiment

The [optional harness](../apps/desktop/scripts/dialogue/stream.mjs) uses
one additional FFmpeg input. It computes the rectangle enclosing every
padded placement for the delivery. At each boundary it releases ending
cues, requests arriving images one at a time and redraws the strip in
stack order using straight alpha. It sends the same strip on unchanged
frames and clears it for gaps. Each pipe write completes before reuse.
No raw cue files are needed on this path. The comparison still creates
the two reference files in a disposable directory.

| Fixture at 30 fps | Frames | Strip bytes | Peak active RGBA bytes | Total pipe bytes |
| --- | ---: | ---: | ---: | ---: |
| 1080×1920, two overlapping cues | 7 | 1,239,056 | 1,239,056 | 8,673,392 |
| 640×360, 100 cues | 200 | 152,064 | 170,496 | 30,412,800 |
| 640×360, 1,000 cues | 2,000 | 152,064 | 170,496 | 304,128,000 |
| 3840×2160, one cue plus final clear | 30 | 2,170,880 | 2,170,880 | 65,126,400 |

The two smaller-resolution scale cases kept the same maximum overlap.
Both used 322,560 bytes for the strip plus active image payloads. This
does not bound schedule metadata, verification hashes, transfer copies,
browser memory or FFmpeg buffers. The trial rejected a 2,000,000-byte
active budget for 4K as expected. The successful trial limited active images
to 4 MiB and combined strip plus active bytes to 8 MiB. These are test
limits only. A tall stack can make the strip approach the full canvas.

The seven H.264 portrait frames matched the reference decoded luma byte
for byte. The other sizes checked frame count, unchanged intervals and
visibility against a final clear via frame hashes. They did not compare
color or measure normal export speed. A forced abort after the third
write stopped the disposable FFmpeg process. The harness waits for exit.

**Decision.** Keep this as a baseline. Raw traffic depends on frame count
and the largest occupied region even during gaps. Compare a stream that
updates only at cue boundaries on long holds, gaps and bursts. Preserve
the exclusive end, repeated-frame behavior and bounded cancellation.
No production FFmpeg runner, timing or file publication changes.

#### C4.5I boundary-only streaming

The same isolated harness now sends the strip on frame zero and at each
subsequent display change inside the video. Frame zero may be transparent.
Removing the last visible cue sends a clear during a gap. If a cue lasts
through the video end, no extra frame is needed. FFmpeg holds each strip
until the next timestamp. The output frame count is fixed independently.

The test maps input index to project frame with a balanced setpts expression
and collapses evenly spaced runs. One attempt-owned graph file keeps this
expression out of the command line. All cases use a single caption input.
The harness compares frame timestamps and hashes, then checks decoded
portrait luma against the original two-input fixture.

| Trial | Output frames | Strip writes | Pipe bytes saved | Graph bytes |
| --- | ---: | ---: | ---: | ---: |
| Portrait overlap | 7 | 4 | 42.9% | 112 |
| Leading, interior and trailing gaps | 300 | 6 | 98.0% | 153 |
| One-frame burst followed by a hold | 90 | 5 | 94.4% | 119 |
| 30-second hold | 900 | 1 | 99.9% | 89 |
| 100 dense cues | 200 | 190 | 5.0% | 1,031 |
| 1,000 dense cues | 2,000 | 1,900 | 5.0% | 11,600 |
| 1,000 irregular cues | 3,499 | 2,000 | 42.8% | 29,456 |
| 4K with final clear | 30 | 2 | 93.3% | 100 |

The gaps, burst and irregular cases ran at 30000/1001 fps. Others used 30.
All 7,026 output frames matched the per-frame stream. Decoded portrait
luma matched the reference. Both cancellation paths waited for FFmpeg exit.
The 4K pipe dropped from 65,126,400 to 4,341,760 bytes. The 30-second hold
took 1,111 ms per-frame and 1,110 ms boundary-only in one run. Checks
include frame hashing and use a warm worker. No general speedup is proven.

#### Composition selection and frame conversion

**C4.5J internal policy.** Use the same placement and raster data for either transport.
Timing metadata still grows with irregular changes. The largest fixture
exceeded the app's 28,000-character argument budget even before adding
other options. The [engine selector](../apps/engine/src/dialogueComposition.ts)
uses boundary updates when they save at least 25% of strip writes, require
at most 2,000 updates including frame zero and generate at most 32 KiB of
ASCII timing expression. Keep the graph in an attempt-owned file.
Otherwise use per-frame delivery. Invalid timing stops planning. Decide
before starting the job and never switch silently during delivery.
These conservative thresholds separate the measured dense cases from
holds and gaps. They are internal defaults, not measured speed breakpoints.
The harness exercises the alternate path for comparison only. Neither
path is connected to live export.

**C4.6 first checks.** Legacy storage, reopening, backup recovery, Undo/Redo,
SRT serialization, caption burn-in and layer ordering have focused coverage.
The [legacy FFmpeg conversion test](../apps/engine/src/captionAss.test.ts)
compares the same eight frames at 60 and 30 fps. At source rate the cues
occupy [0,1), [3,4) and [4,6). After conversion the second disappears while
the first and third survive. Duration alone cannot identify the exact lost
cues. This is a legacy conversion result, independent of the new selector.
The internal planner checks selected positive-length burn-ins at lower
output rates. It rounds both boundaries using convertFrames and accounts
for the final trim and minimum one-frame output. A collapsed interval
contributes its track and cue ID to one FRAME_RATE_LOSS warning. Keep
project timing for composition and preserve all selected SRT intervals.
The existing warning review allows explicit acceptance. Rebuild the plan
and clear acceptance whenever the rate or selection changes. The MP4
dialog offers project rate or continuing at the selected rate.

**Advanced conversion evidence, 2026-12-18.** The isolated
[conversion check](../apps/desktop/scripts/dialogue/stream.mjs) used the
advanced measurement and image worker, a synthetic gray background and a
copy of the final conversion filters. All eight decoded H.264 visibility
sequences matched the expected frames and warning decisions. Six used
boundary updates and two used per-frame composition. At 60 to 29.97 fps
the first one-frame cue disappeared. At 59.94 to 30 fps it survived.
Padding preserved the only picture of a one-frame 60 to 24 fps video.
These single-cue checks do not cover the live export runner or dialog.
Recheck filter parity when the engine's conversion chain changes.

#### Export dialog warning behavior

C4.6 design, 2026-12-18. Keep review inside the existing
[Export dialog](../apps/client/src/components/ExportDialog.tsx), directly
above the action for the next export. Show the previous attempt's result
separately. Never use its settings to describe the next delivery.

| Current review | Feedback and action |
| --- | --- |
| Ready, no warnings | Keep Start export or Export again. Information needs no acknowledgment. |
| Warnings only | Show each consequence once, grouped by output and issue. Replace the start action with **Export with warnings**. Activating it explicitly accepts this review and starts one attempt. |
| Any error | Explain the affected output and how to correct or deselect it. Disable start for the whole delivery. No override. |
| Rebuilding or stale | Disable start immediately. Discard superseded results. If review fails, offer a retry and keep settings editable. |
| Starting, running, cancelling or status unknown | Preserve the existing attempt controls and locks. Checking status never starts another export. |

For example, show “2 captions may disappear at 30 fps” with **Use project
rate (60 fps)**. This changes only the draft frame rate and refreshes
review without starting export. Offer expandable track names and cue
times from the reviewed snapshot. Only mention preserved SRT timing for
cues actually included in a requested file. Keep SRT overlap warnings
visible after a video-only fix. Never shift timestamps or switch output
formats automatically.

Use one polite status announcement when the consequence changes. Keep
focus on the setting being edited. Associate the action with the visible
summary and make details and fixes keyboard accessible. Do not autofocus
the warning action or let a default Enter on another control accept it.
No checkbox, second modal or persistent dismissal.

**Review lifetime and integration boundary.** Rebuild from the confirmed
project and current delivery choices whenever either changes. Invalidate
the prior decision even when the warning count stays the same. Expanding
details has no effect. Bind acceptance to one explicit start and discard
it on rejection, completion or close. A retry requires a fresh action.
Keep the running attempt's settings frozen.

The editor uses [startReviewedExport](../apps/client/src/projectApi.ts)
for single-lane MP4s. A review token identifies the approved snapshot.
The attempt ID tracks the job. Direct legacy API callers retain the
existing start route. Keep advanced export guards in place.

**Isolated freshness guard, 2026-12-18.** The engine's
[DeliveryReview](../apps/engine/src/deliveryReview.ts) holds one pending
review per dialog. It keeps a private plan, copies the validated draft
and returns a detached display plan with a single-use token. Check both
session generation and confirmed project object identity. Ordinary edits
replace the project within one generation. This relies on immutable
project updates. Compare the full draft, including nested track choices.
Every rebuild replaces the previous review even if preparation fails.
Consumption checks the shared output rules and retires the token even on
rejection. A stale token cannot retire a newer review.

**Request ordering, 2026-12-18.** The engine guard owns one active dialog
ID. Create a fresh [client request coordinator](../apps/client/src/deliveryReviewRequests.ts)
with that ID on each opening. On each change, refresh immediately. Pending state
removes the previous start action. Send the assigned revision with the
draft. The engine rejects older or duplicate revisions before touching
the pending token, even after a failed rebuild or consumed review. Only
the latest matching reply can restore the action. Late errors are ignored.
A mismatched reply to the current request leaves review failed until retry.
Close the client coordinator on dismissal and send its ID with the close.

**Reopening, 2026-12-18.** The engine owner calls reopen to retire the
previous token and issue a new ID before accepting revision 1 again.
Check the ID before acting on a request, reply or close. A late close
cannot dismiss a new review. A reply routed to the wrong waiting request
fails that request safely and allows retry. The [simulated transport
tests](../apps/engine/src/deliveryReview.test.ts) exercise these cases.

The engine issues ordered tickets before opening. A dismissed client
ignores late tickets. The engine rejects superseded opens and tickets
from another project generation. Job status remains separate.

**Acceptance checks for integration**

- A safe export takes one start action. A lower rate with no predicted
  loss adds no warning. An affected export needs one deliberate warning
  action, including when using the keyboard.
- Switch burn-in off, change selected rows or restore project rate. Only
  resolved warnings clear. SRT-only review ignores video conversion.
- Swap two affected cues with equal warning counts, then deliver an older
  review late. Only the newest cue details and choices can be submitted.
- An invalid SRT blocks a combined delivery even with a video warning.
  Deselect SRT to review the remaining video before starting.
- Double activation sends one request. An uncertain start permits status
  recovery only. Export again reflects current choices independently of
  the last result.

#### Live export integration review

C4.6 assessment, 2026-12-18. **Legacy MP4 integrated locally.**
Keep the current advanced-project guards. First prove that a reviewed
legacy video starts exactly once with the settings and captions shown.
This exercises the real job lifecycle without introducing another renderer
or changing the unit of publication.

| Boundary | Evidence and risk | Required behavior |
| --- | --- | --- |
| Editor entry, high | [Editor](../apps/client/src/components/Editor.tsx) waits for direct edits and disables export during commands. React may still be rendering the previous snapshot. | Retain these checks. Review the confirmed engine project after queued edits settle. Do not start on an invalid or unconfirmed edit. |
| Dialog lifetime, high | [DeliveryReview](../apps/engine/src/deliveryReview.ts) rotates its ID on reopen. A delayed unconditional open could retire a newer token. | Order opens through one owner. Correlate opening with the current project session and dialog. Ignore obsolete opens before rotating the ID. Clear review on project replacement, close and shutdown alongside existing [reset hooks](../apps/engine/src/app.ts). |
| Request contract, high | [StartExportRequestSchema](../packages/schema/src/api.ts) strictly accepts optional settings and attempt ID. [ExportDialog](../apps/client/src/components/ExportDialog.tsx) treats unknown start errors as uncertain. | Validate reviewed requests separately. A known expired review must return a definite pre-start rejection and refresh choices. Preserve status reconciliation on timeout or ambiguous response. |
| Job creation, high | [Exporter.start](../apps/engine/src/exporter.ts) reads the open project and reserves the active job before asynchronous media checks. Ordinary edits can replace the project within one session generation. | Consume the reviewed token and reserve the job in one synchronous step against the same project object and settings. Never await or fetch a newer project between them. Keep the accepted snapshot throughout rendering. |
| Publication, high | The exporter validates and links one MP4 without overwriting. [CaptionWorkspace](../apps/client/src/components/CaptionWorkspace.tsx) requests a separate browser download. | Keep these paths independent until naming, collision handling, cancellation, partial failure cleanup and reporting of every output are tested. A requested browser download cannot confirm a file was saved. |

**1. Isolated API contract tests.** Use a test-only
route harness and a fake runner. Exercise legacy MP4, burn on/off, existing
rate, resolution and quality choices. No public routes or disk output.
Keep the private plan in the engine. Return only the summary, grouped
consequences and details required for review. Keep the dialog ID, revision,
single-use review token and job attempt ID distinct. Bind start to the
reviewed choices and explicit action. Never retry through the legacy start
path after a review failure.

- Delay the first open until the second is ready. Repeat across a project
  switch. Only the latest dialog can review or start.
- Confirm an edit before opening, then change a cue between review and
  start. The first review reflects the confirmed edit. The stale start
  reserves zero jobs and offers fresh review. Repeat with changed settings.
- Compare selected cue IDs, output rate and duration against the legacy
  render plan. Include a caption tail and a lower rate with and without
  loss. A safe choice needs one action. A warning requires the explicit
  action. An invalid or unsupported choice never reaches the runner.
- Duplicate start and busy cases must leave one active job. A lost response
  is reconciled by attempt ID without resubmitting. A known rejection must
  leave the form editable. Assert unchanged legacy request handling.

**Contract evidence, 2026-12-18.** The [in-memory Fastify harness](../apps/engine/src/deliveryContract.test.ts)
passed 11 cases. It injects out-of-order opens with a sequence scoped to
the project generation. It replaces confirmed project snapshots directly
and records one synchronous job reservation using the real legacy render
planner. Four settings cases matched cue IDs, project-frame duration and
resolved output rate. The tail extended eight frames to twelve only with
burn-in. Invalid, stale and unacknowledged starts reserved no jobs.
The existing status route identified the running attempt after discarding
the start response. Duplicate and busy starts left that attempt intact.

The harness now injects the live endpoints with simulated session and job
ownership. It checks counts and affected IDs without exposing the full plan.

**2. Live single-lane MP4.** The [dialog](../apps/client/src/components/ExportDialog.tsx)
uses a summary from the confirmed project. A stale review returns
REVIEW_REQUIRED before reservation. Transport uncertainty keeps the
existing status checks. [Engine tests](../apps/engine/src/export.test.ts)
exercise confirmed edits, duplicate starts and actual encoded output.
The one-frame cue at frame 2 of a 30 fps project disappeared at 24 fps
and survived at project rate. The longer cue survived both. Standalone
SRT remains unchanged.

**Automated desktop acceptance, 2026-12-19.** A temporary Electron profile
opened a one-second synthetic black video at 30 fps. The dialog listed
only 00:00:00:02 under Affected captions. Export with warnings produced
24 frames with visible text on frames 8–11. After reopening, Use project
rate followed by Start export produced 30 frames with visible text on
frames 2 and 10–14 (zero-based). Reopening after each export restored
project rate and disabled burn-in. This checks controls and decoded
visibility. Owner visual acceptance and standalone SRT checks are separate.

**3. Separate advanced delivery decisions.** [Export eligibility](../apps/client/src/exportStatus.ts),
dialog mounting, the exporter and [render planning](../packages/timeline-core/src/renderPlan.ts)
all constrain advanced projects. Enabling a button alone would expose a
rejected operation. Review worker lifecycle, title ordering, resource
budgets and the adoption gates below before allowing advanced video.
Evaluate SRT-only eligibility independently of media availability.
Combined delivery needs its own publication and recovery design.

#### Adoption gates

- Compare explicit breaks and coordinates (B) against shared surfaces (D)
  on identical overlapping, multiline, multilingual, long-token and
  short-cue fixtures. Require matching visible text, line breaks, layer
  order and frame boundaries at project rate, no clipping or jumping.
  Check conversion and encoded output separately. Prefer B if equally
  consistent with lower measured overhead.
- Verify legacy open/save/reopen, Undo/Redo, SRT bytes and burn on/off
  against the same baseline. Never change project data to fix rendering.
  Recheck after edits, seeks, project switches and font changes. Discard
  stale responses. Never display another project's cached content.
- Test cold and warm caches, eviction, missing fonts, lost assets,
  cancellation and renderer failure. Rebuild from the confirmed snapshot
  without the editor. If fidelity cannot be restored, explain the failure,
  preserve the original and prior outputs, and allow retry or a separately
  reviewed delivery. Never silently substitute a renderer or omit a cue.
- Compare actual editing latency, dropped frames, export time and peak
  process memory at 100/1,000 cues including 4K before setting budgets.
  No production integration until reviewed. Keep titles and animation out
  of this experiment.

**Remaining work.** C4.5 assesses burn-in. C4.6 verifies
legacy output, wrapping, downsampling and short cues before relaxing guards.
Before enabling delivery, cover filename collisions, cancellation, partial
publication failures and review of the exact outputs. File naming, UI,
publication and rendered layout are outside C4.2.

#### Timing, organization and placement

Default to one fresh Dialogue row. A valid file needs no speaker review.
Keep names in the text. Create speaker records only on request. Show grouping,
mapping, sample lines and any Unassigned row only when needed. A quick import
must work with no labels, one-off names or multiple speakers in one cue.

Preserve valid overlapping intervals, including identical starts and nested
cues. Never trim, split, shift or merge words to fit. Display temporary lanes
within a row where needed. Reuse a lane at its exclusive end. Compute layout
on relevant edits, outside the playback loop. Renaming, regrouping and
placement changes leave timing intact. A conflict with an existing title
should offer a fresh row without moving the title.

Resolve simultaneous visible dialogue across all rows in Preview and burn-in
with consistent stacking. If text cannot fit, flag the interval and offer
placement adjustments. This must not block SRT export. Preserve concurrent
timestamps in combined SRT and explain that players may display them
differently. Separate exports remain optional.

#### Overlap indicators

Phase B, 2026-12-18. The native Dialogue list shows ⇄ when any single
intersection with another cue lasts at least 100 ms, including across rows.
Select a cue to see all positive intersections, including shorter ones.
Endpoints that only touch are adjacent. Durations display in rounded
milliseconds. The threshold uses exact timing before rounding.

Settings > Timeline > Editing aids > Show dialogue overlaps controls the
markers and selected-cue details together. It defaults on and takes effect
immediately across projects in the current profile.

The marker is an editing aid. It never retimes cues, changes permissions,
requires verification or appears in output. Track locks reflect explicit user
choices only. Placement and output conflicts remain separate decisions.

#### Timestamp tolerance and exceptions

Target at most 100 ms of technical deviation per endpoint. Keep frame
timing for ordinary cues. Never use that tolerance to shift dialogue for
layout or to correct source synchronization. Speech alignment stays manual
until a separate optional correction feature is approved.

[SRT tests](../packages/timeline-core/src/srt.test.ts) exercise 1,001 cues
per preset, starting 20,000 seconds into the timeline, spaced 2,003 ms
apart and lasting 701 ms. Maximum observed absolute error after import
and export was 21 ms at 23.976/24 fps, 20 ms at 25, 17 ms at 29.97/30,
10 ms at 50 and 8 ms at 59.94/60. Ten more same-rate cycles reproduced
the first export exactly. This excludes rate changes and arbitrary media
rates. Nearest-frame plus SRT rounding costs at most half a frame plus
0.5 ms for representable endpoints. Check actual deltas for unusual rates.

Accuracy alone cannot protect cue duration or concurrency. At 30 fps a
1,001–1,002 ms cue collapses and currently rejects the import. An end at
1,001 ms and another start at 1,000 ms independently map to frame 30,
losing the overlap. A brief gap can also disappear.

#### Dialogue import timing

The internal [parseDialogueSrt](../packages/timeline-core/src/srt.ts) path
shares SRT syntax checks with the single-lane parser. It returns disposable
candidates in file order and original millisecond pairs keyed by cue ID.
Keep these review times outside saved cue records. Reading the file grants
no permission to apply changes. The caller supplies unique provisional IDs.
The [timing tests](../packages/timeline-core/src/srtTimingPrototype.test.ts)
exercise this parser directly. The projection
groups validated millisecond endpoints by nearest frame. For groups containing
both starts and ends at different source times, or any exported endpoint over
100 ms from its source, restore original times for the group. Only values
off the exact frame grid need an offset in a preserved group. This keeps equal
boundaries together. It does not promise exact ordering among near-simultaneous
starts alone or ends alone.

#### Disposable timing experiment

| Synthetic input | Extra endpoint values out of 2,000 |
| --- | ---: |
| 1,000 adjacent 701 ms cues at 30 and 24000/1001 fps | 0 at either rate |
| 1,000 cues including one tiny overlap, one gap and one collapsed cue at 30 fps | 4 |
| 1,000 isolated 1 ms cues aligned to collapse at 30 fps | 2,000 |

Ordinary output matched the live SRT path. For dense, nested and identical
intervals, every start-to-end comparison survived projection and the output
was stable on a second pass at 30, 30000/1001 and 2 fps. These counts
measure values, not serialized bytes or prevalence in user projects.
Exceptional SRT output is simulated. Native storage accepts the generated
offsets. The live single-lane parser and exporter retain their restrictions.

#### Timing edits and history

Keep ordinary entries frame-based. Attach exceptional timing to each affected
endpoint by stable cue identity. The Dialogue parser uses exact offsets in
units of 1/fps.num milliseconds. Even an offset that currently rounds to zero
milliseconds can matter after a fractional-rate move. Use BigInt for exact
intermediate arithmetic and safe integers for JSON.

| Action | Timing policy |
| --- | --- |
| Edit words, style, speaker or row | Preserve both endpoints. Deleting a neighbor never recomputes surviving offsets. |
| Trim | Clear only the deliberately changed edge's offset. A no-op leaves both intact. Require positive exported duration. |
| Move | Add the same frame delta to all selected entries and retain offsets. Recheck locks and placement. A new overlap triggers stacking. Leave neighbors unchanged. |
| Before project start | Check effective time as well as frame index. Reject an invalid batch together and offer the earliest valid position. Never silently truncate. |
| No positive frame span | Keep a positive millisecond interval in the transcript and SRT. Flag video exclusion. A deliberate extension to a positive frame span restores eligibility under the row's output settings. |
| Change frame rate | Reproject effective times together at the new rate. Never reuse offsets in the old rate's units. Recheck duration, overlaps and video eligibility. Keep original records for Undo. |
| Undo and Redo | Restore exact affected records including offsets and IDs in one confirmed history action. Do not reconstruct them from rounded export times. |

At 30000/1001 fps, thirty single-frame moves matched one 30-frame move,
including a 1 ms overlap. Deletion, trimming, new overlap with a stationary
neighbor, negative start rejection, inverse batches and a collapsed cue
reprojected at 24000/1001 fps passed in memory. No client history, renderer,
disk format or migration was exercised. Never infer lost legacy precision.
The disk schema now validates bounded offsets.
Runtime timing edits remain deferred.

Test identical, nested, adjacent and three-way overlaps, sub-frame cues and
fractional FPS. Check stable post-import timestamps after grouping, style changes,
save/reopen and Undo/Redo. Test invalid intervals separately. The current
parser, validator, preview mapper and exporter still enforce one lane.

#### Schema 9 storage

[StoredProjectSchema](../packages/schema/src/dialogueStorage.ts) validates
version 9 disk records. Keep the version 8 fields except `captionCues` and
the version number. Replace the single lane with required `dialogueTracks`
and `speakers` arrays. Both default to empty on creation. Do not save a derived
transcript, display lanes or a second copy of cue text. Keep existing title
clips intact. The following fragment shows only the changed project fields
at 30000/1001 fps.

```json
{
  "schemaVersion": 9,
  "speakers": [{ "id": "jo", "name": "Jo" }],
  "dialogueTracks": [{
    "id": "d1", "name": "Dialogue", "order": 0,
    "locked": false, "burn": true, "srt": true,
    "cues": [
      { "id": "a", "start": 0, "end": 30, "endOffset": 30000,
        "speakerId": "jo", "text": "Jo: Hello" },
      { "id": "b", "start": 30, "end": 30, "endOffset": 30000,
        "text": "Hi" }
    ]
  }]
}
```

The first cue ends at 1,002 ms. The second spans 1,001–1,002 ms in SRT
and has no positive video span. Show its video limitation in the editor.

| Record | Storage validation and defaults |
| --- | --- |
| Speaker | Unique nonempty string ID and trimmed name of 1–80 characters. No inferred identity. Deletion must clear or reassign references atomically. |
| Dialogue row | Unique nonempty string ID, existing track-name rules, unique nonnegative safe integer order within dialogue, three required booleans and a cue array. New rows default to unlocked, burn eligible and SRT enabled. Burn still requires export opt-in. |
| Cue | Nonempty string ID unique across dialogue rows, safe nonnegative integer start/end frames, legacy caption text constraints, optional valid speakerId and optional signed integer offsets. Permit concurrent intervals. Preserve source array order and derive chronological order for display. |
| Styling | Optional row and cue `style` objects use partial TextStyle fields with the existing bounds. Omitted fields inherit. Treat each effect as one field, with null disabling an inherited effect. Absent dialogue styling uses the legacy caption renderer. |
| Titles | Existing visible and locked semantics remain. Optional `srt` defaults to false. Optional row `style` uses the same bounds. Keep all existing clip style fields explicit. Defer title inheritance writes until explicit overrides can be distinguished from defaults. |

Use strict validation for new records. Reject mixed representations before
schema parsing can discard fields. Scope title and dialogue identities by
kind. Never reinterpret a legacy clip ID as a dialogue cue ID. Unknown
versions must fail before fallback or save.

**Offset encoding.** For each exceptional endpoint store a signed safe JSON
integer in units of 1/fps.num ms. Omit zero. With positive safe FPS components
let D = 1000 × fps.den and T = frame × D + offset. Require −D/2 ≤ offset < D/2
to match nearest-frame ties rounded up. Use exact integer arithmetic for
intermediate values. Reject negative T, reversed timing, unsafe conversions
or a nonpositive SRT interval after rounding T/fps.num to milliseconds.
An equal-frame interval requires positive effective duration. Never feed it
to a video-only path. Capabilities for editing or exporting unsupported
values must fail explicitly. Reuse the [edit policy](#timing-edits-and-history).

#### Upgrade safeguards

The owner chose lightweight migration during private development. Keep the
existing version checks, on-open warning, relational validation and rolling
backup. [ProjectStore](../apps/engine/src/projectStore.ts) reads versions
1-8 without rewriting. The next save, including autosave, converts a nonempty
lane into one unlocked Dialogue row with ID `legacy-dialogue`, order 0, both
output flags true and no inferred speakers. Preserve cue order, IDs, timing,
titles and other supported fields. Empty lanes create no rows.

Only the lossless subset uses single-lane controls. Other valid snapshots keep
native rows through live wording commands and history. Preview uses the
default style. Expand Text lists cues and titles by start time and row.
Select to seek and edit wording. Locked rows are read only. Switching cues or
leaving the workspace saves valid edits. Timing, SRT and export stay disabled.
[Compatibility fixtures](../apps/engine/src/dialogueStorage.test.ts) cover
old versions, current round trips, unsupported data and backup rotation.

The previous validated main becomes the backup. A second save replaces that
backup. Copy the project before editing if older builds are needed. Before
public distribution revisit durable pre-upgrade copies, explicit confirmation,
restoration support and broader compatibility checks. These are deferred.

#### Impact preview

C2 is internal and read-only. [previewDialogueImport](../packages/timeline-core/src/srtPreview.ts)
consumes the C1 result, current project and proposed grouping. The default
is one fresh file row. Speaker suggestions stay provisional. Uncertain and
unlabelled lines appear once in Unassigned when grouping by speaker. Preview
destination keys are local to the proposal and cannot serve as saved row IDs.

- Report source span through the latest end, individual original and proposed
  times, changed cue count and cues with no whole-frame duration. Count each
  source cue involved in an overlap once, including brief intersections
  hidden by the optional editor display threshold.
- Show new rows and additions separately from existing titles, Dialogue cues
  and media clips retained. Concurrent content uses proposed project timing.
  Only locks and intersections on explicitly targeted existing rows block
  the proposed mapping. Touching endpoints are safe. No replace or skip path.
- Display the advanced output warning independently of conflicts. A clear
  mapping grants no permission to import. Cancel by discarding the result.
  Rebuild after edits, reparse on FPS changes and require fresh review if
  impact changes. No preview or confirmation control is wired to the editor yet.

#### Reviewed import transaction

C3 is internal. [ProjectSession](../apps/engine/src/session.ts) queues a fresh
review against its open snapshot. [DialogueImports](../apps/engine/src/dialogueImport.ts)
reparses the file, maps zero-based source positions to fresh cue IDs, checks
destinations and prepares the exact additions. Grouping and creation of
provisional speaker records are separate opt-ins. New rows are unlocked with
burn and SRT flags enabled. Existing row settings are preserved.

The engine returns a detached preview and, for eligible proposals, a one-use
command. The command carries only a session token. No HTTP review endpoint or
desktop approval action exists yet. C5 must show the latest returned review,
including speaker creation and output implications, before sending its command.
Cancel the pending review on dismissal. Never log tokens or subtitle contents.

- A new review, successful edit, project switch or cancellation invalidates
  the outstanding approval. Recovered projects must be saved first. A failed
  save leaves the handle usable after checking the operation receipt.
- The engine retains the before/after Dialogue rows and speakers in session
  memory. Undo and Redo require matching Dialogue state and FPS and each
  return a fresh inverse handle. Opening or closing clears these handles.
  Client history releases abandoned redo handles on confirmed new edits.
  If that request fails the engine retains the handles until session close.
  See the repeated-import check in the manual testing guide.
- The 2 MiB source limit and 8 MiB review, command and receipt checks apply
  before approval. Recheck both directions on execution. ProjectStore verifies
  the expected main before replacement, including when Undo returns to v8 in
  memory. Disk remains v9. This comparison provides no cross-process file lock.

Transaction requirements for integration testing

1. Use one bulk command. Recheck project identity, revision or equivalent
   confirmed snapshot, FPS, locks, IDs, conflicts and explicit choices at
   confirmation. Reject stale previews with a fresh review. Validate the
   resulting rows together. Preflight serialized command, inverse and redo
   against transport limits. Reject oversized batches before mutation.
2. Save once through ProjectSession. Record one confirmed inverse covering
   added rows, entries, speaker records and any explicitly displaced content.
   Undo restores original IDs, order and settings. Redo restores the same
   imported IDs. Keep history session-local. Reconcile uncertain responses
   before retrying. Failed or cancelled imports leave history unchanged.

#### Acceptance gates

- First slice on schema 8. Project mixed titles and captions into one ordered
  list. Test tied starts, same IDs across kinds, blank projects, locked rows,
  and unchanged source JSON. No persistence, playback or export changes.
- Before enabling advanced rows, verify save, reopen and backup recovery.
  Compare legacy preview boundaries, layer order, duration, MP4 frames with
  burn-in on and off, and SRT output against the same source fixtures.
- Before enabling import. Test mixed manual and imported edits, style reset,
  combined speaker groups, overlapping output choices, stale confirmation,
  rejected writes, cancellation and exact Undo/Redo. Repeat 100/1,000-entry
  measurements with the engine and representative media. Check oversized
  batches fail before any partial save.

### Delivery order and acceptance

**Workspace sequencing review, 2026-12-19.** Bring forward navigation and
selection within the existing Text area. Keep multi-row creation, SRT
confirmation and advanced rendering behind their existing checks. This
lets the owner assess organization on ordinary projects without converting
an exportable project into one that cannot export.

1. **Implemented locally, 2026-12-19.** [Editor](../apps/client/src/components/Editor.tsx)
   selects clips and waits for direct edits. [CaptionWorkspace](../apps/client/src/components/CaptionWorkspace.tsx)
   selects cues locally. Reuse [cue draft tests](../apps/client/src/components/CaptionWorkspace.test.tsx),
   [Text selection tests](../apps/client/src/components/modal.test.tsx)
   and [transcript identity tests](../packages/timeline-core/src/transcript.test.ts).
   Switching between a Title and a cue waits for confirmation and clears
   the former selection. A failed or invalid change keeps its original
   editor. New cues require Add or Cancel. Locked Dialogue is readable.
   The transcript can distinguish IDs shared across kinds. The legacy
   command validator rejects duplicate IDs, so keep that projection test
   separate from editable project fixtures. Media selection is independent.
2. **Implemented locally, 2026-12-19.** Expand Text uses the existing
   transcript for a single chronological Title and Dialogue list.
   Title selection resolves the row and clip against confirmed data,
   seeks and opens Properties. Dialogue keeps its existing editor.
   Locks, hidden titles, speaker marks and overlap hints remain visible.
   The Dialogue strip still edits cue timing only. Import SRT retains
   its existing caption replacement confirmation.
   A synthetic 1340 × 800 Electron run showed all three sample entries,
   including a title and cue starting together. Changing title font size,
   editing a cue, undoing and redoing the cue edit, then reopening the
   project preserved both edits. Owner UX review remains open.

   **Development desktop check, 2026-12-19.** An isolated Vite and
   Electron run repeated the mixed-project edit, Undo/Redo and reopen
   at 1340 × 800 and 1152 × 720. All three sample entries fit without
   horizontal page overflow. The test used the development client and
   engine with a temporary profile and a scripted folder picker. It did
   not exercise the PowerShell launcher itself.

   At 1152 × 720 on a fresh profile the timeline grew from 280 to 440 px
   on Expand Text and remained at 440 after collapse and reopen. The
   selected Title panel shows guidance while editing requires the smaller
   Properties pane.

   **Fixed locally, 2026-12-19.** Automatic expansion now uses a temporary
   display height of at least 440 px. The splitter starts at the displayed
   height. A manual resize or layout reset takes precedence. Previously
   saved heights remain unchanged because an intentional 440 px preference
   cannot be distinguished from an older automatic resize. The 1152 × 720
   desktop retest measured 280 → 440 → 280 twice including project reopen.
   A manual change to 430 px persisted after collapse. Component checks
   also covered a 520 px starting height, dragging and Reset layout.

   For shared controls, keep a single editable draft per entry. Evaluate
   reusing the Title editor in the workspace with advanced formatting in
   Properties. Avoid a second independently editable copy of the wording.
3. On a single-lane project, verify editing both kinds, switching back,
   Undo/Redo, reopening, MP4 and standalone SRT. Do not change saved
   records simply by opening the workspace. Verify the advanced project
   restrictions separately before exposing additional controls.

#### Existing delivery sequence

1. **Complete internally**. The [speaker analyzer](../packages/timeline-core/src/speakerLabels.ts)
   suggests labels recurring in at least two parsed cues, retaining spelling
   variants. Single occurrences, mixed dialogue and possible inline replies
   go to review. Unrecognized cues remain unassigned. Repeated headings can
   look like names, so suggestions require human review. Tests cover Unicode,
   ambiguity and preservation of source text and timing. Import UI is unchanged.
2. **Complete internally**. The [disposable preview](../packages/timeline-core/src/srtPreview.ts)
   groups parsed cues into a fresh file row by default or suggested speaker
   rows plus Unassigned. Remap by cue ID to combine, rename or redirect groups.
   Each cue appears once. Existing rows require explicit IDs and supplied
   occupancy intervals. Locks and intersections block the proposal. Touching
   boundaries are valid. Discarding the result cancels the preview. The caller
   must rebuild from current project data before confirmation. There is no
   UI, project write, skip or replacement action in this step.
3. Desktop and storage baseline complete. The read-only
   [transcript projection](../packages/timeline-core/src/transcript.ts) combines
   confirmed Text clips and captions without changing either collection.
   Ties follow Text row order, then Dialogue row order and stable IDs
   within each row. Hidden and locked titles remain searchable by callers.
   The Text workspace uses this projection. It accepts simultaneous
   entries independently of the current SRT parser's restrictions.
   Confirm scope before schema, time math or export architecture changes.
4. **C1 and C2 complete internally.** The Dialogue parser and
   [impact preview](#impact-preview) support concurrent candidates. Keep
   the single-lane path in place until transaction and output checks pass.
5. **C3 complete internally.** Verify output compatibility in C4 before
   connecting the review and confirmation controls in C5.
   Integrate non-destructive import, shared Properties and transcript editing
   incrementally. Verify manual and imported coexistence, lock handling,
   save/reopen, one-step Undo/Redo and unchanged legacy MP4/SRT output.
6. Evaluate reimport and AI generation separately after the manual path works.

## Current implementation

Status: **foundation, manual workspace, SRT interchange and optional burned-in export implemented locally; desktop
acceptance pending.** One plain-text, timeline-fixed cue lane, saved-project
migration and undoable commands are available. Styling controls and speech
generation remain planned.

**Separate editable Text tracks are implemented locally.** These are timed
picture objects in the main timeline, with font/size/color/bold/italic/alignment,
position/resize, locks, visibility and ordering above all media. They export by
default and are not SRT cues; SRT cannot preserve layered typography/placement.
This document's deferred subtitle styling/generation statements refer only to
the independent SRT lane, not Text properties.

### Current UI

- A **caption panel** docked directly under the main timeline, **collapsed by default**.
  - Collapsed: a thin strip showing the cue count, a density marker for where captions exist, and an Expand button. Nothing else competes with the main timeline.
  - Expanded: the timeline area grows to at least 440px to make room, then the
    panel and media rows share that space; the layout splitter still works.
- **Shared time axis.** The caption lane uses the same playhead, zoom and horizontal scroll as the main timeline, so a cue always lines up with the video above it. Without this the separation would be disorienting.
- Two views inside the panel:
  - **Timeline view:** cues as blocks on one lane; drag to move, drag the edges to retime, split and merge.
  - **Text view:** a chronological list alongside the selected cue's text/timing
    editor. Selecting a cue pauses and seeks to it. Add caption creates a new
    cue explicitly. Existing cue edits save in one Undo step on switching cues,
    collapsing or leaving Captions. Cancel draft discards changes. Times are
    exact whole project frames, with timecodes in the list. Finish editing or
    cancel before dragging.
- Preview shows the current cue including valid edits as bottom-centered white multiline text
  with a dark shadow, scaled with the project canvas. Markup is literal text.
  Cues may continue beyond media; editor playback includes their duration.
- Styling controls for the whole track (font, size, colour, outline, position)
  are planned, not implemented. Per-cue overrides come later.
- The caption panel is not part of the main-timeline selection. Editing a cue never changes video clips and the reverse.

## How it would work

### Future generation option (deferred, no model selected)

- Fits the existing quick-action pattern: the assistant proposes "Generate captions", the user confirms, the result is a **reviewable candidate**, and only inserting it changes the project (one undo step).
- Speech-to-text runs as a new module of the local Python service (the same modular idea as the vision service), using an offline model such as `faster-whisper` on CPU, with word-level timestamps and a language setting. Model choice and licence need a check before we commit.
- Input is the audio of the clips on the main timeline (or a selected range). The engine extracts audio with FFmpeg, sends it to the service, and groups words into cues (line length, reading speed, break on pauses).
- Transcripts are cached per asset, like CLIP scores, so re-running after a small edit does not retranscribe everything.

### Current data foundation

Kept out of `project.tracks` so the main timeline code never sees captions.

```ts
type CaptionCue = {
  id: string;
  start: number; // timeline frames
  end: number;   // timeline frames, exclusive
  text: string;
};

// Schema 8 retains captionCues: CaptionCue[] and separate textTracks.
// Version-1/2 loading migrates explicitly; v1 receives an empty caption lane.
```

Cue text is nonblank, at most 2000 characters, and stored verbatim (no markup
interpretation). Timing uses safe integer project frames. The lane cannot overlap
itself, but adjacent cues are allowed. Manual cues remain fixed in timeline time
through media edits; source-following generated cues and stale warnings come later.
Frame-rate changes/first-import FPS adoption are blocked once cues exist.
Disk schema v9, legacy migration, unsupported-version guards and single-lane
round trips are implemented. See [Versioning](./03-data-model.md#versioning).
For single-lane projects the cue array extends editor playback duration and draws subtitles in Preview.
Default video export includes media and visible Text, without SRT subtitles. Optional burn-in renders saved cues and
extends through trailing cues over black/silence; SRT can be exported separately.

### Commands (all undoable, same command layer)

Wording-only edits submit `SetDialogueText` with trackId, cueId and text.
The [row edit](../packages/timeline-core/src/dialogue.ts) changes only the
target cue's words. Its inverse uses the same IDs and previous words.
The legacy editor addresses the default `legacy-dialogue` row. See the
[integration limits](25-system-ownership.md#step-4-dialogue-integration).

`AddCaptionCue`, `SetCaptionCue` (including combined text and timing edits)
and `RemoveCaptionCue` retain exact inverses and normal engine autosave. One
atomic batch can add several cues; a failed batch saves nothing. These commands
are exposed through the caption workspace. Split batches shorten the
first cue and add the second, retaining the text on both halves. Merge batches
remove the next chronological cue before extending the first across any gap,
joining text with a newline. Each batch is one Undo step. Dragging constrains
whole-frame bounds to adjacent cues; Escape, lost capture, pointer cancellation,
project changes or disabled editing discard the gesture. Track styling, source
anchoring and generated-candidate insertion remain future slices.

### Export

- Implemented: Burn in captions is off by default in video Export. FFmpeg's `ass`
  filter uses a per-attempt generated ASS file, with frame-exact static-cue
  timestamps restored before output-rate conversion. Trailing cues extend black
  video/silence; the SRT lane alone still requires media or visible Text before video export.
- Implemented: separate saved-cue `.srt` download from the caption workspace.
  Times use nearest milliseconds; extremely high frame rates may not round-trip
  every frame. Blank lines inside a cue are rejected with editing guidance.
- Implemented: UTF-8 `.srt` import, capped at 2 MiB. Full validation precedes any
  change; nonempty lanes require replacement confirmation. Times round to project
  frames; raw/rounded overlaps and collapsed cues reject the whole import.
  Replacement is one confirmed Undo/Redo step without modifying media clips.
- Native font fallback/wrapping can differ slightly from Preview's fixed
  white bottom-centered text/shadow. Review a short export for the target language
  and canvas. Details: [Preview/export](./05-preview-and-export.md#manual-captions-and-subtitle-export).

## Open design questions

1. **Do generated captions follow video edits?** Manual cues are timeline-fixed
   for the approved foundation. If the user splits, deletes or moves clips after
   generating captions, cues can drift off the speech.
   - Option A: cues are in timeline time, so they stay where they are and the user fixes them. Simple, but easy to break silently.
   - Option B: cues are anchored to source time (the transcript lives on the asset) and are mapped to the timeline through the clips, so they follow cuts automatically. More work, but matches what users expect.
   - Leaning towards B for generated cues, with the transcript kept per asset. Decide when we design it.
2. **Stale-caption warning** (needed for either option): flag cues whose underlying clip changed.
3. **Styling depth** for the first version: one track style versus per-cue styling, and whether to offer animated or word-highlight captions (popular on short-form video, and word timestamps make it possible later).
4. **Languages and accuracy:** target languages, a model-size versus speed setting, and how to show low-confidence words for review.
5. **Multiple caption tracks:** decide how multiple subtitle destinations map to storage. Today only Text supports multiple rows.

## What to keep in mind now

- Keep time in integer frames, which the cue model already assumes.
- Keep the shared playhead clock and zoom independent of one specific timeline component, so a second lane can reuse them (the current `PlayheadClock` and `timelineMath` already are).
- Maintain the schema version check and explicit migration hook.
- Keep the Python service modular so a speech module can sit next to vision.
- Plan the layout so a collapsible panel under the timeline fits (the layout is already configuration driven).

## Historical direction (2026-11-10, superseded by the delivery order above)

Auto-captions are on the plan, after crop. Recommended phasing, awaiting final owner answers:

- **Phase 1, no AI:** the caption track and manual cues (schema, commands, caption panel, preview overlay, burned-in export and `.srt` import/export, basic styling).
- **Phase 2, auto-generate:** speech to text added as a candidate producer for the same cues. Recommendation: local Whisper (private, offline, no cost) with a model-size choice and progress display; a cloud option could come later as a clearly labelled setting.
- **Questions still open:** local-only for the first version; model download on first use versus bundled; English only versus multilingual first; plain subtitles first versus word-highlight styling.

### Original suggested build order

1. Schema, migration and cue commands with tests (no UI): implemented locally.
2. Caption panel: text view and timeline view on the shared axis, manual cues only, with preview overlay: implemented locally; desktop acceptance pending.
3. Export: burned-in and `.srt`, plus `.srt` import: implemented locally; native acceptance pending.
4. Speech module and the generate-captions quick action as a candidate.
5. Follow-the-edits behaviour and the stale-caption warning.
