# 25. Architecture, systems and maintainability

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

## Ownership map

| Responsibility | Current owner and consumers | Assessment and boundary |
| --- | --- | --- |
| Confirmed project | [ProjectSession](../apps/engine/src/session.ts) queues mutations and saves before adopting the result. [ProjectStore](../apps/engine/src/projectStore.ts) handles files and backup recovery. | Established. Keep persistence out of UI controls and pure reducers. |
| Commands and history | [Reducer](../packages/timeline-core/src/reducer.ts) validates and produces inverses. [Editor](../apps/client/src/components/Editor.tsx) coordinates responses. [CommandHistory](../apps/client/src/commandHistory.ts) owns session stacks. | Established. One confirmed batch advances history once. Preserve reconciliation of unknown outcomes. |
| Input and action routing | [Shortcuts](../apps/client/src/shortcuts.ts) resolves keys. Editor routes actions. [Timeline](../apps/client/src/components/Timeline.tsx) exposes buttons and menu actions. | Shared execution exists. Check availability separately. Defer a command registry until key mapping needs it. |
| Selection and draft handoff | Editor holds clip, track and zoom selection. [CaptionWorkspace](../apps/client/src/components/CaptionWorkspace.tsx) owns local cue selection. Editor's `afterDirectEdit` waits for a dirty editor to finish. | Coordination spans several owners. Identify the active target before adding Transcript selection. Keep invalid drafts attached to their original target. |
| Paste | Editor holds clipboard and conflict state. [Destination policy](../apps/client/src/pasteDestination.ts) resolves selection and locks for [media](../apps/client/src/timelineOps.ts) and [Text](../apps/client/src/textOps.ts). | Planners own compatibility, messages, asset lookup, duration, collision checks and row creation. |
| Gesture lifecycle | Timeline, [TextTimelineRows](../apps/client/src/components/TextTimelineRows.tsx) and CaptionWorkspace own different gestures. [Timeline math](../apps/client/src/timelineMath.ts) provides conversion and snapping. | Compare cancellation and commit paths. Media snapping and neighbor-constrained caption timing have different semantics. |
| Properties | [ClipProperties](../apps/client/src/components/ClipProperties.tsx) settles grouped inputs. [TextProperties](../apps/client/src/components/TextProperties.tsx) holds formatting drafts. CaptionWorkspace distinguishes new and existing cues. | Share a finish/cancel contract where useful. Keep control-specific validation, explicit Add and grouped Undo. |
| Dialogue data | [Storage schema](../packages/schema/src/dialogueStorage.ts) validates v9. Live snapshots use v8 for lossless single-lane data and v9 otherwise. [Transcript](../packages/timeline-core/src/transcript.ts) derives ordered entries. | Block legacy replacements of advanced rows. Never persist a second transcript. |
| Playback and output | [Clock](../apps/client/src/clock.ts) drives preview. [Playback](../apps/client/src/playback.ts) computes editor duration. [Render plan](../packages/timeline-core/src/renderPlan.ts) chooses exported layers and duration. | Intentional differences. The editor includes trailing captions. Video duration includes them only with burn-in. Preserve these rules during consolidation. |
| Feedback and background work | [Error catalog](../packages/schema/src/errorCatalog.ts) maps edit context to recovery. [Exporter](../apps/engine/src/exporter.ts) owns output work. | Reuse current definitions and lifecycle rules. No evidence here justifies a global notification or job manager. |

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
