# 25. Architecture, systems and maintainability

### Unified Text model

`timeline-core/timedText.ts` projects legacy captions, title clips and
dialogue cues to one read-only list. The project remains authoritative.
Use the storage kind, track ID and clip ID together until migration because
existing projects can reuse IDs across kinds. Keep empty tracks and the
original display order within each group. A display lane has no saved ID.

- Preserve start and exclusive end, including signed sub-frame offsets.
  A positive subtitle interval may have equal frame indices. `retimeText`
  drafts moves and trims for title clips and native dialogue. The original
  single-lane caption editor still constrains edits to its free gap.
- Keep per-clip typography, runs, placement, optional speaker identity,
  track styling and explicit clearing of inherited styles. File origin
  must never determine which controls become available.
- Preserve video visibility independently of optional burn-in and SRT.
  Hidden titles may still contribute to SRT. A title already rendered as
  part of the picture must never be burned a second time.
  `textOutputPreference` resolves the same defaults and overrides for the
  export dialog and planner. The planner checks duplicate and stale choices.
  Match both track kind and ID. Settings apply to the current delivery only.
- Existing reducers own lock checks, destination validation and Undo.
  The projection is derived and must never be written to disk.

Shared overlap policy and remaining integration sequence

1. Implemented. `timedTextSlots` uses exclusive ends to share display
   lanes without changing clip order or canvas positions. Preview and ASS
   composite in saved array order within each track. A selected Text
   destination accepts overlap. Fresh imports still allocate tracks.
   Frame ranges and lock checks remain enforced. The legacy single caption
   lane and media tracks keep their own collision policies.
2. `TimedTextTrackLabel` owns row controls and uses the existing deletion
   confirmation. Text commands and subtitle transactions still validate
   separately. `CaptionWorkspace` selects the subtitle destination by ID
   and pins the row during a new draft. Text and subtitle selections use
   the same Properties area with words before collapsible Timing. Keep
   unsupported metadata intact during partial edits and Undo.
3. Replace import type selection with one impact review once all entries
   can retain precise timing and editable styling. Keep speaker grouping
   optional and let the editor choose video and SRT delivery independently.
4. Before switching storage, compare old and converted projects after
   save, reopen, backup recovery, Undo and export. Include colliding IDs,
   locked and hidden rows, short cues, rich text and managed SRT assets.
   Retire duplicate write paths only after parity is demonstrated.

### Subtitle styling assessment

The subtitle Preview and desktop measurement page use the same
DOM layout and default appearance. Measurement assumes Arial at weight 600.
The rasterizer reads the computed foreground color and retains a fixed
shadow. Both export review and delivery reject unsupported effects.

`resolveTimedTextStyle` merges defaults, track settings and clip overrides.
Undefined inherits and explicit null clears an effect. For A2 the
`SetDialogueColor` command writes only the cue color. A null command value
removes the override. The transcript resolves track and cue colors for
Preview and export. Each measurement batch carries matching color slots
when needed, and the image request carries the same resolved foreground.
The desktop schema rejects invalid colors or mismatched batch lengths.
SRT serialization remains independent of appearance.

Keep automatic stacking as the default. A shared style implementation needs
the same resolved typography in Preview, measurement and rasterization.
Test wrapping, safe area overflow, memory limits, short cues and SRT bytes
before relaxing the export guards. Manual placement also needs persisted
coordinates and an explicit rule for interaction with automatic stacking.
That choice is pending. No renderer or storage changes in this assessment.

### Timed text gestures and removal

Text is picture content with per-clip design and placement. Subtitles
represent speech with timing offsets, speaker metadata and optional burn-in.
Both may contribute to SRT. Overlap handling is a layout rule.
`CaptionWorkspace` drafts subtitle movement and calls `EditDialogueCue`
once on release. Movement preserves both offsets. Trim snaps only the
edited edge. `allocateTimedTextRows` controls display lanes during a drag.

`useTrackDeletion` owns confirmation for populated timed text tracks.
`DeleteTimedTextTrack` is a session transaction. The engine checks project,
revision, row type, ID, lock and count before saving the change and issuing
an Undo token. Empty-row commands retain their existing restrictions.
Media tracks need a separate decision on references across tracks.

### Managed SRT sources

