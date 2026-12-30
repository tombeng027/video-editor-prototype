# 24. M3 product polish

[Milestones](09-milestones.md) · [Session checklist](20-development-session-checklist.md) · [Architecture](ARCHITECTURE.md)

## Editor and engine compatibility

December 30. Restarting resolved INVALID_REQUEST on a cropped Bounce and
Pop edit. A stale engine is consistent with this observation. The existing
health poll now includes supported regular animation IDs and versions.
Properties blocks Apply only for an explicitly unsupported selection,
including form submission by keyboard. A healthy legacy engine without a
catalog gets an advisory for newer presets. Changing the selection or
receiving updated health rechecks the draft without sending it.
Tests cover mismatched versions, missing catalogs and matching updates.
Other commands still rely on engine validation. No automatic retries.

## Editor priorities

**Phase A, December 28.** Owner accepted crop selection, subtitle color
editing and media movement. Resizing felt smooth. The approved workspace
plan keeps independent desktop panels, shares one compact dock and uses
left Assets and right Properties overlay drawers in narrow windows.
Choose the mode from available workspace dimensions, never video aspect.
Keep the timeline reachable and the same editors mounted across changes.
Opening a drawer must preserve Preview dimensions. Give each drawer a
40–100% background opacity control (95% Assets, 85% Properties), remember
it locally and keep inputs readable. Hold Peek to hide the drawer without
passing clicks through. Release, cancellation or focus loss restores it.
Check keyboard access, selection, saved layout reset and small windows
before accepting the lower desktop width. No project or export changes.

**Local implementation.** Standard mode starts at 1152 CSS px. Below that,
the shared dock becomes an overlay below 800 px or when the workspace is
taller than wide. The desktop window now allows 600 px width where available.
Panel visibility is session-local per mode. Opacities persist per device.
The Assistant placeholder shares the compact dock or overlay.
Electron checks at 1280×720, 960×620, 600×620, 680×980, 960×1280 and
1536×864 preserved mounted panes. Overlay toggles preserved the viewport
and timeline rectangles. At 600×960 a captured mouse release outside Peek
restored the panel. Top and transport controls scroll horizontally at 600 px.
The rebuilt desktop also reported a 600×620 minimum and passed pointer
Peek and release at 600×750 outer size (584×685 content). The focused
client and modal suites passed 141 tests. Check OS scaling and readability
on the owner's display.

