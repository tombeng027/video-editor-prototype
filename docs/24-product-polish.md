# 24. M3 product polish

[Milestones](09-milestones.md) · [Session checklist](20-development-session-checklist.md) · [Architecture](ARCHITECTURE.md)

## Editor priorities

Use [the M3 handoff](09-milestones.md#current-handoff)
for current scope. These are queued reports, not authorizations to change
playback, clip movement or layout. Playback is the active engineering priority.

1. **Transition audio.** See the [playback assessment](#playback-coordination-assessment).
   Paired preparation remains opt-in. Sustained
   clock drift, renderer memory growth and three-way waits remain open.
2. **CROP-02.** Fixed locally. Owner acceptance pending. See the December 19 report below.
3. **Small windows.** Verify compact controls and Preview space before
   revisiting default sizes or constraints. See deferred resolution review.
4. **MOVE-01.** Compare crossing a clip with landing on it. Decide collision
   semantics before changing existing edits or ripple behavior.
5. **Populated media deletion.** Resolve cross-track clip links before
   extending confirmed deletion beyond Text and Subtitle tracks.

Keep the dated assessments below as evidence. The main remaining Text
limitation is visual consistency. Adding SRT options does not resolve it.

## SRT files in Assets

Implemented 2026-12-23. Assets → Add SRT stores a reusable project copy.
Properties → Import SRT remains a one-time import. Both use the same
review and approval flow. Identical content is rejected within a project.
Move the subtitles directory with the project. Older builds cannot open
projects containing managed SRT assets.

- Click the card, choose Add to timeline from its menu or drop on the
  ruler to propose fresh rows. Source timestamps govern placement.
- Drop on an unlocked Text row to keep all entries on that track. Concurrent
  clips occupy separate display lanes. Locked and media rows reject drops.
- Cancel leaves the timeline untouched. Undo placement independently of
  adding the source. Removal keeps existing edits and files for recovery.
- Missing or changed copies block new placement. Restore the original copy
  to reuse the asset. Existing text remains editable.

See [manual checks](13-run-and-manual-testing.md#reusable-srt-assets)
and [storage rules](03-data-model.md).

## Transition audio

Owner report, 2026-12-23. Audio sounds slower and then faster near clip
transitions over one continuous audio clip. Preview interruptions reproduced.

**Independent audio reproduction, 2026-12-23.** In isolated Electron at
30 fps and 1×, play a two-minute 48 kHz WAV under silent video clips each
starting at source frame zero. Base cuts at frames 30, 45 and 105, ending
at 255. Overlay ranges [15,60), [75,105), [135,150), [180,225).
Count audio element events in the first 8.1 seconds before manual pause.

- Audio alone had zero pauses or seeks. Base only had eight pause events
  and no seeks. Overlapping runs had 15 and 14 pause events respectively.
- Both overlapping runs sought backward near frame 106 after the simultaneous
  cut and overlay end. Media time went from 3806 to 3555 ms and 3799 to
  3540 ms. Rate stayed 1×. These traces measure player state, not speaker
  output. This configuration was tested in Preview only.
- Preview.tsx holds the shared clock at boundaries. AudioPreviewLayer pauses
  during buffering and playback.ts corrects drift above 250 ms during play.
  Trace hold ownership and readiness at frame 105 before changing coordination.
  Target uninterrupted audio at ready visual cuts without losing sync, final
  frames, genuine buffering, intentional pause or seek. Approval required.

Isolated Electron, 2026-12-23, one pass per case. At 30 fps and 1×, use
four seconds of linked video with a 440 Hz tone pulsing every 250 ms.
Compare uncut against a split at frame 60, then repeat the split using a
second asset remuxed from the same streams for frames 60–119. Test both
splits plain and with 25% exit and entrance fades.

- All five engine exports decoded to identical four-second mono PCM at
  48 kHz. Pulse spacing held across the cut.
- Preview media rates stayed at 1×. Neither contiguous same-asset split
  paused near the cut. Across assets, the outgoing player paused at
  source time 1.967 s. The next player unmuted 76 ms later for the plain
  cut and 75 ms later with fades. These are DOM event intervals. Actual
  audio output, pitch and perceived sync were not measured in Preview.

### Playback coordination assessment

M3 priority. Keep PlayheadClock as the single timeline
position for the playhead, layers, animations and Text. Export builds a
separate render plan. No project format or export changes proposed.

Preview.tsx guards discontinuous media starts and holds again on entry
to new media groups. The boundary guard can request a hold even when
the incoming picture is ready. Decoder waits also hold the clock.
AudioPreviewLayer pauses on shared buffering and mutes during shared
starts. Both holds and pending starts suspend clock advancement in
clock.ts. Letting audio run against a suspended timeline can itself cause
a corrective seek. Trace which owners participate before attributing
the observed jump to any one path.

| Approach | Benefit | Main cost or failure mode |
| --- | --- | --- |
| B. Separate visual and audio waits | Smallest experiment for prepared silent cuts | Local exceptions can miss pending starts or allow drift during genuine stalls |
| C. Use audio as the master | Continuous audio can anchor playback under visual load | Needs reference selection, handoff and fallback for mixes, gaps, loops, speed changes and silent projects |
| D. Centralize playback decisions | One policy can distinguish prepared visual handoffs from transport-wide waits | Larger change if it replaces scheduling, readiness and cancellation at once |

**Prepared visual handoff, phase 1.** The guard still lands on the boundary.
When the same dedicated audio clips span it and neither side carries
audible linked video, Preview lets the picture start locally. Decoder
waits still hold playback. Linked sound and new audio retain coordinated
starts. Frame 105 now passes with no expected failures. Client typecheck
and 168 timeline and Preview tests passed.

Two isolated Electron repeats over 8.1 seconds recorded 6 and 7 audio
pauses (previously 15 and 14). One repeat still sought backward near
7.6 seconds. A separate trace showed both outgoing videos seeking at
frame 104, with audio paused for about 66 ms until they were ready.
Frame 105 then started the incoming picture without pausing audio.
Overall continuity remains open.
Long-run sync, perceived sound and export parity remain unverified here.

**Phase 2 investigation, 2026-12-23.** Isolated Electron, two runs per
condition using the independent audio fixture above. Count audio pause
events over 8.1 seconds. Frame 104 intervals run from pause to playing.
Other experiments stayed off. No audio seeks occurred in these eight
runs. The earlier intermittent drift remains open.

| Final-frame preparation | Pauses per run | Frame 104 interval |
| --- | --- | --- |
| Off (default) | 6, 6 | 63, 82 ms |
| Conservative | 1, 1 | 12, 15 ms |
| Expanded | 1, 1 | 15, 17 ms |
| Conservative, overlay ends at 90 instead of 105 | 0, 0 | No pause |

Preview.tsx selects one active endCandidate, breaking ties by track order.
Expanded preparation adds upcoming targets but still selects one active
target. At frame 104 both modes prepared the base while the overlay
sought to 967 ms. Moving only the overlay end in a disposable copy
eliminated the simultaneous deadline. These are player events, not
measurements of audible silence or visual fidelity.

**Phase 2 paired endings experiment.** The standalone conservative option
now prepares at most two active groups sharing the earliest end, in the
existing track order. Defaults, combined short-segment mode, expanded
preparation and fallback seeks are unchanged. See [manual checks](13-run-and-manual-testing.md).

Same fixture, first 8.1 seconds, two fresh Electron runs per case. The
single-slot baseline paused 17 and 16 ms. Both paired runs recorded zero
audio pauses or seeks. At frame 104 the visible prepared elements reported
1967 and 967 ms, matching source frames 59 and 29. Adding a third layer
[60,105) kept two prepared endings. The third sought to 1467 ms and audio
paused 24 ms in one run. These are DOM observations, not a listening test
or verification of displayed pixels.

Peak video element count rose from five to six on the original fixture.
Renderer working set sampled every 100 ms peaked at 228/248 MiB before
and 235/231 MiB after. These short runs cannot establish decoder, GPU or
long-run memory cost. Timeline and Preview passed 169 tests including
pair teardown and third-player fallback. Client typecheck and affected
file lint passed. Check sustained sync and resources before any default change.

**Phase 3 sustained check, 2026-12-24.** One isolated Electron run at
30 fps and 1× with the standalone conservative experiment. Repeat the
two-row fixture every 255 frames 21 times (168 visual clips, 178.5 s)
over one 200 s WAV. Observe 180 seconds from Play. No unsolicited audio
pause, wait or seek events. The audio position still moved ahead of the
displayed playhead. Pause held, a ruler seek landed at 3.000 s while
paused, and playback resumed through the next tied ending to 7.204 s.

| Elapsed minute | Median audio lead | 95th percentile lead | Median renderer working set |
| --- | ---: | ---: | ---: |
| 1 | 37 ms | 79 ms | 306 MiB |
| 2 | 122 ms | 160 ms | 322 MiB |
| 3 | 208 ms | 240 ms | 387 MiB |

Sampled media currentTime against displayed whole-frame time every 50 ms.
Frame rounding and UI updates affect these values. No acoustic or pixel
sync measurement. At most six video elements. Renderer working set peaked
at 398 MiB sampled about once per second. The harness retained sample
arrays. Growth warrants a control run without retained telemetry before
attributing it to playback or diagnosing a leak.

Separate synthetic clock check using PlayheadClock and the same 167 clip
start boundaries, no decoder holds. For 180 s of exact scheduler ticks
at 60/120/144 Hz the unguarded clock tracked elapsed time. Clamping each
crossing to the boundary lost 1417/683/965 ms respectively, matching the
sum of discarded fractional advances. These are simulation results only.
The mechanism can accumulate drift. Its exact contribution in Electron
is unmeasured. Next test preserving fractional time across ready cuts
while landing on each boundary and clearing residual time on genuine
waits, pauses and seeks. Timing changes require approval.

**Frame 105 baseline before phase 1.** In components/preview.test.tsx, the "continuous
audio across frame 105" fixture advances from frame 104 over the silent
cut and overlay end with an aligned audio player. The ready case requests
a preview boundary hold, pauses audio, requests the boundary again, then
registers two pending starts. Video and audio restart. The audio player
also receives a mute request. No decoder readiness hold or audio seek was
needed. This isolates an interruption before any accumulated drift.
The simulated single cut does not reproduce the longer Electron drift.

Timeline and Preview tests yielded 165 passes and one expected failure.
The expected failure marker was removed in phase 1. Separate
checks cover ready completion, recovery from an actual wait and respecting
user pause during that wait. Client typecheck passed.

Recommend a narrow D policy tested on B's smallest case. Keep existing
players, preparation and clock. Layers report readiness and audible
dependencies. One decision governs whether a visual handoff may suspend
time, pause or mute other players. Preserve coordinated waits for real
stalls initially. Revisit C if measured drift persists during uninterrupted
play. No automatic frame dropping or relaxed seek tolerance proposed.

1. Add a regression case for frame 105 above with prepared silent video
   and ongoing audio. Trace guard, entry, readiness and pending start
   owners alongside audio pause, mute, seek and time. Include an unready
   variant and pause during the wait. Baseline before changes was 162
   passing tests across timeline.test.ts and components/preview.test.tsx.
2. For prepared cuts require continuous time, no audio pause, mute or
   corrective seek and correct outgoing and incoming frames. Check the
   independent audio remains aligned to the playhead using timed pulses
   across the cut and over two minutes. Compare against audio alone.
3. Preserve user pause, seek, linked sound, multiple audio tracks, mute,
   rate changes, gaps, failed preparation and timeout recovery. Compare
   the overlapping fixture with exported audio before claiming parity.
   Obtain approval before playback implementation.

## Deferred audio organization

Consider drag-and-drop grouping when revisiting track management. Audio row
order should affect workspace organization only. Preserve mix, timing, locks,
Undo and saved projects. Evaluate separately from visual compositing and
title stacking. Current audio menus only offer removal of empty unlocked rows.

## Deferred resolution review

Finish compact timeline controls first. Then compare available desktop window
space at 1280 × 720, 1366 × 768, 1536 × 864 (including 1080p at 125% scaling)
and 1920 × 1080, plus a large or ultrawide display. Check portrait and
landscape projects separately from the size of the editor window. Prioritize
a usable Preview, one-column Assets, usable Properties and two to four visible
tracks with scrolling for the rest. Record actual panel sizes before changing
defaults. The Preview toolbar had 123 px of horizontal overflow at 960 × 560
and 108 px at 960 × 620 with Text expanded. Check control reachability there.
Decide separately whether mobile means portrait video output or
a touch editor on a phone. Neither requires changing existing project files
during this review.

## Dialogue integration

See [Milestones](09-milestones.md) for active work and the [ownership
roadmap](25-system-ownership.md#step-4-dialogue-integration) for integration evidence.

**2026-12-17 · Unified Text and captions.** The owner reported CAP-02 working
at e69caad and prioritized easier organization of manual and imported text.
Use the [workflow, feasibility evidence and delivery order](15-captions-concept.md#delivery-order-and-acceptance)
for the next development slices. Internal speaker analysis and disposable
mapping previews passed 24 focused tests, type checking and targeted lint.
The [desktop comparison](15-captions-concept.md#desktop-and-storage-comparison-at-987e93b)
informs the [unified Text architecture](15-captions-concept.md#unified-text-architecture).
The internal schema 8 transcript on `feat/text-transcript` passed 31 focused
tests across transcript, Text, SRT, mapping and speaker analysis, plus type
checking and targeted lint. Migration reporting and SRT timing checks on
`fix/subtitle-timing-checks` passed 33 focused tests, both package typechecks
and targeted lint. The [timing experiment](15-captions-concept.md#disposable-timing-experiment)
on `test/srt-timing-exceptions` passed 26 focused SRT tests, core type checking
and targeted lint. The [edit policy](15-captions-concept.md#timing-edits-and-history)
on `test/subtitle-edit-policy` passed 30 focused tests, core type checking
and targeted lint. [Schema 9 storage](15-captions-concept.md#schema-9-storage)
on `feat/dialogue-storage` passed 128 focused tests, schema, engine and
client type checks and targeted lint. Desktop acceptance pending. Wording edits
now carry row and cue IDs through the API. Advanced snapshots preserve v9 rows
with wording edits enabled and timing and export gated. Existing Import rejects overlapping cues
and still requires confirmation
to replace existing captions. Animation replacement remains a separate assessment.

CAP-02 implemented on feat/direct-caption-edits based on 4919112.

Existing cues preview valid wording and timing. Tab between fields and use
Enter for line breaks. Switching, collapsing or leaving Captions saves one
Undo step. Reselecting the current cue seeks to its saved start. Cancel draft
does not save. Invalid or unconfirmed edits retain selection and input.
Projects and both export paths wait for confirmation. New captions still
require Add caption. No changes to timing math, drag, split, merge, delete,
project format or import confirmation.

47 focused tests passed, including temporary invalid ranges, switching,
simulated failure/retry, duplicate clicks, history, preview and Help.
Client typecheck and changed-file lint passed. Isolated Electron verified
Cancel, single-click switching, Undo/Redo and export while editing. SRT
contained the revised text and 0.200–0.800 s and 1.000–2.000 s intervals.
On a black 640×360 video at 30 fps, burned text appeared only on frames
6–23 and 30–59. The second cue reflected a further edit to a single letter.
Video export requires a timeline clip. No real disk failure was induced.

**CROP-01 implemented on feat/direct-crop-properties based on 4f12631.**
Owner accepted the basic workflow at 1c8e635.

Numeric Crop now previews from a stable baseline per field. Enter or leaving
the group saves one command. Escape cancels. Selection and Export wait for
confirmation. No change to crop math, saved formats or canvas gestures.
In isolated Electron, a single click on the next clip saved 10% left and
15% top together, selected the second clip and left it uncropped. Undo, Redo
and Reset passed. With 640×360 white video in a 360×640 project, typing 4
then 0 and inserting 40 at once both produced left 0.541796875 and right
0.141796875 under aspect lock. Export from the active field saved before
opening the dialog. The normalized preview and first MP4 frame differed by
at most 2 project pixels on the sampled edges. All 30 frames per clip had
consistent bounds. Simulated failure and retry covered numeric edits.

TEXT-01 implemented on feat/direct-text-properties based on 311f3d5.
Owner feedback on the basic Text Properties workflow at 6162a73 was positive.
Individual Undo and edge-case checks remain open for owner review.
Preserve explicit creation and destructive confirmations.

UI-02 implemented on fix/text-properties-focus based on c3d1fb7.
Desktop checks passed. Owner acceptance pending. Draft review at eb69d1e
found two separate risks. CAP-01 implemented on fix/caption-draft-safety
based on 8dbc71f. Owner acceptance pending.

### Draft safety in Text and captions

Isolated Electron with disposable projects, 2026-12-17. Both findings concern
unapplied edits. No loss of previously saved content was observed.

- **CAP-01 — caption draft replacement. High impact, small scope.** Change a
  saved caption from "Saved" to "Edited" and its end from 60 to 44. Clicking
  its list entry reset both fields to Saved/60 and disabled Apply. Clicking
  the timeline block also discarded edited wording. Pressing New caption at
  playhead twice with text entered between presses cleared the new text.
  Historical CAP-01 behavior before CAP-02: reselecting the same cue preserves fields and still seeks.
  Switching cues or starting another draft while dirty keeps the draft and
  explains how to apply or cancel. Both regression tests failed before the
  fix. All 24 caption workspace tests passed afterwards, including invalid
  timing, cancellation and navigation after Add. Isolated Electron preserved
  the new draft and retained edited wording and end frame 44 through list
  and timeline clicks and Enter on the list. Apply restored New caption.
  No implicit saves, clean selection prompts or changes to cue timing.
- **TEXT-01 — Text Properties draft loss. High impact, broader scope.**
  Type in Text Properties. Preview reflects the edit while the header reads
  Autosaved. Select another existing Text clip with Enter and return using
  Enter. The original ID was selected but the draft was gone. Adding a new
  Text clip on another track also replaced the draft. Adding just the track
  preserved it.
  **Direct editing replaces the proposed Apply guard.** Typing and formatting
  save together when leaving the editor and toolbar or pressing Ctrl+Enter.
  Choices and toggles save directly. Related timing fields can settle together.
  Unfinished text has separate status from Preview validity. Clip switches,
  Projects and Export wait for confirmation. Timeline mutations (including
  adding a clip) require finishing the edit first. Invalid and failed drafts
  stay local for correction or discard. No change to project schema or engine.
  Isolated Electron confirmed selection and return, Undo/Redo, invalid font
  size 401 followed by 78, and three rapid effect toggles. In a separate
  text-only run, clicking Export while typing saved the new title before
  the dialog opened. First-frame bright text width changed from 103 px
  ("Your text") to 2 px ("I"). Failure and retry used simulated responses.
  Native color picker, long sessions, window shutdown and real disk failures
  remain unverified. See the [manual checks](13-run-and-manual-testing.md#editable-text-track-acceptance).

### UI-02 — keyboard focus

Baseline at 307e617 on fix/export-scale-timing.
In isolated Electron, add a Text clip, focus the first formatting button,
Shift+Tab into Text content, then Tab back. The field matched `:focus-visible`
but only the blinking caret appeared. Screenshots and computed styles showed
no outline or shadow and unchanged border and background. Text stayed unchanged.
After the CSS change, the same isolated Electron check showed a complete 2 px
accent outline on entry and none on exit. Editor and preview text markup
stayed unchanged. Locked content remained read-only and neither locked text
nor the focused canvas editor acquired the outline.

**Phase 1B · fix/clip-local-zoom-labels based on 0e526d0.**
ZOOM-01, ZOOM-03 and ZOOM-02 verified in isolated Electron. Owner acceptance
pending. Preview/export comparison at 5516ad9 found no added split discontinuity
in the fixture, but exact parity failed. ZOOM-04 fixed locally on
`fix/export-scale-timing` based on 10bdb7f. Automated desktop export
acceptance passed at 28e1c54. Owner accepted ZOOM-04 on December 17. Keep paused frame
accuracy separately deferred (PREVIEW-01).

Phase 1A accepted at dca78a8 on fix/short-clip-targets.
Owner approved zoom-only trimming and destination-aware paste. PR #7 audio-only export remains accepted. Local
diagnostics inbox not loaded. Preserve the earlier deferral.

### Phase 1A — timeline copy/paste and clip interaction

Use the [existing single-clip checklist](13-run-and-manual-testing.md#single-clip-copypaste-acceptance)
for acceptance. Basic desktop use was accepted on December 1. Do not infer
individual edge-case acceptance from that report or from automated tests.

Latest focused Vitest run on December 17: 46 passed, 146 filtered out. Client typecheck and affected TypeScript lint passed.

```powershell
.\node_modules\.bin\vitest.cmd run apps/client/src/components/Timeline.test.tsx apps/client/src/timeline.test.ts apps/client/src/textOps.test.ts apps/client/src/components/modal.test.tsx apps/client/src/shortcuts.test.ts -t "past|copie|clipboard|overlap|narrow clip|trim|locks|right-clicked" --no-cache
```

- Snapshot settings, placement, lock rejection, right-click targeting, duplicate
  prevention, overlap cancellation and grouped Undo/Redo have automated evidence.
- **EDIT-01 reproduced in isolated Electron.** Rendered the current Timeline
  component and stylesheet with adjacent 1, 1, 3, 6, 15 and 30 frame video clips
  at 30 fps, second clip selected. At default zoom and one zoom step in, the
  first four clips each measured 18 CSS px wide despite requested widths of
  2/2/6/12 and 3/3/9/18 px respectively. Sampling elementFromPoint at each
  horizontal pixel center along their midlines found only trim handles or
  other elements, zero body hits for moving. Both longer controls had body hits.
  This measures hit areas, not actual dragging or native owner acceptance.
  **After EDIT-01** the same fixture measured 2/2/6/12 and 3/3/9/18 px.
  Body hit counts rose from zero to 1/1/5/11 and 2/2/8/17 respectively.
  Longer controls retained both handles. Clips below 26 CSS px reserve the body
  for moving until maximum zoom. There, reduced handles leave a movable center.
  Electron hit testing at maximum zoom found both edges and 4 center pixels on
  each 30 fps one-frame clip. Modifier gestures
  removed and [deferred until Settings supports key mapping](10-future-features.md).
- On December 17 the owner accepted zoom-only trimming and selected-track paste
  in the development desktop. The new paste behavior is as follows:
  the selected compatible row receives the copy, defaulting to the source only
  with no selection. Locked sources can be copied. Locked or incompatible targets
  block paste. Overlap-created rows inherit destination mute or Text visibility.
  Help updated. No project format or error catalog changes.
- Extended cases remain open where not individually confirmed, including focus,
  split audio, mute/visibility inheritance and clipboard isolation on reopen.

### Phase 1B — zoom continuity assessment, 2026-12-17

**Pre-fix assessment.** Eleven focused
zoom tests passed (52 filtered). A temporary in-memory
probe compared scale and both focus coordinates across 52,200 frames on 744
valid splits of a 60-source-frame fixture at 0.5x, 1x, 1.5x and 2x with four
easings. Maximum absolute difference was below 2e-15 after JSON round-trip.
Undo restored the baseline. At 0.5x, 240 additional cuts across the four modes
were correctly refused between source frames. Head/tail trim and speed edits
retime ranges relative to clip length. No rendered media comparison yet.

**ZOOM-01 reproduced in the Properties component (jsdom).** On a 60-frame
clip use adjacent linear ranges 10–50% (100–150% scale) and 50–70% (150–200%).
Split at frame 45, select the left half and change only the first end scale to
175%. The shared boundary is 66.66666666666666%. Parsing the first range's
rounded display value as 66.666667% creates a tiny overlap. Observed validation
alert and zero save callbacks. Control split at frame 50 (60% boundary) saved once.
Proposed acceptance: preserve untouched boundary precision, propagate the new
scale to the next range, save once, undo exactly and still reject real overlaps.
Avoid changing split math or clamping inherited ranges to the visible interval.

Desktop baseline from an isolated current-source Electron build, 30 fps synthetic
video, same two ranges. After moving the slider to 175%, the frame-45 case saved
150% on both sides of the shared boundary. Frame 50 saved 175% on both sides.
Use matching client, engine and shell builds. A stale schema-7 engine paired
with the current client prevented the first test project from opening.

**ZOOM-01 post-fix evidence.** Properties preserves original timing, scale
and focus when their displayed values are unchanged. Split math, data format
and overlap validation are unchanged. Three regression cases cover cuts at
15, 45 and 50, exact Undo and actual overlap rejection. Fourteen focused
tests passed, 52 filtered. Client typecheck, changed-file lint and temporary
build passed with the existing chunk-size advisory.

In a fresh profile, seeded the two ranges via the engine and drove the editor's
split, slider, Undo and Redo controls. For [both desktop cases](13-run-and-manual-testing.md#adjacent-ranges-after-splitting-zoom-01)
the project file recorded 175%, 150%, then 175% on both sides of the join.
No false alert. Saved boundaries matched exactly at 66.66666666666666% and
60% respectively. This does not cover rendered export or owner acceptance.

- **ZOOM-02 — contextual labels implemented.** The owner chose clarification
  over linked animations or a redesigned panel. Frequency is unknown. Keep
  every clip independent and retain the existing timing controls on demand.
  At frame 45 both right ranges displayed Completed. At frame 24 both halves
  showed Partially visible and the left also showed After clip. Opening timing
  left both saved files byte-identical. On the frame-24 fixture the engine
  removed the left half and moved the right to frame 80. After reopening,
  desktop copy/paste to an overlay and editing the copy to 175% left the
  source at 150% with its complete zoom data unchanged after another reopen.
  20 focused tests passed, 67 filtered. Typecheck, lint and client build passed
  with the existing bundle advisory. Help updated. No new diagnostic category,
  playback dependency, saved-format change or export calculation change.
- **ZOOM-03 — implemented locally.** Speed, Volume, Appearance and Zoom show
  draft status in place of Autosaved. Rejections persist by group in a separate
  Properties footer. Saving, failure, uncertainty and backup status take priority.
  No persistence, schema or recovery changes. Text and animation workflows remain
  separate. Help updated. No new engine error or diagnostic resolution.
  33 focused tests passed (105 filtered), client typecheck and affected lint
  passed. Temporary build succeeded with a chunk-size advisory. For both ZOOM-01
  fixtures an 80% end time triggered Change not applied and left the saved file
  byte-identical. Restoring the timing cleared the warning. A subsequent valid
  edit, Undo and Redo saved 175%, 150% and 175%. Desktop checks exercised Zoom.
  Speed, Volume, Appearance and backup priority were checked in component tests.

### Phase 1B — rendered comparison at 5516ad9

Isolated Electron, matching client/shell/engine, original H.264 media. Seeded a
60-frame 640×360 30 fps clip with a centered 128×72 white rectangle on black,
six internal binary marks encoding the zero-based frame. Linear zoom 10–50%
from 1× to 1.5× toward (0.56, 0.46), then Smoothstep 50–70% to 2× toward
(0.45, 0.55). Used editor controls for stepping, splitting at frame 24 and
exporting both versions. Compared decoded grayscale bounds above 180 and frame
IDs. Preview samples at 0, 5, 6, 12, 20, 22–26, 29–31, 36, 41–43 and 59 after
220 ms per seek. Normalized 518×291 captures to project coordinates.

- Both MP4s were 2 seconds at 30 fps. All 60 IDs and measured rectangle edges
  matched between exports. All 18 paused samples matched their pre-split
  counterparts. This checks geometry and identity, not pixel equivalence.
- **ZOOM-04 — export scale timing.** Worst sampled Preview/export edge difference
  was 4.75 project pixels. At frame 36 the expected width was 224, exported
  width 232. Across frames 6–41 export width mean absolute error was 3.44 px
  against current scale versus 0.29 px against next-frame scale.
  Fixed-focus follow-up at f47afdc used the same source and curves, centered
  focus and the engine export graph with one segment or a second segment
  starting at frame 24. Both produced 60 frames. At row 160 (gray > 180),
  mean absolute width error across frames 6–41 was 3.42 px against the
  current schema scale and 0.29 px against the next. A standalone FFmpeg
  9.0.2 scale probe with width 640+10*n yielded 650, 660, 670 from PTS zero.
  Changing only scale expressions in disposable graphs to n-1 or round(t*30)
  reduced current-frame error to 0.32 px (max 1.60) and restored frame 36
  to 224 px in both layouts. No shipping code changed.
  **Implemented after the control.** Clip and regional animated scale now use
  segment timestamps at project FPS plus the existing clip offset. Position,
  opacity, split semantics and paused playback are unchanged. New marker tests
  failed by 5 px on frame zero before the change and passed within 2 px on
  all 12 frames at 30 and 30000/1001 fps with and without a cut at frame 5.
  Nine targeted export checks passed on FFmpeg 9.0.2. In the 60-frame video
  rerun, fixed and moving focus each produced identical decoded grayscale
  frames across the unsplit, segmented and independently rebased split
  variants at frame 24. Mean width error was 0.32 px, peak 1.60 px,
  frame 36 width 224 px. Other FFmpeg builds remain unverified.
  **Desktop check at 28e1c54.** Rebuilt client, shell and engine in an isolated
  Electron profile. Used the Split and Export controls with the centered
  marker from the manual check. MP4s before and after splitting at 24 were
  byte-identical. All 60 source IDs matched in each export. Marker widths at
  6, 30, 36 and 42 were 128, 192, 224 and 256 px. Peak error across all frames
  was 1.60 px or less. Normalized Preview widths at those frames and 23–25
  differed from export by at most 1 px. Paused frame 23 still displayed
  source frame 22 in both passes (PREVIEW-01).
- **PREVIEW-01 — paused source identity.** Both passes showed one frame early at
  5, 20, 23, 26, 29, 41 and 59. An unsplit one-second wait repeated the mismatch
  at 5, 23, 26 and 59, with 24, 25 and 36 correct. Electron video frame callbacks
  at requested frame 23 reported media time 0.733333 s versus currentTime
  0.766666 s. Preserve the existing paused-accuracy deferral.

No continuous playback, audio, proxy, mixed-rate or general export guarantee.
See the [zoom range checklist](13-run-and-manual-testing.md#zoom-range-acceptance)
for remaining manual acceptance. Confirm scope before changes to export or timing.

### Deferred manual reports — 2026-12-19

After the current unified Text and Dialogue work. Owner observations with
source review only. Reproduce on disposable projects before deciding on a
behavior change. Neither report authorizes a change to editing semantics.

**CROP-02 — Text takes selection during a crop.** Higher priority of the
two. Select a video under a title, enter Crop and click the center where
the title overlaps the picture. The owner saw selection jump to the title.
[PreviewText](../apps/client/src/components/PreviewText.tsx) handles its own
pointer selection. [CanvasEditLayer](../apps/client/src/components/CanvasEditLayer.tsx)
can also select a hit picture during Crop. Check both paths and overlapping
handles before assigning a cause.

**2026-12-23 implementation.** Reproduced the selection jump in Electron.
Only the editable crop rectangle and handles rise above title hit targets.
Canvas picture hit testing also gives the active rectangle priority for
left and right clicks. The menu stays on the selected picture. Outside
the rectangle, titles and pictures remain selectable. A 16 px handle
drag under a title committed once in the desktop check. Escape and Undo
both restored the original edge. No project data or render order changed.

- Owner suggestion: prefer the selected clip over the top layer. Limit
  this priority to Crop so normal selection still reaches overlays.
- While cropping, protect the selected picture and its handles. Clicking
  its interior should keep the crop active without moving the title or
  creating an edit. Preserve explicit timeline selection and draft checks.
  Verify behavior outside the crop separately.
- Check title and picture overlaps, locked layers, crop commit and cancel.
  Exiting Crop must restore normal topmost selection. Preserve visual
  stacking, export order and Undo history.

**MOVE-01 — Dragging left unexpectedly rearranges a row.** Owner priority
lower. With adjacent clips 1, 2, 3, dragging 3 across both can yield
3, 1, 2. Record original starts, durations, source ranges, snapping and
the final drop frame. The [MoveClip reducer](../packages/timeline-core/src/reducer.ts)
can trim a following clip's head, push it right and propagate displacement,
or reject an overlap. This makes an invisible source trim a regression
risk even if the resulting order looks reasonable.

- Separate crossing from landing. A free gap before 1 that fits 3 should
  leave 1 and 2 at their exact frames. If 1 starts at zero, the same
  placement is impossible without moving content. Do not infer intent
  from a drag path clamped to frame zero.
- Compare placing a colliding 2 to the left of 3 with the owner's nearest
  edge idea. Prefer a preview of the nearest legal gap for **3** that
  preserves other clips. If none fits, show why and cancel the drop.
  Evaluate explicit insertion separately. Moving 2 automatically can
  displace 1 or break alignment with audio. Preserve intentional existing
  trim and ripple workflows until their replacement is agreed.
- Test free space, touching edges, partial and full overlap, unequal lengths,
  exact ties, frame zero, locks and both drag directions. Preview must match
  the committed result. Cancellation leaves all ranges intact. Undo restores
  every affected source range and timeline position in one step.

### Subsequent review order

Continue with zoom ranges and trim/split continuity, Text and captions, media
management, playback measurements, export recovery, then remaining visual checks.
The passes below group findings by topic. Use the checkpoint for execution order.

**Deferred until media management — inspect the import-to-timeline flow (UX-01).**
Use current screenshots or an approved desktop session with disposable media.
Start empty, import a clip and try adding it without knowing the right-click
shortcut. Record the visible cues, actions needed, keyboard path and any
obstruction at a narrower width. If the existing affordance is adequate,
record that evidence and skip the change. Otherwise propose the smallest fix.

For the rest of the visual review, capture a populated multitrack timeline,
selected video and Text properties, and the export dialog. Reuse observations
across items. Keep private paths and media out of shared evidence.

## Assessment and proposed order

Source observations describe the reviewed baseline. Estimates use **frequency /
impact / effort / regression risk**, with H high, M medium and L low. Frequency
is expected usage, not telemetry. All entries start proposed. Reorder after
observation. Each row is a separate scope decision.

### Pass 1 — small interface changes

| ID | Estimate | Evidence and proposal | Acceptance check |
| --- | --- | --- | --- |
| UX-01 | H/H/L/L | [AssetsPane](../apps/client/src/components/AssetsPane.tsx) exposes actions by context menu and Shift+F10. Evaluate a visible menu trigger. | Add media without right-click. Escape restores focus. Drag, right-click and offline restrictions still work. |
| UX-02 | H/H/M/L | Disabled actions mix titles, tooltips and inline guidance. Start with one unclear action. | Mouse and keyboard users can find the reason and remedy. Guidance updates on unlock or selection and the action stays blocked when invalid. |
| EDIT-03 | H/H/L/L | [Clip styles](../apps/client/src/styles.css) combine selected borders, offline overrides and muted opacity. Inspect combinations. | Selection remains distinct from focus on offline, muted and normal clips at two zoom levels. Handles and playhead remain visible. |
| UI-02 | M/M/L/L | Rich text removes the outline. Check for a visible replacement. | Tab into and out of editable text. Focus is clear without changing formatting, preview or output. |
| UX-03 | M/M/L/L | Compare [shortcut mappings](../apps/client/src/shortcuts.ts) with existing Help and toolbar hints before adding guidance. | Split, copy, paste and frame hints match behavior. Typing still works without triggering edits. |

### Pass 2 — timeline precision and keyboard access

| ID | Estimate | Evidence and proposal | Acceptance check |
| --- | --- | --- | --- |
| EDIT-01 | H/H/M/M | Two fixed 8 px trim handles compete for space on narrow clips. Reproduce at low zoom. | Select and move adjacent short clips independently. Reach both edges for precise trimming without distorting represented duration. |
| REL-01 | H/H/L/M | [Timeline](../apps/client/src/components/Timeline.tsx) clears scrub gestures without an explicit final seek. Reproduce with distinct last-move and release positions before fixing. | Final frame matches release within project bounds. Click and cancellation leave no stale gesture. |
| EDIT-02 | H/H/M/M | [Text clips](../apps/client/src/components/TextTimelineRows.tsx) support Enter. Media clips lack equivalent direct selection and trim buttons handle pointer input. | Select both clip types and access precise trimming by keyboard. Preserve locked tracks, typing and frame navigation. Avoid hundreds of Tab stops. |

### Pass 3 — measure before optimizing

| ID | Estimate | Candidate, not a diagnosed bottleneck | Acceptance check |
| --- | --- | --- | --- |
| PERF-02 | H/H/M/H | Timeline scrub moves call [seek](../apps/client/src/clock.ts), which emits ticks. Compare event counts, distinct frames and input-to-visible-frame delay. | Same scrub sequence improves measured delay without stale frames, lost final position or playback synchronization regressions. |
| PERF-01 | M/H/L/L | Each rendered clip searches the asset list. Measure render cost before considering an ID index. | Compare small and dense timelines. Labels, offline state and replaced assets remain correct. No small-project slowdown. |
| PERF-03 | M/M/M/M | Assets pane renders all cards with video metadata loading. Check whether opening or scrolling slows with library size. | Compare opening, scrolling and memory at 25, 100 and 250 items if justified. Preserve thumbnail retry and missing-media recovery. |

Record build, media, timeline size, zoom, cache state and repeated observations
for comparable trials. Defer virtualization, caching or clock changes until
measurements justify a separate design decision. Preserve frame conversions,
buffering ownership, confirmed history, draft isolation and schema compatibility.

### Pass 4 — visual consistency and desktop acceptance

| ID | Estimate | Review | Acceptance check |
| --- | --- | --- | --- |
| UI-01 | H/M/M/L | Compare toolbar, Properties, menus and dialogs. | Hover, active, selected, focused, disabled, processing and error states remain distinguishable without color alone. |
| UI-03 | H/H/M/M | Inspect hierarchy, spacing, contrast, long labels, menu placement and panel resizing. | Essential controls remain readable and reachable at narrow widths and Windows 125% and 150% scaling. Check focus order and status announcements. |
| REL-03 | M/H/M/L | Combine open desktop checks from the [manual guide](13-run-and-manual-testing.md) in a disposable project. | Record separate results for copy/paste conflicts and locks, zoom boundaries, rich text and backgrounds, SRT timing and burn-in, save/reopen and long export. Compare preview with intended output. |

Keep unconfirmed import/export attempts distinct from failure. Check that
recovery explains the next action without enabling duplicate requests. Reuse
the recorded engine export evidence and audio-only desktop acceptance. Keep
the deferred EXPORT_FAILED record open unless qualifying new evidence appears.

## Continuing with another assistant

Read the checkpoint and relevant row, compare the current branch and local
changes with the baseline, then follow the session checklist. Keep this page
current instead of writing a new session report. Update the checkpoint with
the active ID, approval, branch, changes, evidence, pending manual acceptance
and next action. Reflect changes of milestone or approval in Milestones.
Record verified, deferred or dismissed findings with reasons. A passing
automated check does not establish owner acceptance.