`SubtitleAssets` owns file selection for managed copies and one-time review.
It also requests removal of a managed source. `Timeline` reports the drop
destination and `Editor` validates the row. `DialogueImport` owns review.
Engine `subtitleSources.ts` owns file validation, hashing and storage.
`DialogueImports` owns approval and history for source changes and placement.
`projectStore` owns disk version selection. Removal keeps files for Undo
and backup recovery. No automatic cleanup runs.

[Milestones](09-milestones.md) · [Runtime invariants](ARCHITECTURE.md) · [Polish backlog](24-product-polish.md)

## Decision and scope

2026-12-17, source baseline `58a846f`. Keep the existing application and
package boundaries. Give each shared rule an identifiable owner and let
callers request that behavior through a small interface. Start where two
features already make the same decision. Keep UI drafts local and engine
validation authoritative. This review approves no runtime changes.

The initial audit traced editing paths in source and existing tests.
Later checks and approved fixes are recorded under each step.
The map covers the paths relevant to the next Dialogue work. Packaging,
AI, release work and a general visual redesign are outside this review.

## Editing aids

Give users control over optional visual guides. Explain what disappears,
where the preference applies and whether it affects output. Use the existing
profile preference mechanism for display choices across projects. Keep the
underlying data, permissions, history and output independent. Review any
indicator whose absence could imply verification or hide a restriction
before making it optional.

For Dialogue, Settings and CaptionWorkspace share useDialogueOverlapPreference.
Turning it off skips interval analysis for display and hides both markers and
details. Speaker uncertainty and existing lock labels stay visible.

## Confidence and verification