Prior desktop checks cover crop handles, Escape and Undo, color changes,
reset and mixed-color export. Further playback work
awaits [tester feedback](10-future-features.md#brief-preview-speedups).
Phase 17, device calibration and an alternative audio clock remain deferred.

Use [the M3 handoff](09-milestones.md#current-handoff)
for current scope. Dated reports below retain the original observations.

1. **Transition audio (deferred).** See the [playback assessment](#playback-coordination-assessment).
   Paired preparation remains opt-in. The clock fix passed the sustained
   fixture. [Idle recovery](#phase-5-renderer-memory) was substantial.
   [Phase 7](#phase-7-playback-readiness) stopped rapid restarts in the
   paired fixture. [Phase 8](#phase-8-restart-timing) isolated restart
   jumps in reported audio time. [Phase 9](#phase-9-output-continuity)
   confirmed skipped and repeated audio. [Phase 10](#phase-10-direct-and-coordinated-restarts)
   isolated startup and seek effects. [Phase 11](#phase-11-web-audio-scheduling)
   preserved source continuity in isolation. [Phase 12](#phase-12-output-latency)
   found output delay. [Phase 13](#phase-13-presentation-sync) measured
   increasing audio lag after two restarts. [Phase 14](#phase-14-repeated-restarts)
   found shifts in both directions over longer sequences. [Phase 15](#phase-15-single-start)
   removed duplicate starts in isolation. [Phase 16](#phase-16-presentation-timing)
   separated output delay from restart variation. Sync remains unresolved.
2. **CROP-02.** Fixed locally and accepted December 28. See the December 19 report below.
3. **Compact workspace.** Preview tools wrap at narrow widths. At 960 × 620
   the 108 px toolbar overflow fell to zero with the same 266 × 149 landscape
   viewport. Timeline fitting reserves 230 px for two rows and caps height
   at 49% of available space where possible. Saved preferences remain intact.
   Electron viewport checks spanned 960 × 560 to 2560 × 1080 on a portrait
   project, including a selected row and 137 px of scroll area at minimum.
   These were emulated desktop sizes, not separate displays or mobile support.
4. **MOVE-01.** Ordinary media drags use the nearest free edge of the clips
   under the destination, earlier on ties. No fit cancels the drop. Crossing
   a gap never shifts neighbors. Explicit trims and asset insertion retain
   their own ripple rules. Escape and lost capture cancel a move.
5. **Populated media deletion.** Cancel is focused first. Review shows
   the clip count and linked tracks. Confirming detaches surviving references
   in one undoable batch. Stale reviews and changes to locked rows are blocked.
   An isolated Electron copy with a synthetic audio link passed cancellation,
   deletion of 56 visual clips, Undo, Redo and Undo back to 113 clips.

Keep the dated assessments below as evidence. The main remaining Text
limitation is visual consistency. Adding SRT options does not resolve it.

### Application shell

December 28, Phase B1. Home and Editor share a Windows title area with
native window controls, Settings and Help (including troubleshooting).
Keep the project identity and save state visible. Projects, Undo, Redo
and Export retain their existing guards. Secondary actions appear inline
when their labels fit and move together into a grouped Application menu
otherwise. The compact workspace places both switches above the right dock.
When collapsed they stay at the right of Preview.

The default Windows menu bar cannot be shown with the hidden title bar
in the tested Electron build. Pressing and releasing Alt alone opens the
registered native menu as a popup. Its text editing, developer, zoom and
window commands remain separate from timeline commands.

Isolated Windows checks across 600, 800, 980, 1152, 1280 and 1440 px
showed no header overflow. Export ended 8 px before the native controls.
Verified compact switch placement, Help via overflow, maximize/restore
and unchanged window title. Injected Alt+X opened no native menu and
bare Alt opened one. The focused modal and Timeline suites passed 167 tests.
Physical Snap Layouts, dragging, OS scaling and visual acceptance remain open.

### Text and subtitles panel

Phase B2, December 28. Text & Subtitles occupies the Assets space on demand.
The standard layout keeps the list next to Preview while Properties edits
the selection. Compact and portrait switch to Properties on entry selection.
Close list restores the underlying workspace. Reset layout closes the list.
The older single-lane replacement and export controls remain in the list.

The focused caption, modal and timeline suites passed 202 tests. On an
isolated Electron project, cancelling one-time review created no asset.
A managed two-entry SRT with overlaps produced two Text rows. Reopening
in compact mode, the first list entry showed the expected words in
Properties and preserved timeline height.

## Ube Studio visual pass

December 28, 2026 · Phase B3, in progress. The owner selected
[Ube Pao with the TB cap](../apps/client/src/brand/ube-pao-tb.png) for the loading screen.
Keep the soft purple slime outline, glossy eyes, curved facial marks, small
smile and goatee. The charcoal cap has a white TB patch, white band and blue
buckle. Use this transparent master instead of regenerating the character.
The [U mark](../apps/client/src/brand/ube.svg) and
[small mark](../apps/client/src/brand/ube-small.svg) live in the client.
Keep the mascot separate from the app icon.

The local walkthrough is `Ube Studio - Design Review/TB-Pao.html` beside the
repository. Earlier previews and the first ZIP contain older artwork.
Treat the walkthrough as a visual reference only. Its example projects,
artwork, progress, navigation and controls are simulated. The client owns
the integrated artwork.

### Implementation order and acceptance

1. **B3.1 · Identity and Home header, implemented locally.** Client
   `styles.css` and `Landing.tsx` scope Studio styling to Home.
   The palette uses charcoal canvas #0e111a, panels #191d29, raised surfaces
   #242938, text #f4f4ff, secondary text #a9b0c6, primary violet #7938f2,
   lavender #ba9bff and cyan #1ce0eb. Use Segoe UI with system fallbacks.
   The mark accompanies the Ube Studio heading.
   Use the simplified mark below 48 px. Keep ApplicationHeader responsible
   for global commands. Compare before and after at standard, compact and
   portrait widths. Check keyboard focus, readable contrast and no clipping.
   At 1440, 900 and 390 px, Edge showed no horizontal overflow, visible
   cyan Create focus and 56, 56 and 40 px marks respectively. With one
   sample recent project, all five buttons retained labels, availability
   and horizontal fit against the previous styling. Check the native
   header and editor on the owner's display before extending the theme.
2. **B3.2 · Loading, implemented locally.** Within Landing's initial engine wait, show the
   wordmark, a small hopping Pao and real status text. Start with a 72 px
   image box, 25 px hop and 1.1 s cycle, a soft landing and shadow.
   Animate transform and opacity only. Reserve space, use decorative alt
   text and announce status changes once. Respect reduced motion with a
   static pose and allow motion to stop during a long wait. No fake
   percentage or replay on a Recents refresh. Test ready
   immediately, delayed readiness, unavailable engine and recovery. Keep
   errors and available recovery actions visible. Stop animation on exit.
   Desktop starts the engine before loading the client. Covering that
   earlier interval requires a separate desktop decision. Never change
   preview playback preparation to drive application startup.
   Pao rests after three hops or immediately with reduced motion. The
   decorative line does not measure progress. The first error restores
   Home with the engine message and existing polling. Header Help stays
   available throughout.
   After the first native run the owner approved an 800 ms launch minimum,
   replacing the original no-delay rule. Start the timer on initial Home
   mount while health resolves. Fetch Recents as soon as the engine is
   ready. Reveal Home when both health and the minimum are satisfied,
   without waiting on Recents. Fade Home in over 150 ms while interactive.
   Errors bypass the wait and fade. Reduced motion keeps the same minimum
   with a static mascot and no fade. Returning from a project skips both.
   Client typecheck and 133 modal tests passed. With immediate simulated
   health, Edge measured 815 ms to Home and a 150 ms fade. Reduced motion
   measured 811 ms with no animation.
   Headless Edge with a held health response showed both animations and
   no horizontal overflow at 1440, 900 and 390 px. Reduced motion disabled
   the hop and releasing the response restored Home with sample Recents.
3. **B3.3 · Project selection, implemented locally.** Keep Create and Open prominent above
   Recents. Use existing project metadata and lightweight fallback artwork.
   Keep listRecent request ordering and open guards in Landing. Verify
   empty, loading, stale response, missing project, long paths and retry.
   A cancelled picker returns focus and a repeated click opens only once.
   Avoid new thumbnail jobs, sorting or project storage changes.
   Home displays up to three columns of buttons in engine order. Covers
   derive from folder names without reading media. Unavailable means the
   engine could not find or read the project. Open project remains the
   recovery path. Keyboard focus reveals truncated paths. Edge with sample
   metadata showed no horizontal overflow at 1440, 800, 600 and 390 px,
   including long names and paths at 390 px. The narrowest check is a
   browser stress case. Check real project names and reopening in Windows.
4. **B3.4 · New Project, implemented locally.** Restyle NewProjectDialog within the existing
   Modal. Preserve name, folder picker, resolution, frame rate and first
   import matching. Verify validation, picker cancellation, default folder
   failure, keyboard dismissal and single submission while busy. Confirm
   the resulting project settings match the current flow.
   Canvas buttons use the existing resolution index. Each shape remembers
   its last selection only while the dialog is open. The preview below
   Location shows the final path using projectFolderFor. A focused test
   verified the creation request after switching from 4K through portrait
   and square and back, with 30000/1001 fps and first-video matching.
   Headless Edge showed the Create action without scrolling at 1440 × 900,
   800 × 680, 600 × 620 and 390 × 800 with a sample location.
5. **B3.5 · Editor.** Extend reviewed styles to shared controls in small
   groups. Keep the preview visually neutral, preserve track distinctions,
   selection, warning and lock states, and keep decorative art off footage.
   Recheck [adaptive workspace](13-run-and-manual-testing.md#adaptive-workspace)
   with real footage, drawers, header overflow and Text & Subtitles.
   No changes to panel geometry, shortcuts, timeline gestures or export.

For each slice, review the focused diff, run relevant component checks
against observable states and inspect the rendered result. Record evidence
and remaining manual checks in Milestones. Update Help when visible labels
or paths change. Keep native frame, package identity, data directories,
project formats, AI assistant work and release branding outside this plan.

### Theme rollout and gates

The December 28 review found that ordinary selected offline video clips
lost their selection border. Selected offline audio kept the dashed edge
but lost its warning fill. A single accent also controls primary buttons,
focus, splitters and canvas handles. The previous selected video label
measured 3.75:1. Do not recolor those roles with one global replacement.

The owner approved the visual direction. The [review fixture](../apps/client/theme-review/)
now drives [the client theme module](../apps/client/src/theme.ts) in a
temporary profile. It has no duplicate palette or overlay stylesheet.
The original comparison HTML remains a historical reference. Checks
require no personal assets.

1. **B3.5a implemented locally.** Ube Dark and Purple are the live defaults.
   Application colors, keyboard focus, canvas handles, warning, lock and
   clip fills have separate roles. The red playhead and neutral surround
   remain independent of action colors. A white inset selection mark keeps
   offline fills and dashed borders intact. Short clips use a thinner mark.
   These changes affect appearance only. The remaining passes still need
   to cover individual components, especially hardcoded dark surfaces.
2. **B3.5b implemented locally.** [Preferences](../apps/client/src/appearance.ts)
   apply before first render on regular launches. Appearance provides Dark, Light and Follow
   system plus Purple, Blue, Cyan, Green, Orange and Pink. A successful save
   updates colors immediately. Reset affects only theme and accent. The
   client handles malformed data, failed reads and writes. A desktop
   restart restored Light in a temporary profile.
3. **B3.5c implemented locally.** Header and Windows controls share frame
   colors. Assets and Properties use themed focus, fields and portrait
   label backgrounds. Opacity and Peek retain their existing behavior.
4. **B3.5d implemented locally.** The compact row tightens spacing at
   720px and below without changing command order. Check Speed visibility,
   active Snap and Follow indicators, select borders and loading text
   against the fixed preview surround in both themes. Crop shares the
   pressed style. Loading contrast uses a temporary status element.
5. **B3.5e implemented locally.** Muted audio and hidden Text use patterned
   fills with opaque labels and selection. Muting video keeps its picture
   unchanged. Locked Text omits trim handles and move guidance. The review
   project includes a locked, hidden title. Tab from its lock must show focus
   on its menu. Additional DOM samples check compact selection, offline
   borders, muted audio and locked lane patterns across the theme matrix.
   These style checks do not exercise playback or editing commands.
6. **B3.5f enabled locally.** Home, startup, New Project, shared dialogs,
   menu focus, Settings and Help use theme colors. The [manual checks](13-run-and-manual-testing.md#theme-review)
   use the regular launcher. The automated fixture uses standard Vite mode
   in an isolated profile. Defer density, custom colors and motion preferences.
7. **Animation creator follow-up.** The preview button and selected region
   number use the action accent. Other numbers use white on the neutral
   stage. The settings panel and library fields follow the app palette.
   Keep destructive actions red and preserve picture and checkerboard colors.
   The desktop check opens a selected still in four quarters, selects region
   2 and compares a 24 × 24 picture sample across Dark/Purple and Light/Green
   at 600 × 740, 900 × 680 and 1440 × 900. This adds six creator captures. It does
   not verify full-frame color accuracy, animation playback or export.

Run from the repository root with installed workspace dependencies.

- `pnpm run test:theme` checks the client's opaque palettes. Text must
  reach 4.5:1 and tested focus and scrollbar pairs must reach 3:1. The
  preference suite checks invalid storage, failures, restoration, reset,
  listener disposal and explicit versus system choices. The
  existing Vitest include and CI's `pnpm test` discover the file. This
  cannot establish contrast over transparent surfaces.
- `pnpm run test:theme:desktop` is a local Electron check with a synthetic
  chart. Pass an optional local PNG path as the script argument for art
  review. It prints a temporary directory containing six Purple screenshots
  plus two Appearance, four portrait drawer and eight Home, New Project,
  application menu and Help captures. Check the first startup gradient,
  selected canvas shape and Create hover with the chosen accent. Drawer checks
  cover 40% opacity, heading contrast against black and white, and Peek.
  The simulated bridge checks mode requests. Verify native Windows changes
  separately after rebuilding the desktop shell.
  The gate changes preferences through Home,
  verifies the first mounted screen after reload, changes the simulated OS
  theme with Settings closed, checks the editor at minimum size and resets
  without losing selection. The matrix uses the same save path.
  It needs a desktop session and installed Electron. No CI desktop job was added.
- The matrix runs 2 themes × 6 accents × 3 sizes. Compare header, frame,
  transport, clip and playhead geometry to Ube Dark with Purple
  in the same build. Check Play and Export colors, clip fills, selection and
  offline combinations. The test must detect a missing selection outline
  and pass again after removing the fault. The clip combination checks exercise CSS on a DOM copy.
  The first selection uses an actual pointer event. Compare the center
  48 × 48 preview sample across Purple themes. This does not verify export,
  full-frame fidelity, full application restart or geometry across builds.
- Before approval, inspect both themes at desktop, compact and portrait
  widths. Keep the synthetic pass distinct from real-media acceptance.

## SRT files in Assets

Implemented 2026-12-23. Assets → Add SRT stores a reusable project copy.
Assets → SRT options offers one-time import without a copy. Both use the same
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
was unmeasured in Phase 3.

#### Phase 4 clock accuracy

2026-12-24, local branch `fix/playback-clock-drift` from `b418ba8`.
All three deterministic cases reproduced the loss before the fix. Carrying
unused project frames into the next guarded advance visited all 167 cuts
and reached frame 5400 after 180 seconds at 60, 120 and 144 Hz. Tests also
cover adjacent cuts, fractional fps, speed changes, real waits, pause and seek.
215 focused timeline and Preview tests, client typecheck and targeted lint passed.

Repeated the Phase 3 Electron fixture once with paired preparation enabled.
Median audio position minus displayed playhead was −13, −12 and −14 ms
by minute, previously +37, +122 and +208 ms. Sampled offsets stayed within
one 30 fps frame. No unsolicited audio pause, wait or seek events. Pause
held, the ruler seek landed at 3.000 s and playback resumed to 7.194 s.
These measurements do not verify speaker output or displayed pixels.

The recorder drained samples every second. Median renderer working set
still rose from 315 to 320 to 387 MiB, peaking at 401 MiB with at most six
video elements. Check repeated playback and idle recovery before attributing
growth to a leak. Three-way fallback and default settings remain unchanged.

#### Phase 5 renderer memory

2026-12-24, investigation only. Same 168-clip timeline, 30 fps, 1×,
standalone conservative preparation, one 200 s WAV from repeated demo
audio. Sampled Electron renderer working set, V8 heap, DOM counts and
attached players about once per second. Samples were written outside the
renderer. Requested diagnostic garbage collection only at baseline and
after each idle period. No application cleanup or default changes.

Repeated the first 60 seconds in one process, seeking back between runs.
Measurements in MiB. The default pass ran last in a warm session.

| Mode | Peak playing | At pause | After 15 s idle | After collection | JS heap after collection |
| --- | ---: | ---: | ---: | ---: | ---: |
| Paired 1 | 335 | 330 | 206 | 206 | 26.93 |
| Paired 2 | 306 | 300 | 216 | 213 | 27.11 |
| Paired 3 | 319 | 311 | 217 | 214 | 27.44 |
| Default | 271 | 266 | 264 | 209 | 27.07 |

Paired passes each settled at 2,213 DOM nodes and 803 event listeners
after collection. At most six video elements were attached versus four
in the default pass. One audio element remained. Run order and differing
idle behavior prevent assigning a fixed memory cost to the extra players.

In a fresh process, three minutes without pausing averaged 336, 358 and
366 MiB by minute. Working set rose from 213 at baseline to 400 at pause,
fell naturally to 229 by idle second nine, reached 233 at 25 seconds and
settled at 230 after collection. JS heap went from 25.90 to 26.99 after
collection. Visual clips ended at 178.5 seconds, leaving fewer attached
players at the end. The short passes also recovered with pictures active.

No evidence here of unbounded player accumulation or a need for forced
collection in the app. This does not rule out longer-term retention or
measure GPU, engine or total system memory. Before changing defaults,
compare representative real footage in separate fresh processes with
identical paused frames, resource measurements and sync checks.

#### Phase 6 playback benchmark

2026-12-24, local Phase 4 code. Fresh Electron process, project and
profile per trial on a Ryzen 5 7600 system with RX 7600 XT and integrated
graphics. Development client, 1152×720 window, 1080p30 project at 1×.
Use the first 36 seconds of the 1080p H.264 editor demo recording with
audio removed. The 3840×2160 stress source was derived from that recording
using x264 veryfast CRF 21. It differs in encoding as well as dimensions.
The source bitrates were about 1.2 and 1.7 Mbps. No native 4K camera
footage was tested. Observed video widths matched the inputs.

Reuse the Phase 3 independent audio fixture for three 255-frame cycles
(24 visual clips). Use source offsets to exercise seeking within a file.
For visual row 1 or 2, source in equals absolute start plus 30 times row
plus 20 times (absolute start modulo 7), all in frames. The extra row
test adds [60,105) in each cycle. Use a continuous reference WAV.
Compare default and standalone conservative paired preparation twice,
reversing their order per resolution. No short-segment experiments.

Measure audio pause-to-playing event intervals for pauses starting before
25.5 s of audio time. Count pauses lasting at least one project frame
(33.33 ms) separately from short bursts. These are player events.
They cannot establish audible silence, subjective quality or frame fidelity.
Sample audio minus displayed whole-frame time every 100 ms after the
first 500 ms. Report the 95th percentile absolute offset per run.

| Source and mode | Total pause ms | Pauses ≥1 frame | Longest ms | Audio seeks | P95 offset ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1080p default | 1961 / 1973 | 16 / 16 | 210 / 268 | 1 / 2 | 221 / 237 |
| 1080p paired | 2 / 17 | 0 / 0 | 1 / 15 | 0 / 1 | 168 / 10 |
| Upscaled 4K default | 4809 / 4700 | 18 / 18 | 526 / 584 | 2 / 3 | 204 / 220 |
| Upscaled 4K paired | 2380 / 2955 | 4 / 5 | 1353 / 1368 | 7 / 5 | 188 / 186 |
| 1080p paired, three rows | 204 | 2 | 120 | 0 | 81 |

| Source and mode | Mean Electron CPU % | Mean video engine % | Peak renderer MiB | Peak video elements |
| --- | ---: | ---: | ---: | ---: |
| 1080p default | 4.71 / 5.67 | 22.73 / 24.86 | 226 / 243 | 4 |
| 1080p paired | 5.34 / 5.65 | 29.58 / 29.99 | 223 / 221 | 6 |
| Upscaled 4K default | 4.52 / 4.25 | 53.96 / 50.67 | 226 / 219 | 4 |
| Upscaled 4K paired | 4.65 / 4.46 | 65.80 / 64.63 | 227 / 228 | 6 |
| 1080p paired, three rows | 5.29 | 33.84 | 223 | 7 |

Sample Electron process CPU and renderer working set about once per second.
CPU sums app metrics excluding first and last samples. Video engine is
the busiest matching Windows GPU video codec counter per sample for the
test processes, averaged over 24 samples. Excluded one impossible value
above 100% in each 1080p default run and the three-row run. This measures
neither total GPU load nor VRAM. No device budget follows from one machine.

**Decision.** Keep paired preparation opt-in. Both 1080p paired runs had
brief restart bursts. In run two 14 pauses occurred within 13 ms before
a backward seek from about 3.89 to 3.63 seconds. The stress case reduced
total pause time but worsened the longest pause and seek count. The
three-row run used the existing fallback. A third prepared player was
not tested. Defer raising the cap until tracing readiness and start
ownership during a burst and checking whether repeated starts can be
coalesced without masking real stalls. Compare optimized media as a
lower-resource option. Keep the proposed profiles unshipped.

#### Phase 7 playback readiness

2026-12-25, local on `fix/playback-clock-drift`. A 4K stress trace showed
a video waiting at HAVE_CURRENT_DATA, acquiring and immediately releasing
the shared hold at that same readiness, then restarting video and audio.
One trace attempt with a diagnostic script error was discarded.

The shared media buffer now distinguishes ordinary frame loading from
an actual playback stall. While playing, a stalled video or audio element
must reach HAVE_FUTURE_DATA and finish seeking. Nested frame requests
preserve the stronger requirement. Paused frame display, timeout recovery,
clock math and the 250 ms correction threshold are unchanged.

Both regression tests failed before the change. They now require a single
restart after sufficient data arrives and playhead progress. A separate
case preserves user pause during recovery. 218 focused timeline and Preview
tests, client typecheck and affected lint passed.

Repeated the Phase 6 paired fixture in fresh processes with one same-day
control per resolution using the previous readiness threshold. Count rapid
repeats as audio pause events less than 20 ms after the previous pause.
This is a diagnostic measure only. P95 is absolute audio position minus
displayed playhead time, sampled every 100 ms after the first half second.

| Source | Rapid repeats | Audio seeks | Total pause ms | P95 offset ms |
| --- | ---: | ---: | ---: | ---: |
| 1080p control | 48 | 4 | 676 | 50 |
| 1080p changed | 0 / 0 | 0 / 0 | 702 / 708 | 217 / 187 |
| Upscaled 4K control | 46 | 5 | 4756 | 166 |
| Upscaled 4K changed | 0 / 0 | 2 / 2 | 4716 / 4725 | 246 / 274 |

**Open.** Longer waits coincided with actual picture seeks. Fewer restarts
did not reduce total wait time materially. Offsets worsened against the
same-day controls, which also corrected more often. The samples cannot
establish audible sync or prove causality. Before promotion trace fractional
clock position, audio time and hold owners immediately before and after each
pause, pending start and release. Retain the ready-cut regression tests.
Do not raise the player cap or relax the drift threshold on these results.

#### Phase 8 restart timing

December 26, local Electron diagnostics only. Two runs per paired dense
fixture and one per audio-only control, each through 25.5 s of audio.
Temporary instrumentation sampled absolute audio currentTime minus
fractional playhead time every 50 ms after 500 ms, including holds.
Earlier frame-based measurements use a different reference.

| Timeline | Pauses | Audio seeks | P95 offset ms | Peak ms |
| --- | ---: | ---: | ---: | ---: |
| 1080p | 1 / 2 | 0 / 0 | 23 / 53 | 31 / 83 |
| Upscaled 4K | 12 / 14 | 2 / 2 | 209 / 238 | 258 / 310 |
| Audio alone | 0 | 0 | 36 | 37 |
| Audio with scripted holds | 11 | 1 | 214 | 271 |

For the control, use the same continuous audio bed and call clock hold
then release after 14, 37, 13, 11, 355, 855, 2, 803, 1255, 2 and 2 ms
respectively, allowing 1100 ms of playback before each hold.

Across 40 pauses, the rounded offset stayed constant from pause return
to the next play request except for one corrective seek. After the nine
4K waits over 300 ms, audio gained 44–62 ms between requesting play and
clearing the pending start, within 1–3 ms of wall time. The four long
audio-only waits reproduced gains of 42–57 ms. Video load can trigger
holds, but the reported jump also occurs without video. Other drift
during playback remains possible.

**Next check.** Capture app output for a generated, time-identifiable
signal with and without the scripted holds. Align the recorded signal
around each pause, excluding intended silence. Check for skipped or
repeated samples and compare against the reported jumps. Media timestamps
alone cannot establish audible speed changes. Keep the shared clock,
250 ms correction threshold and player budget unchanged pending review.

#### Phase 9 output continuity

December 26, temporary Electron harness on Windows. Used WASAPI process
loopback scoped to the isolated editor process tree. Played a 48 kHz
stereo PCM test bed generated with FFmpeg
`anoisesrc=r=48000:d=38:a=0.015:seed=123` through 25.5 s of media time.
Compared uninterrupted playback with two runs of the Phase 8 scripted
holds. No pictures on the timeline. No application code changes.

| Run | Forward skips | Repeated audio | Audio seeks | P95 clock offset |
| --- | ---: | ---: | ---: | ---: |
| Uninterrupted | 0 | None | 0 | 48 ms |
| Holds A | 10 | ~239 ms at restart 9 | 1 | 188 ms |
| Holds B | 10 | ~290 ms at restart 11 | 1 | 216 ms |

Matched captured left-channel noise to source positions using sign
fingerprints and normalized correlation. Checked consecutive 2 ms blocks
above 15 PCM units RMS against candidate offsets (minimum correlation
0.65). All 12,742 / 12,696 / 12,716 active blocks matched respectively.
No packet discontinuity flags or timestamp gaps during signal playback.
Measured missing or repeated source time between matched blocks, excluding
wall time spent silent. Seventeen of 20 skips were about 31 ms, with
the full range about 11–33 ms. Each backward jump coincided with a seek.
Treat boundaries as approximate given the block size and silence gate.

**Decision.** Confirmed output discontinuities under scripted holds.
This does not establish continuous rate changes, speaker latency, export
behavior or the exact result on a real visual cut. Compare the same
signal and holds on a bare media element in the same Electron build
against coordinated playback before choosing a fix. Check both source
continuity and playhead alignment. A smaller clock offset alone could
hide repeated audio. Retain the current correction threshold and require
owner approval for coordination changes. Recheck dense visuals before
accepting a fix.

#### Phase 10 direct and coordinated restarts

December 26. Reused the Phase 9 Windows process capture, test signal,
matching gates and 11 scripted holds per run. Alternated a fresh Audio
element using the editor's source URL with the coordinated timeline, twice.
Direct runs called pause and play with the editor clock idle. A fifth run
changed only direct startup, muting before play and unmuting when its
promise resolved. All active 2 ms blocks matched, with no packet flags
or timestamp gaps during signal playback.

| Path | Forward skips | Approximate skip | Replayed source | Seeks |
| --- | ---: | ---: | ---: | ---: |
| Direct A + B | 22 | 11–13 ms | None | 0 |
| Coordinated A | 10 | 31–33 ms | 256 ms at restart 9 | 1 |
| Coordinated B | 10 | 29–31 ms | 239 ms at restart 8 | 1 |
| Direct with muted startup | 11 | 31–33 ms | None | 0 |

Raw pause/play lost source audio on this machine. Muting during startup
was sufficient to reproduce the larger skips. In the coordinated runs
the reported lead grew from 204 to 267 ms and 182 to 252 ms during
restart. Each crossed the 250 ms correction threshold, sought back to
the playhead and replayed sound. Direct playback had no clock alignment
requirement. Its absence of seeks cannot establish acceptable sync.

**Proposed experiment, approval pending.** Compare a short, bounded
Web Audio test buffer resumed from a retained source position with these
controls. Limit the prototype to the generated bed. Measure missing and
repeated source time, lead against the playhead and sound during holds.
Require no backwards jumps, forward gaps within the 2 ms measurement
resolution, and no accumulating drift before considering dense visuals.
Keep production muting and correction unchanged. Removing the mute risks
early audio while other layers start. Suppressing seeks can conceal drift.
Long media memory cost, multiple layers, explicit seeks and rate changes
need separate review before adoption. No production code changes here.

#### Phase 11 Web Audio scheduling

December 26, isolated Electron harness only. Repeated the Phase 9
process capture twice with the same signal and 11 scripted holds.
Used a separate instance of the actual 30 fps PlayheadClock, without
visuals. Decoded only the fixed 38 s stereo fixture (about 14 MiB of
float PCM). Scheduled each start and stop 128 samples ahead of the
48 kHz interactive AudioContext time. On stop, retained the number of
scheduled source samples and resumed a new buffer source at that offset.

| Run | Scheduled cursor minus playhead at holds | Final difference | Holds with silence |
| --- | ---: | ---: | ---: |
| A | −1 to +14 ms | +5.6 ms | 11/11 |
| B | −4 to +2 ms | −0.6 ms | 9/11 |

**Continuity.** Five fixed 2 ms blocks per run failed the initial match
at signal boundaries. To check them, anchored once at captured onset,
then predicted all subsequent source positions using only the logged
scheduled silent intervals. No realignment at restarts. Every 128-sample
source block through 100 ms before shutdown correlated above 0.86
at its expected position. No evidence of skips or repeats over 2 ms.
No sustained cursor drift in these short trials. Cursor timing excludes
device latency and cannot establish picture sync.

**Hold gate still open.** In scheduled silence only five individual
samples across both runs exceeded 15 PCM units in magnitude, all within
two samples of an edge. Twice in B, roughly 4 ms elapsed between hold
and release without AudioContext time advancing, so no silence was
scheduled. Other short waits produced up to 11 ms of silence for a
4–5 ms wait. Distinguish silence on the scheduled audio timeline from
the time sound actually stops after the clock requests a hold.

**Next review.** Measure hold-to-output latency against a common time
reference and agree how to handle waits shorter than an output update.
Forcing a minimum gap can accumulate lag. Preserve explicit user pause,
mute and seek behavior. Keep the prototype isolated until dense visuals,
long-media memory bounds and multiple layers are evaluated. No changes
to application playback or export.

#### Phase 12 output latency

December 26, two isolated Phase 11 runs. Added three scripted clock
pause/play cycles (150, 500 and 1000 ms requested) after the usual 11
buffering holds. These exercised the prototype directly, without UI
input, pictures or production playback. Mapped renderer performance
time to Electron main high-resolution time with 30 bracketed round
trips before and after playback. Both endpoint bounds overlapped in
each run. Used WASAPI process packet QPC timestamps and sample offsets
for signal edges. This measures process output, excluding speaker and
display latency. No packet flags or timestamp gaps during playback.

| Measurement | Run A | Run B |
| --- | ---: | ---: |
| First signal after start | 84 ms | 79 ms |
| Hold request to silence, 9 gaps each | 77–86 ms | 75–81 ms |
| Explicit pause request to silence, 3 each | 80–84 ms | 76–81 ms |
| Release to sound across actual gaps | 77–86 ms | 78–85 ms |
| Playhead ahead of output, median / P95 | 61 / 82 ms | 81 / 84 ms |
| Final scheduled cursor minus playhead | +19 ms | −0.5 ms |

Sampled the fractional clock every 50 ms, comparing with matched source
position at the same packet time. Excluded 100 ms at each segment edge
(450 and 447 samples). The scheduled cursor alone understated output lag.
Each run had seven mixed edge blocks in the initial 2 ms scan. All
scheduled 128-sample source blocks through 100 ms before shutdown
correlated above 0.86 at expected offsets. No source jump detected.

Four of six roughly 4 ms waits produced no gap. The other two produced
about 11 ms of silence. Every explicit pause produced silence after
the output delay. This does not establish a safe threshold for ignoring
holds. Keep pause, mute, stop and seek authoritative. Avoid forcing
minimum gaps or hard-coding an 80 ms correction from one machine.

#### Phase 13 presentation sync

Original plan. Compare time-marked preview frames at presentation
with matching captured audio on a simple 30 fps fixture, including
pause and restart. Report signed offsets and drift. Provisional target
is P95 absolute difference within one project frame during steady
playback, with separate checks for interruption response and source
continuity. Confirm the target before using it as policy. Defer dense
visuals and production coordination changes until this is understood.

Start with an unadjusted baseline. Record device, sample rate, requested
and observed latency where available, preview resolution and active
compensation. Distinguish measured process output from physical speaker
and display timing. Define positive offset as audio arriving after the
corresponding picture. Compare matching events on a shared time reference.
Report raw results separately from any simulated compensation. Verify
the analysis with known positive and negative offsets. A fixed delay
cannot repair growing drift, skipped samples or repeated audio.
Repeat the baseline after any experimental variation. Keep the
[candidate controls](10-future-features.md#playback-preferences) out of
production pending evidence and a separate impact review.

**December 26 results.** Two unadjusted Windows Electron runs using
the editor preview and clock with the isolated Phase 11 scheduler.
Used one 1280×720 H.264 test pattern (960 frames, 30 fps, PTS from
zero, displayed 447 CSS pixels wide). Matched each source timestamp
to the same position in the Phase 9 signal at 1600 samples per frame.
Used the default output, interactive 48 kHz AudioContext, 10 ms reported
base latency and 47/48 ms reported output latency. No compensation.
Scheduled 500 and 1000 ms pauses after approximately 7.5 and 15 s.

Compared WASAPI process timestamps against the preview video's
requestVideoFrameCallback expectedDisplayTime via Phase 12 clock
alignment. This estimates presentation and excludes physical display
and speaker delays. Rejected setup attempts without preview callbacks.
Both valid runs had 767 callbacks with consecutive frame timestamps and
no missed callback counts. Matched 763 within verified audio coverage,
excluding the shutdown tail. Used 722 steady frames per run outside
250 ms of start, pause, resume and end. Positive values mean audio late.

| Run | Median before pause / after first / after second (ms) | Overall median (ms) | Absolute P95 (ms) |
| --- | --- | ---: | ---: |
| A | 64.4 / 84.1 / 94.4 | 84.2 | 94.6 |
| B | 57.2 / 76.9 / 84.5 | 76.9 | 84.7 |

Both missed the provisional 33.3 ms target. First and last 30-frame
medians within each continuous section differed by at most 0.3 ms.
The change clustered around restarts. At each pause one frame was due
before the matching audio resumed across the pause. Keep these boundary
events separate from running drift. Silence began 72–81 ms after pause
requests. All verified 128-sample blocks correlated above 0.86 with
the expected source. No source jump detected.

**Offline checks only.** Injecting ±100 ms shifted signed medians by
exactly ±100 ms. Subtracting A's initial 64.4 ms median left absolute
P95 of 30.2 and 20.3 ms. This arithmetic does not test live compensation
or resolve the restart shifts. Avoid a fixed device default. Next compare
uninterrupted playback with repeated pause cycles, tracing first video
presentation, readiness and audio scheduling at each release. Determine
whether the shifts accumulate before choosing a coordination change.

#### Phase 14 repeated restarts

December 26. Reused Phase 13's font-free 720p fixture, preview clock,
isolated Web Audio scheduler, process capture and frame matching. Compared
25.5 s uninterrupted with two runs of eight pauses every 2.5 s of playback,
alternating 500 and 1000 ms requests. No compensation. Positive is audio
late relative to estimated display time. Excluded 250 ms around transport
changes as before.

| Run | Steady frames | Segment medians in order (ms) | Absolute P95 (ms) |
| --- | ---: | --- | ---: |
| Control | 751 | 46 | 46.7 |
| A | 634 | 60, 69, 88, 86, 78, 64, 83, 69, 34 | 87.8 |
| B | 632 | 44, 64, 41, 51, 84, 94, 60, 69, 15 | 93.5 |

**Finding.** All three missed the provisional 33.3 ms target. Lag
changed in both directions at restarts. First and last 30-frame medians
within each uninterrupted segment differed by less than 1 ms. No missing
callback counts or video waiting events. Both pause runs had video seeks
while paused near 10 and 20 s and three nonconsecutive source timestamp
steps around those pauses. The control had none. Scheduled audio block
correlations exceeded 0.86 throughout verified coverage.

**Prototype limitation.** On all 16 resumes the test listener scheduled
audio on a transient playing state, stopped it within 0.2 ms when startup
became pending, then scheduled again at video readiness. The first
attempt consumed zero source samples 14 times and 512 samples twice.
In both exceptions the scheduled gap to the second start was zero.
This is not evidence of duplicate audible content or a production bug.
Video playing events arrived 4.2–5.5 ms after resume. The first frame
submitted after playing had an estimated display time 32–89 ms after
resume. Readiness alone cannot establish presentation sync.

**Next comparison, approval pending.** In the isolated harness coalesce
transient notifications before scheduling a single settled start. Keep
stop and cancellation immediate. Verify one start per resume, compare
signed offsets, response time and continuity against the same controls,
and account for pause-time video seeks. Avoid tuning a fixed offset
against these trials. No production changes.

#### Phase 15 single start

December 26. Repeated Phase 14's eight-pause sequence on the same Windows
machine with a fresh control and two isolated Web Audio trials. Only the
trial listener changed. It queued starts to the next microtask, invalidated
stale requests on state changes and rechecked playing, buffering and startup
before scheduling. Stops remained synchronous. No compensation.

| Run | Starts per resume | Median audio lag | Absolute P95 | Resume to process sound |
| --- | ---: | ---: | ---: | ---: |
| Original listener | 2 | 87.2 ms | 99.4 ms | 83–90 ms |
| Single A | 1 | 77.7 ms | 112.2 ms | 81–92 ms |
| Single B | 1 | 60.4 ms | 92.9 ms | 82–94 ms |

**Separate verdicts.** The control detected duplicate scheduling on all
eight resumes. Both trials passed the start count on all 16 resumes.
Verified source blocks correlated above 0.86 with no missing frame
callbacks. All three failed the provisional 33.3 ms sync target. Response
times overlap and cannot establish a latency improvement. Removing the
duplicate attempt alone does not fix synchronization.

**Measurement correction.** Exclude the entire paused interval as well
as 250 ms around transport changes. The old window included a paused
seek frame in B about 274 ms after pause six. The seek completed at
276 ms. Retain this as a pause-response observation. Reanalysis gave
633 steady frames per run and unchanged P95 verdicts. Check transport
state explicitly in future tests and report pause outliers separately.

**Unresolved.** No controlled device comparison demonstrates a hardware
limit. Keep the failure open. Next separate audio output delay from
video presentation timing on a common clock, including pause-time
seeks and the first newly submitted frame after each restart. Keep
production changes, calibration and promotion deferred.

### Preparation and replay plan

**December 27 local progress.** Step 1 remains open. The latest client
logs lacked transition timing evidence. Step 2 extracted grouping and
selection into [previewPreparation.ts](../apps/client/src/previewPreparation.ts).
A component check passed before and after extraction for tied endings
on rewind, disposal on a distant jump and the inclusive five-second horizon.
The shared clock, preparation flags and resource limits are unchanged.

Step 3 started with a failing unmount check. During a pending audio start
the old cleanup read an already-cleared React ref and missed the pause.
The fix retains the mounted element for teardown. The test checks pause,
source removal, reload, release of pending startup and late rejection.
This is simulated lifecycle evidence. It does not establish a memory
leak or explain noise on a continuously mounted audio track.

[Preview players](../apps/client/src/previewPlayers.ts) now plans slot
reuse, eviction, layer order and the retention window from the previous
committed assignments. Owning layers share teardown. Existing limits
and conservative versus expanded preparation behavior remain unchanged.
The rapid-jump checks passed before and after extraction. In the paused
fixture eight cycles of five seeks each returned to zero attached players
in the distant gap, with detached sources cleared. On a reused player,
an older rejection and completion left the newest start pending until
it resolved and the clock advanced. An evicted preloader's readiness
and error events could not release a new wait. Preview and timeline
passed 186 focused tests, client typecheck and targeted lint.

**December 27 Electron check.** Used an isolated copy of the synthetic
Audio-Cuts-check project with conservative preparation enabled. Repeated
paused seeks to frames 20, 55, 21, 2230 and 0 ten times, sampling after
160 ms per seek. Each cycle had 4, 4, 4, 4 and 3 attached preview videos
respectively and one audio element throughout. At frame 0 after cycles
2, 6 and 10, debugger collection yielded 779 listeners and 1759 DOM nodes
each time. Renderer working set rose from 210 to 214 to 218 MiB and was
218 MiB after three seconds idle. This short check cannot establish
long-term memory stability or GPU decoder usage.

Frames 20, 55 and 21 were still buffering at the rapid samples. In a
second run, waited for the clock to clear buffering before moving on.
All 15 seeks settled while paused. At frame 55 the first clear reading
was 598–618 ms after seek over three cycles (160 ms initial wait, then
20 ms polling). This measures readiness on one fixture. It does not
establish the cause of transition noise. See the
[paused seek comparison](#paused-seek-comparison).

**Goal.** Keep continuous audio clean across short, overlapping visuals.
Make starting, moving the playhead and replaying a cut responsive. Preserve
the shared clock, exact paused frames and genuine buffering safeguards.
Use the [ownership audit](25-system-ownership.md#preview-preparation-and-player-lifetime).
No playback default has changed.

If reopened after tester feedback, use the following investigation order.

1. **Isolate one noisy cut.** Use the same short passage and starting
   position with the candidate off and on. On a disposable copy, play
   the continuous audio alone, then add the pictures with only their
   embedded audio muted. Check cold play and immediate replay. Correlate any audible tick
   with player pause, wait, seek, source change and overlapping audio.
   Compare the same export only if needed. Record the first timestamp and
   what actually changed. A clean synthetic sample cannot close this report.
   If the cut is unavailable, leave it open and proceed with characterization.
2. **First code change, behavior preserved.** Reuse existing Preview tests.
   Cover the missing cases for upcoming selection and tied endings during
   a near rewind and a far jump. Extract only the selection rules into a
   pure function with deterministic ordering. Keep the same selected clips,
   player counts, deadlines, experiment flags and fallback behavior.
   Leave DOM ownership, audio and clock math in place.
3. **Player lifetime.** Consolidate slot reuse and retirement behind one
   project-scoped policy. Verify rapid seeks, invalidation, stale completions,
   error recovery and project close before increasing retained work.
   Repeated review must converge to bounded player and listener counts.
4. **Preparation improvements, separate decision.** Compare preparation
   while paused and rolling lookahead during playback. Prioritize the
   requested frame and active audio, then incoming and outgoing frames
   by deadline, then valid recent content. Evaluate expensive overlapping
   layers and three simultaneous endings. Never wait for the entire
   lookahead window. Compare time to first picture, sound, visible stalls
   and player cost with the current candidate before selecting defaults.
5. **Seek intent, separate decision.** Proposed behavior keeps paused
   seeks paused. During playback, prioritize the newest scrub position
   and resume once after release when required media is ready. A later
   Pause, cancellation or project switch cancels pending resume. Play
   during preparation requests one start. Check rapid jumps, lost pointer
   capture, repeated short rewinds and a real readiness failure.

**Acceptance and stopping rule.** After each user-visible change replay
the same passage. Listen for clicks, skips and repeats. Check for stale
pictures, frozen cuts and unwanted resume. Record any regressions separately.
If the problem is resolved without a regression, stop expanding the fix.
Keep unresolved correctness failures visible. Reopen broader synchronization
work only for a reproducible issue that preparation cannot explain.

#### Paused seek comparison

December 27. Used the same isolated project and paused sequence
20 → 55 → 21 → 2230 → 0 at 30 fps. At frame 55 measured seek request
to clock release from state events, separately from polling and actual
display time. Three passes per mode gave 258–279 ms with experiments
off and 608–619 ms with conservative preparation. Audio sought to
1.833 s in 5–9 ms. Visible videos sought to 4.500 and 4.833 s.

In a second run kept conservative preparation on at all other frames.
A temporary test transform varied only the speculative targets selected
at paused frame 55. Ran the rows below in descending order of player
count, then reversed the order. Verified the seek targets, player counts,
transport state and absence of media errors.

| Extra work at frame 55 | Attached videos | Clock release in ms |
| --- | ---: | ---: |
| Both | 4 | 616, 609 |
| Final frame at 4.633 s | 3 | 452, 450 |
| Upcoming clip at 7.833 s | 3 | 462, 463 |
| Neither | 2 | 297, 297 |

In all 14 observations the clock released within 1 ms of the last
visible seek completing. Each extra seek slowed the required work.
The measurements do not isolate a particular CPU, GPU or storage limit.
The synthetic H.264 source has keyframes at 0 and 8.333 s. Results may
differ with other media. This paused test cannot explain audible noise
during playback.

**Trial design.** On paused jumps, defer new
speculative seeks while required picture seeks settle. Keep valid prepared
players available, discard outdated requests and restart useful work for
the newest position. Avoid fixed delays. Compare frame 55 and replay
from frame 55 into the overlay ending at 60. Check immediate Play,
settled Play, rapid reversals, explicit Pause, failure and cleanup.
Measure first picture, preparation completion and audible continuity
separately. Keep the existing player budget and running playback policy.

#### Paused priority trial

December 27, local. Only standalone conservative preparation defers new
upcoming and final-frame work during a paused clock hold. Existing state
notifications retry current assignments when the hold clears. No timer,
new clock hold, forced startup delay or changes to resource limits.
Pressing Play restores the existing running policy immediately.

Two component checks reproduced early speculative work before the fix.
They now cover paused readiness and immediate Play. A third checks that
switching destinations discards obsolete work and leaves playback paused.
189 focused Preview and timeline tests, client typecheck and targeted lint passed.

Repeated the isolated Electron sequence above, allowing an extra 850 ms
after frame 55 readiness to observe both hidden seeks. With experiments
off the three clock releases took 283–291 ms. With conservative preparation
on they took 283–299 ms, previously 608–619 ms. Both hidden seeks began
after release and the last completed 704–710 ms after the request.
This measures clock readiness, not the time the monitor showed a frame.

**Playback check.** From frame 20, seek to 55 and play through 70,
crossing the ending at 60. Both runs with Play requested after 1200 ms
started audio in 15–18 ms with no audio pause events. Immediate Play
started audio in 611–627 ms. In one of two immediate runs the visible
base player entered waiting just after startup and audio paused for
about 10 ms. All four reached frame 70. These are element events.
No listening verdict or link to the owner's noise follows from them.

#### Bounded startup trial

December 27, standalone conservative mode only. On Play, check the nearest
upcoming clip start or prepared final frame within 250 ms at playback speed.
Wait for tied players together, up to 300 ms from Play. Ready players add
no delay. Failed optional players fall back to ordinary playback. Pause,
position changes and disabling the experiment cancel the optional hold.
Required media can still take longer. No extra players or mid-play checks.

Electron on a copy of Audio-Cuts-check, seeking from 20 to 55 and playing
through 70 twice per condition. Audio playing events after Play arrived in
550–554 ms immediately after seeking, 177–194 ms with a 350 ms head start,
and 14–18 ms with 1200 ms preparation. All six crossed frame 60 without
an audio pause event. One immediate run briefly reentered buffering after
audio started. In both immediate runs required video outlasted the optional
timer. These traces cannot establish an audible improvement or a causal
fix. Repeat the original noisy cut by ear before considering promotion.

#### Audio across cuts manual acceptance

**December 27 startup retest — partial pass.** The owner heard improvement
but still noticed brief apparent speedups. Whether these coincide with the
same cuts on replay is unknown. Check audio rate, signed position jumps,
mute and buffering events around one occurrence before changing timing.
The sample's lack of pause events cannot rule out these other effects.

**Owner result, December 26 — partial pass.** On the original project,
the default still audibly changed the continuous audio at visual cuts.
Conservative preparation sounded noticeably smoother and transitions
looked good. Brief noise or clutter remained. A micro-pause is one
hypothesis. Embedded audio status, the exact failing timestamp and
the cause are unconfirmed. The owner has already compared the two modes.
Keep the following kit for repeatable checks.

December 26. Local, Git-ignored kit in `sample-projects/Audio-Cuts-check`.
Open `Listen.html` in a browser. Compare both 17-second preview recordings
at low volume, then reveal settings and play the export. Open the adjacent
`Project` folder in the editor for live testing. Keep the kit together.
It uses one two-minute tone with four ticks per second and two overlapping
silent visual tracks with 112 clips lasting 0.5–5 seconds.

1. In a development build enable Settings → Developer → Show developer
   tools. Open Developer tools in the status bar → Experiments. Keep
   other experiments off. Play from zero with **Conservative final-frame
   candidate** off, then on. Pause before toggling.
2. Repeat on a copy of the original edit from the same point. Listen for
   skips, repeats and changes of pace. Watch the cuts for freezing or
   incorrect pictures. Pause, seek back and resume. Turn the option off
   when done.
3. Record which version sounded better, whether the original problem
   remains and the first timestamp of any regression. If both are fine,
   retain the evidence and stop. If only the candidate works, review a
   scoped default and resource cost. If neither works, isolate the first
   failing cut on that footage. An export issue warrants separate review.

**Measured baseline.** Same development shell with Preview, playback and
clock sources substituted from Git for the historical comparisons.
`d56d7f7` predates the ready-cut change. It is a reference point, with
no confirmation that it was the owner's last satisfactory build.
Used real editor media playback without the Web Audio prototype. One
run each through 17.5 seconds of source audio. Counted process-output
gaps over 5 ms below 3.5% of peak on the steady synthetic signal.

| Playback sources | Audio pauses | Seeks | Detected gaps |
| --- | ---: | ---: | ---: |
| Earlier d56d7f7 | 30 | 2 | 18 |
| Committed b418ba8 | 14 | 1 | 14 |
| Working tree, default | 14 | 1 | 14 |
| Working tree, conservative | 0 | 0 | 0 |

The candidate repeated with zero pauses, seeks or detected gaps through
35 seconds. Default gaps measured about 20–221 ms. These small runs show
the symptom predates the local changes. They cannot rank builds under
all workloads. The editor's separate 17-second H.264/AAC export of the
opening sequence matched the source audio across all 1700 consecutive
10 ms blocks (minimum normalized correlation 0.993). This verifies the
sample only. The real project and visual quality still need acceptance.
No default, saved project format or playback architecture changes.

#### Phase 16 presentation timing

December 26. Repeated the uninterrupted control and two eight-pause
sequences with the Phase 15 single-start prototype. At active clock
ticks sampled fractional position, video currentTime, Web Audio render
position and getOutputTimestamp. For each uninterrupted section compared
median wall time minus source time on the Phase 12 reference. Positive
delay means later than the playhead. Excluded paused intervals and
250 ms around transport changes. Used process loopback and expected
frame display time, without device calibration or physical sensors.

| Run | Steady frames | Audio output vs playhead (ms) | Picture vs playhead (ms) | Absolute A/V P95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| Control | 750 | +75.8 | +22.0 | 54.2 |
| A | 632 | +71.3 to +94.4 | −21.8 to +26.9 | 113.6 |
| B | 634 | +70.6 to +81.7 | −16.4 to +31.5 | 88.5 |

The middle columns give ranges of section medians. The final column
uses individual matched frames. All missed the provisional 33.3 ms gate.
No missed callback counts or media waiting events. Verified source
blocks correlated above 0.86. One settled audio start per resume.

**Baseline delay.** Process audio followed the Web Audio render cursor
by 76.2 ms in the control, 78.4–79.0 ms in A and 69.8–70.1 ms in B.
The browser output timestamp estimate preceded measured output by
about 18–27 ms. Neither is a portable device constant.

**Restart variation.** On all 16 resumes the video element advanced
4.0–5.9 ms while the playhead was stationary before the playing event.
First newly submitted frames were expected on screen 32–88 ms after
resume. The largest changes were on the picture side. At B's last
restart the picture went from 16.4 ms early to 31.5 ms late while
audio stayed 72.2 ms late. The A/V gap fell from 88.5 to 40.7 ms.

Four pauses exceeded the half-frame paused tolerance in playback.ts
(19.6–21.0 ms ahead at 30 fps). Video sought back to the playhead,
finishing 19–224 ms after pause. These seeks coincided with both increases
and decreases in the gap. Preserve paused precision. The traces do not
establish that seeking alone causes the variation or that hardware limits
explain it.

**Next decision.** Compare the current readiness-based start with a
shared presentation schedule in isolation. Account for media already
advancing during startup, test both seek and no-seek resumes, and keep
explicit stops and cancellation immediate. Check baseline and restart
variation separately against the same continuity and response gates.
No fixed offsets, production changes or hardware classification approved.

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