For inferred or imported information, the feature that interprets the evidence
owns its classification. Keep source, confidence and user confirmation
independent. Define what can proceed with a suggestion and what needs review
based on the consequence of error. Later analysis can flag conflicts but must
preserve user decisions until explicitly corrected. Keep review indicators in
the editor. See [speaker uncertainty](15-captions-concept.md#speaker-uncertainty)
for the first application. Defer numerical thresholds until tested against
representative examples for that particular decision.

## Timed text ownership (proposed)

The source determines how an object is created. Its editable type determines
how it behaves after creation. Keep the current ownership map below as the
implementation reference until each change is verified.

- The SRT reader owns file decoding, source order, original times and errors.
- A pure planner in timeline-core accepts timed entries, allocates fresh
  rows and reports impact. It knows nothing about React or file access.
- The engine validates and binds the proposed change to the reviewed project.
  The client displays the plan and requests confirmation. The importer owns
  no editing state after insertion.
- The Text system owns normal editing and track actions. Editor coordinates
  one active edit target, independently of paste destination and playhead.
  Properties delegates to the appropriate editor. Finish a pending edit
  before switching. On failure retain the original target and draft.
- Keep timing conversion and export decisions with their existing owners.
  Do not derive speaker identity or burn-in eligibility from a track name.

See the [import plan](15-captions-concept.md#unified-text-import-plan).

## Ownership map

### Diagnostic Recorder

The [recorder](../apps/client/src/diagnosticRecorder.ts) owns validation,
bounded storage, aliases and the manual summary. The development editor
starts and stops [observers](../apps/client/src/diagnosticEvents.ts) on its
own clock. Command receipts own edit outcomes. Each player reports its
own readiness and start results. Timeline records only the final scrub.
Observers never control playback, resolve edits or start an upload.
Capture a session handle when work begins and use that same handle for
its result. See [coverage and limits](27-developer-tools.md#candidate-scope).

### Offline Help

`helpContent.ts` owns guide IDs, categories and steps. `HelpGuides`
renders and searches that same collection for desktop and compact views.
Keep instructions usable without the illustrations. `HelpMotion` uses
the schema preset catalog, Motion Controls defaults and shared transform
sampler on a fixed teaching stage. It owns one cancellable mascot animation
and never opens media or drives the project clock. The schema remains
authoritative for error codes. Help and Settings share DeveloperToolsSwitch.
Keep report drafts under the existing report panel and dialog close guards.

### Export

- The client [Export Manager](../apps/client/src/components/useExportManager.ts) owns draft choices, review requests, the
  submitted plan snapshot, request identity, status polling and cancellation.
  The [dialog](../apps/client/src/components/ExportDialog.tsx) routes explicit actions. The [summary](../apps/client/src/components/ExportSummary.tsx) presents its state. Keep lifecycle
  observations free of file paths, raw engine messages and project names.
- DeliveryReview and planSubtitleOutput own eligibility, video timing,
  selected subtitle counts, warnings and file grouping. Only a matching
  review may start an export. A recovered foreign job has no local plan.
- Exporter owns rendering, cancellation cleanup, validation and publishing.
  Only returned paths confirm completed files. Never infer an MP4 from
  encoder settings alone. The editor cannot override the engine's decision.

### Other systems

The proposed [diagnostic recorder](27-developer-tools.md#one-owner-and-a-narrow-event-contract)
owns capture and report formatting. Editor, playback and engine owners retain
all decisions about commands, state and recovery.

For Motion Lab changes, use the [design, preview and interchange boundaries](26-motion-lab.md#ownership-and-safeguards).
The local library and applied project copies have separate lifetimes.

| Responsibility | Current owner and consumers | Assessment and boundary |
| --- | --- | --- |
| Editing tooltips | [ControlHints](../apps/client/src/components/ControlHints.tsx) owns one popup, delay, focus, placement and cleanup per window. [TooltipButton](../apps/client/src/components/TooltipButton.tsx) supplies accessible button and disabled descriptions. | Use data-hint for new controls. Preserve independent labels, warnings and errors. Keep the one-second hover delay and immediate keyboard feedback. Only the themed background is translucent. |
| Confirmed project | [ProjectSession](../apps/engine/src/session.ts) queues mutations and saves before adopting the result. [ProjectStore](../apps/engine/src/projectStore.ts) handles files and backup recovery. | Established. Keep persistence out of UI controls and pure reducers. |
| Commands and history | [Reducer](../packages/timeline-core/src/reducer.ts) validates and produces inverses. [Editor](../apps/client/src/components/Editor.tsx) coordinates responses. [CommandHistory](../apps/client/src/commandHistory.ts) owns session stacks. | Established. One confirmed batch advances history once. Preserve reconciliation of unknown outcomes. |
| Workspace | [Layout](../apps/client/src/layout.ts) selects mode and validates preferences. Editor owns visible panels. [WorkspacePanel](../apps/client/src/components/WorkspacePanel.tsx) owns temporary Peek. | Keep editors mounted. Panel visibility and opacity never enter project commands, playback or export. |
| Appearance | [Client theme](../apps/client/src/theme.ts) supplies colors before React mounts. The [preference owner](../apps/client/src/appearance.ts) validates profile values and follows the system when selected. Home and editor share the same Settings controls. [Frame colors](../apps/shared/windowColors.ts) supply the header and Windows overlay. The main process accepts only Dark or Light from its trusted main frame. | Accent changes preserve editing and warning indicators. No project, footage or export writes. [Desktop checks](../apps/client/theme-review/check.cjs) use the live renderer. |
| Startup window | [Window state](../apps/desktop/src/windowState.ts) owns placement and desktop profile writes. [Appearance](../apps/client/src/components/WindowSettings.tsx) uses the same validated bridge from Home and the editor. | Only the main window records normal bounds. Fit the current work area. Invalid state falls back to automatic placement. No project writes. |
| Application shell | [Desktop](../apps/desktop/src/main.ts) owns the Windows frame, system controls and native menu. [ApplicationHeader](../apps/client/src/components/ApplicationHeader.tsx) owns global dialogs and distributes registered secondary commands between inline and overflow placement. | Workspaces supply handlers and availability. Keep draft, close and export decisions with their original owners. No project state in the frame. |
| Text browser | Editor provides the optional panel and Properties host. CaptionWorkspace renders the chronological list and coordinates cue drafts and selection. | Keep the same selection across hosts. Opening the list must not alter history or timeline dimensions. |
| Input and action routing | [Shortcuts](../apps/client/src/shortcuts.ts) resolves editing keys. [CommandMenu](../apps/client/src/components/CommandMenu.tsx) handles menu focus and navigation for header and track actions. | Keep the header registry scoped to application actions. Preserve timeline shortcut semantics and text input behavior. |
| Selection and draft handoff | Editor coordinates clip and cue changes through `afterDirectEdit`. [CaptionWorkspace](../apps/client/src/components/CaptionWorkspace.tsx) owns subtitle drafts and selection. | Finish before switching, preserve invalid drafts, and route Delete to the active selection. Keep locked and unsaved cues protected. |
| Paste | Editor holds clipboard and conflict state. [Destination policy](../apps/client/src/pasteDestination.ts) resolves selection and locks for [media](../apps/client/src/timelineOps.ts) and [Text](../apps/client/src/textOps.ts). | Planners own compatibility, messages, asset lookup, duration, collision checks and row creation. |
| Gesture lifecycle | Timeline, [TextTimelineRows](../apps/client/src/components/TextTimelineRows.tsx) and CaptionWorkspace own different gestures. [Timeline math](../apps/client/src/timelineMath.ts) provides conversion and snapping. [Timeline operations](../apps/client/src/timelineOps.ts) resolves ordinary media drops for preview and submission. | Keep neighbors fixed during moves. Explicit trims and insertion retain distinct behavior. |
| Media track deletion | Timeline and timed text share the Cancel-first TrackDeletionDialog. Timeline operations identifies affected links and plans one media command batch. | Check project identity and locks again before submission. Preserve surviving clips and restore links with Undo. |
| Properties | [ClipProperties](../apps/client/src/components/ClipProperties.tsx) settles grouped inputs. [TextProperties](../apps/client/src/components/TextProperties.tsx) holds formatting drafts. CaptionWorkspace distinguishes new and existing cues. | Share a finish/cancel contract where useful. Keep control-specific validation, explicit Add and grouped Undo. |
| Dialogue data | [Storage schema](../packages/schema/src/dialogueStorage.ts) validates v9. Live snapshots use v8 for lossless single-lane data and v9 otherwise. [Transcript](../packages/timeline-core/src/transcript.ts) derives ordered entries. | Block legacy replacements of advanced rows. Never persist a second transcript. |
| Playback and output | [Clock](../apps/client/src/clock.ts) drives preview. [Playback](../apps/client/src/playback.ts) computes editor duration. [Render plan](../packages/timeline-core/src/renderPlan.ts) chooses exported layers and duration. | Intentional differences. The editor includes trailing captions. Video duration includes them only with burn-in. Preserve these rules during consolidation. |
| Feedback and background work | [Error catalog](../packages/schema/src/errorCatalog.ts) maps edit context to recovery. [Exporter](../apps/engine/src/exporter.ts) owns output work. | Reuse current definitions and lifecycle rules. No evidence here justifies a global notification or job manager. |

### Preview preparation and player lifetime

December 26 audit for [M3 playback](24-product-polish.md#preparation-and-replay-plan).
Scope is one open editor session. The proposed managers describe ownership
boundaries. They need no background service or application-wide collector.

| Responsibility | Current implementation | Planned owner |
| --- | --- | --- |
| Time and transport | [PlayheadClock](../apps/client/src/clock.ts) owns position, holds and pending starts. [Timeline](../apps/client/src/components/Timeline.tsx) seeks directly on scrub down and move. | Keep one clock. Editor transport owns user intent. A prepared player cannot independently resume the timeline. |
| Selection | [Preview preparation](../apps/client/src/previewPreparation.ts) groups source-contiguous clips and selects upcoming and final frames. [Playback](../apps/client/src/playback.ts) supplies active layers and silent cut rules. | Keep selection independent of React, player lifecycle and transport commands. |
| Player lifetime | [Preview players](../apps/client/src/previewPlayers.ts) assigns visual slots, checks retention eligibility and provides shared element teardown. [Preview](../apps/client/src/components/Preview.tsx) commits assignments per instance. Its layers own elements, events, start cancellation and segment handles. | Keep resource decisions local to a session. Only the owning layer retires a player. A retained player keeps its source. |
| Readiness | Preview boundary guards and media listeners coordinate with the shared clock. [Preview startup](../apps/client/src/previewStartup.ts) owns the standalone conservative experiment's bounded Play hold. | Required media may hold playback. Optional preparation may wait only at Play within the trial budget. Each owner releases only its own hold. |

**Existing behavior to preserve during extraction**

- At normal speed the default looks ahead five seconds while playing
  and selects at most one upcoming candidate. Conservative mode also
  prepares while paused and can prepare two active groups tied for the
  earliest ending when segments are off.
- Expanded preparation can select two upcoming candidates and retain
  one eligible recent group within five timeline seconds. Its experimental
  budget check does not define a global decoder cap. Retention is separate
  from the standalone conservative option. Reuse the existing tests in
  [preview.test.tsx](../apps/client/src/components/preview.test.tsx).
- Preview pauses and detaches video sources in cleanup paths, resets
  readiness and releases segment references. Dedicated audio cleanup
  captures the mounted player so it can pause, detach and reload it after
  React clears the ref. [Idle memory recovery](24-product-polish.md#phase-5-renderer-memory)
  gives no evidence of unbounded growth in those runs.

**Proposed resource contract**

1. Track each assignment by session, media identity, timeline mapping
   and request generation. Reuse valid ready work. Invalidate changed
   mappings, source/proxy changes, offline media and removed clips.
   An old completion must never replace a newer frame or resume playback.
2. Protect active and required players. Retained players stay hidden,
   paused and muted. Evict obsolete speculative work and low-priority
   retained resources before requesting more capacity. Fall back to
   normal readiness when preparation misses a deadline.
3. On cancellation, failure, eviction or project close, release only the
   retiring assignment's holds, pending starts, listeners, timers and
   segment handles. Detach unused sources safely. Repeated cleanup must
   be harmless. A reused player must survive a late callback from its
   old assignment. No project asset deletion or forced garbage collection.
4. Verify bounded reuse through repeated nearby review, far jumps,
   edits and project switches. Check player counts and pending work
   alongside memory recovery. Include a failed load and a delayed play
   promise. Keep disk caches, export jobs and logs with their own owners.

### Text integration, 2026-12-22

- TextProperties owns rich text in Properties. CaptionWorkspace owns cue
  drafts in that same pane and renders saved cues in the timeline. Neither keeps a
  second editable copy. The reducer validates row edits and preserves
  original IDs, speakers, style and unchanged offsets in inverses.
- DialogueImports owns reviewed additions and reversible track changes.
  ProjectSession saves before adopting either direction. CommandHistory
  releases abandoned redo handles on confirmation. A stale review cannot save.
- DeliveryReview binds output choices to one snapshot. Exporter owns staging,
  the single-job reservation and cleanup. DialogueStream owns composition
  and the desktop owns the hidden worker. A lost worker fails this attempt
  and releases its window. A subsequent export can create a fresh one.

## Evidence from three workflows

**Split.** The S shortcut and toolbar reach the same Editor callback. It
chooses `planSplitText` or `planSplit`, then calls `run`. The toolbar checks
duration and mutation state. The media planner selects a clip and checks the
playhead against its interior. A visible button can therefore lead to useful
guidance at a clip edge. Preserve the shared execution path. Decide whether
to show the reason earlier only if this causes actual confusion.

**Paste.** Ctrl+V and the timeline reach `pasteClip`. Both planners check
project, rate, source, destination, lock, range and collision. With no selected
track they use the source. An explicit incompatible selection must not silently
fall back. A collision stores the frame and target for the new-row option.
Accepting reruns the appropriate planner against current state. Media also
checks asset availability and audio compatibility. Text inherits the target's
visibility when making a row. These differences should survive extraction.

**Edit then switch selection.** Pointer capture may prevent blur. Editor
explicitly finishes a dirty caption or property draft before changing clips.
Failure blocks navigation. Both CaptionWorkspace and TextTimelineRows
explicitly handle lost pointer capture. The earlier audit missed the Text
handler. The media edge trim follows a separate path tested in step 3.

## Roadmap and acceptance

Priorities are estimates from how often an action occurs in a typical edit
and the consequences of a mistake. Each step is independently reviewable.

| Order | Work and reason | Impact / frequency | Effort / regression risk | Observable exit check |
| --- | --- | --- | --- | --- |
| 1 | Characterize paste behavior before adding another caller. Extend existing [media](../apps/client/src/timeline.test.ts) and [Text](../apps/client/src/textOps.test.ts) cases only where gaps remain. | High / repeated | Small / low | Both preserve selected versus fallback target, locked source versus locked destination, adjacency, conflict cancellation and stale target rejection. New row plus paste undoes together. |
| 2 | If checks confirm common behavior, share a pure destination decision in the client. Retain planner entry points. | Medium / repeated | Small to medium / medium | Identical inputs produce the same allowed, conflict or blocked decision across callers. Preserve distinct messages, media constraints, visibility and engine rejection. |
| 3 | Characterize selection and draft completion before adding a Transcript caller. | High / frequent | Medium / high | Valid edit then navigation commits once. Invalid or failed edit stays selected. Escape or interrupted drag leaves no draft, save or history entry. Test pointer and keyboard paths. |
| 4 | Resume Dialogue as the first integration case. Carry row IDs and complete data through API, reducer and history before enabling controls. | High / every dialogue edit | Large / high | A disposable multi-row project survives edit, Undo, Redo and reopen with speaker IDs, locks, styling and timing intact. Unsupported data still fails safely. Verify legacy output before changing export. |

### Step 1 results

Completed on `test/clipboard-contract` from `0fd0bbf`. Four new tests and
one extended lock check. The focused clipboard filter passed 19 tests in
four files. Client type checking, changed-file lint and diff checks passed.

| Decision | Verified behavior | Proposed owner |
| --- | --- | --- |
| Use a clipboard snapshot | Reject a different project, changed FPS, invalid frame range or missing source. | Shared client checks with duration supplied by the planner. |
| Resolve destination | Use selection when supplied. Fall back only when selection is absent. A locked source may be copied to an unlocked target. Reject a locked or removed target even on new-row confirmation. | Shared destination choice and lock check. Planners retain track compatibility and media asset checks. |
| Resolve collision | Touching boundaries are valid. An occupied target offers a new row. Media inherits mute and Text inherits visibility. | Shared half-open interval comparison for these two planners only. Keep row creation and messages local. Dialogue permits concurrency by design. |
| Cancel, confirm and reverse | Cancel sends no commands. Confirm sends one batch. Undo removes the row and copy. Redo restores them. | Editor owns the dialog and confirmed history. The reducer remains authoritative for mutations. |

[Editor tests](../apps/client/src/components/modal.test.tsx) use a mocked
transport with the real reducer. They cover keyboard, toolbar and conflict
actions. Removed destinations were simulated directly in the planners.
No desktop, live engine, full suite or runtime code changes in this pass.

### Step 2 results

On `refactor/paste-destination`, both planners and the conflict dialog use
the same selection fallback. Confirmation resolves the captured ID again
against current tracks. Missing or incompatible destinations fail before the
lock check. This avoids suggesting that unlocking audio would allow video.
The selected destination's lock applies even when creating a new row.
Engine validation, planner signatures and history behavior are unchanged.
Collision policy remains local because Dialogue permits overlapping entries.

All 19 focused clipboard tests passed, including the added compatibility
precedence assertion. Client type checking, targeted lint and diff checks
passed. No live desktop or engine run.

### Step 3 results

Source baseline `00f558d`. Component tests use synthetic events in jsdom.
The [Editor tests](../apps/client/src/components/modal.test.tsx) exercise
selection through keyboard input and a mocked command transport. A valid
Text edit waits for confirmation before switching clips. A rejected blur
followed by another selection keeps the old target and draft, sends one
request, and leaves Undo unavailable. Explicit discard restores navigation.
[Caption tests](../apps/client/src/components/CaptionWorkspace.test.tsx)
exercise rejection, explicit retry and navigation. [Media Properties](../apps/client/src/components/clipProperties.test.tsx)
discards an unreleased slider preview on selection change. Preserve that
distinction from a deliberate text submission.

The [timeline cases](../apps/client/src/components/Timeline.test.tsx) start
an edge trim, verify a changed width, interrupt it and send a late pointer
release. Text trims and caption moves restored their original positions on
Escape, pointer cancellation and lost capture. Media trims passed pointer
cancellation. Escape and lost capture left a 160 px draft instead of 180 px
and a subsequent pointer release called the trim handler once. This verifies
the component callback only. Disk writes and native capture ordering were
not tested.

**Approved correction on `test/edit-lifecycle`.** Timeline now clears the
active trim, draft, snap guide and edge scrolling on Escape or capture loss
for the active pointer. Escape consumes the key before normal deselection
and releases capture when held. Capture loss on another pointer leaves the
trim active. No new global gesture manager. Both earlier failures passed
in a 37-test focused run, with client type checking and targeted lint.
[Desktop verification](13-run-and-manual-testing.md#cancel-a-media-trim)
remains pending.

### Step 4 Dialogue integration

First slice on `feat/dialogue-integration` from `39600ff`. The following
boundaries keep a single owner for each part of a dialogue edit.

| Responsibility | Live behavior and next integration boundary |
| --- | --- |
| Identity | [dialogueRows](../packages/schema/src/dialogueStorage.ts) maps the v8 lane to the same stable ID used on disk. The transcript reads v8 or v9 and carries kind, track ID, entry ID and lock. Never route by name, array position or timestamp. |
| Selection and Properties | CaptionWorkspace owns cue selection and fields. Editor coordinates the pending draft with clip selection. A future Transcript or Properties control must request the same selection and finish operation. Keep an invalid or failed draft attached to its cue. Preserve the independent media selection. |
| Validation and mutation | The [strict command](../packages/schema/src/commands.ts) accepts only the target IDs and wording. The [row reducer](../packages/timeline-core/src/dialogue.ts) checks membership, locking and text. Combined timing edits keep the existing caption path. |
| History and save | Existing command batches, ProjectSession, confirmed inverses and CommandHistory handle wording edits. A stale row rejects the batch. Do not create a transcript history stack. |

**Session integration** on `feat/dialogue-session` from `374284c`. The
[multi-row test](../apps/engine/src/dialogueStorage.test.ts) exercises live open,
command receipts, failed batches, confirmed inverse and redo, reopen and backup
recovery. A v8 write cannot replace an advanced main file. Legacy cue commands
and removal of title rows with extended metadata are blocked for v9 snapshots.
The timeline explains the preview and export limits. 73 focused tests passed,
along with all four affected type checks, targeted lint and the client build
(bundle size warning).

**Desktop verification at `6c612cc`.** A fresh Electron profile opened two
overlapping rows with a speaker, styling, offsets and differing locks and burn
settings. The warning appeared, single-lane controls were absent and Export
was disabled. Media track rename, Undo, Redo and reopen passed. The main file
matched the fixture except for the rename and update time. The rolling backup
matched the original except for update time. Switching to a simple project
cleared the warning and restored the expandable caption lane. The harness
supplied folder choices. Native picker and visual layout remain unverified.
### Subtitle delivery

[planSubtitleOutput](../packages/timeline-core/src/subtitleOutput.ts) resolves
per-delivery choices, video cue eligibility, subtitle file membership and
output-specific issues. It uses the transcript's chronological order,
[shared video duration and content checks](../packages/timeline-core/src/renderPlan.ts)
and [SRT timing and text rules](../packages/timeline-core/src/srt.ts).
The planner owns grouped frame-rate loss warnings using the resolved
export rate and shared frame conversion helpers. Keep its predictions
aligned with the engine's final fps and trim filters through render tests.
The planned SRT writer consumes those exact entries after issue review.
Both export paths share block formatting and blank-line validation. Only
the legacy lane rejects overlapping cues as a format constraint.
The editor owns temporary MP4 settings. Keep project defaults unchanged.
The engine [DeliveryReview](../apps/engine/src/deliveryReview.ts)
owns the latest review token, snapshot and single-use decision. Reuse
the planner's warning and error checks. The exporter retains job ownership.
[DeliveryReviewRequests](../apps/client/src/deliveryReviewRequests.ts)
assigns revisions and filters replies for one dialog. The engine rejects
older requests before they can replace a pending review. It issues a new
dialog ID on reopen and ignores closes for a previous ID.
[The stack module](../packages/timeline-core/src/subtitleStack.ts) owns
default geometry, stable placement, overflow and frame transitions.
[PreviewCaptions](../apps/client/src/components/PreviewCaptions.tsx) measures
native rows and indexes frame boundaries for seeking.
[prepareDialogueDelivery](../packages/timeline-core/src/subtitleOutput.ts)
preflights selected burn cues and active pixel costs without a clock.
[measureDialogueDelivery](../apps/engine/src/dialogueMeasurement.ts) owns
batch identity, response validation and interruption of pending measurement.
[The isolated browser adapter](../apps/client/src/dialogueMeasurement.ts)
measures default-style wrapping using [Preview DOM helpers](../apps/client/src/dialogueLayout.ts).
[The isolated desktop host](../apps/desktop/src/dialogueWorker.ts) owns
the hidden window and sender checks. [The engine channel](../apps/engine/src/dialogueChannel.ts)
owns a single pending request on a dedicated process connection. The
[shared message schemas](../packages/schema/src/dialogueMeasurement.ts)
are separate from project storage. The stack module also owns default
shadow offsets and padded allocation sizes. [The isolated renderer](../apps/client/src/dialogueRaster.ts)
owns local drawing instructions and the temporary canvas lifetime. Only the
disposable smoke preload exercises it. [The engine image transfer](../apps/engine/src/dialogueImages.ts)
checks image sizes, verifies each reply and applies the composition offset.
The [two-cue fixture](../apps/desktop/scripts/dialogue/composition.mjs)
owns the reference graph and decoded frame checks. The optional
[strip experiment](../apps/desktop/scripts/dialogue/stream.mjs) owns its
temporary pipe and process cleanup. The [engine composition selector](../apps/engine/src/dialogueComposition.ts)
owns timing expression generation, limits and the pre-job choice.
Both are separate from the live exporter.
The engine owns delivery cancellation, resource limits,
final validation and file publication. See the [delivery contract](15-captions-concept.md#delivery-choices-and-output-review).
The [static rendering experiment](15-captions-concept.md#c45-static-dialogue-feasibility-2026-12-18)
remains isolated. Any future image cache is disposable and
must never be authoritative for project data or required for recovery.

### SRT impact review

The [parser](../packages/timeline-core/src/srt.ts) owns source times and
frame projection. The [preview](../packages/timeline-core/src/srtPreview.ts)
owns proposed grouping, occupancy checks and impact reporting. It reuses
the speaker analyzer and the transcript interval sweep. Review state is
disposable. [DialogueImports](../apps/engine/src/dialogueImport.ts) owns the
pending review and reversible Dialogue changes. ProjectSession serializes
review, application and saves. The ordinary command route records receipts
and the stateless reducer rejects session handles. Never infer approval from
successful analysis or a clear destination. See the
[transaction checks](../apps/engine/src/dialogueImport.test.ts).

### Dialogue overlap analysis

[Transcript](../packages/timeline-core/src/transcript.ts) orders same-frame
starts by signed offset before row order. Its interval analysis compares
exact endpoints, marks qualifying cues in a sorted pass and computes pair
details only for the selected cue. CaptionWorkspace owns the 100 ms display
threshold and reuses the analysis outside playback. No saved flags, lock
commands or rendering changes. Overlap and speaker uncertainty never set locks.

71 focused checks passed with client and timeline-core type checks, targeted
lint and a production build (bundle size warning). Electron showed three
marked cues and one with only a 1 ms overlap visible on selection. Only the
prelocked row was read only. The disposable project hash stayed unchanged.

### Dialogue labels

On `feat/dialogue-labels`, buildTranscript resolves assigned names from the
project and carries signed timing offsets. CaptionWorkspace displays the same
label in the list and editor. The SRT timestamp formatter supplies millisecond
precision for display. The marker stays outside the cue text and commands.
The desktop fixture at 1424 × 835 retained 46 px rows without horizontal
overflow for the short example names. Longer names and visual acceptance
remain open.

### Dialogue wording controls

On `feat/dialogue-wording` from `f87474b`, CaptionWorkspace uses the Dialogue
entries from buildTranscript, keyed by row and cue ID. The same direct-edit
flow owns selection, draft validation, retry and history for both formats.
Native rows validate text alone so overlapping or same-frame intervals survive.
Locked rows allow seeking and reading. Timing and output stay gated.

34 focused tests, client typecheck, targeted lint and build passed (bundle
size warning). Isolated Electron verified switching to a locked row saves
the edit, Undo/Redo, reopening and returning to ordinary captions. The saved
file differed only in wording and update time. The backup matched the initial
fixture apart from update time. Visual acceptance remains open.

Keep any later extraction separate from behavior changes so it can be reverted
while retaining the tests. Leave the confirmed command path, playback clock
and storage guards in place. Defer a universal Properties framework, gesture
manager and plugin system until a concrete second use warrants their cost.

## Keeping this useful

For a change crossing features, trace two callers and one failure to the
authoritative decision. Record intentional variation, check the result at
the consumer and change only affected rows above. Keep the active action in
[Milestones](09-milestones.md), runtime invariants in [Architecture](ARCHITECTURE.md)
and feature requirements in their own reference. Recheck source when these
paths change. No recurring full audit is required.
