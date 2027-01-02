# 9. Milestones

[Back to index](./README.md)

Each milestone should leave the app in a working state.

## Current handoff

**Alpha.2 source candidate · unpublished.** PR #18 merged at `f5316d8`. Review [Getting started](../GETTING_STARTED.md), Settings → Storage and Service details before the next release. Existing projects are never migrated. The published alpha.1 archive still uses the original location. Run the [onboarding checks](28-release-review.md#onboarding-regression-checks) against the next candidate before distribution.

**January 2, 2027 · Published [v0.2.0-alpha.1](https://github.com/tombeng027/video-editor-prototype/releases/tag/v0.2.0-alpha.1).** The source-only prerelease points
to `2211e32`. Both public archive formats passed [verification](28-release-review.md#evidence-log).
Collect voluntary feedback. Next engineering topic is the
[long-term FFmpeg assessment](10-future-features.md#ffmpeg-strategy-after-release-readiness).
Windows binary distribution remains on hold.

**January 2, 2027 · Version decision.** Target `0.2.0-alpha.1` for the
first Windows source preview. The minor increment recognizes the editing
and delivery capabilities added since the internal baseline. See the
[version log](23-patch-notes.md) for milestones and release status.
No saved-project format change, release tag or publication is implied.

**January 2, 2027 · Public feedback decision.** Prepare the
[source preview](14-content-and-marketing.md#source-preview-and-demo-plan)
to invite voluntary feedback. This supersedes the earlier suggestion to
recruit independent testers before launch. Keep the Windows binary hold
separate. No release tag or upload is authorized by this planning decision.

**January 2, 2027 · Owner acceptance.** Current editing experience accepted
with room for polish. [D31](28-release-review.md#evidence-log) updates the
audio report to static near cuts, with no confirmed speed change. Prepare
[real-project feedback](14-content-and-marketing.md#first-real-project-feedback-round)
while completing the applicable release checks. No further playback tuning
without new evidence.

**January 2, 2027 · Consolidated acceptance.** PR #15 merged at
`7bf44d4`. See [D26–30](28-release-review.md#evidence-log) and the
[manual scenarios](28-release-review.md#consolidated-user-acceptance).
Source and staged tests do not certify a Windows ZIP. The first engineering
priority after readiness is the [long-term FFmpeg plan](10-future-features.md#ffmpeg-strategy-after-release-readiness).

**January 2, 2027 · Review workflow.** Route updates through the
[documentation map](README.md#where-to-read-and-update). At the next major
checkpoint use the [critical review](16-review-plan-and-system-status.md#critical-checkpoint-review)
and revisit the [January decisions](16-review-plan-and-system-status.md#what-would-change-our-january-2-recommendations).

**January 2, 2027 · Checkpoint review.** [Project assessment](16-review-plan-and-system-status.md#project-health-snapshot--2027-01-02)
and [release decisions](28-release-review.md#january-2-review) cover main
`ec86f5c` plus the local documentation and screenshot. Include the screenshot
in the PR and exclude the personal test preset. No package or tag approved.
The next source check is an independent install, edit, restart and export
from a fresh extraction with projects stored outside the app folder.

**January 1, 2027 · Post-merge preflight.** PRs #13 and #14 are merged.
Main `ec86f5c` passed CI and isolated production launch, edit/reopen and
basic MP4 checks. See [D14–D18 and remaining gates](28-release-review.md#preflight-decisions).
Keep the January 2 review and January 3 local candidate target separate.
Recorder stays development-only. Packaging and public distribution have
not been approved.

**January 1, 2027 · Launcher fixed and PR #13 merged.**
[PR #13](https://github.com/tombeng027/video-editor-prototype/pull/13)
merged into main at `c69e47f` with the playback deadline fix and close-during-startup
guard. All three [CI checks](https://github.com/tombeng027/video-editor-prototype/actions/runs/53047242186)
passed at `e68a810`. Retain the [combined Motion acceptance](13-run-and-manual-testing.md#motion-controls-acceptance) for candidate verification.
The separate `feat/editor-stabilization` checkpoint targets Export,
Settings, Help, development diagnostics and release documentation.
372 focused checks, client typecheck and changed client lint passed locally.
Keep the local sample preset out of version control.

**January 1, 2027 · Development Recorder event coverage.**
Selection, animation requests and results, completed scrubs, transport,
media start/wait outcomes, timeout snapshots and retry are wired locally.
[Evidence D9](28-release-review.md#evidence-log) records 351 focused
checks. Basic owner capture accepted (D10). The [muted comparison](27-developer-tools.md#january-1-playback-comparison)
showed audio pauses in both conditions (D11). Keep listening, input response,
resource use and package verification open for the January 2 review.
Keep the Recorder development-only through the scope cutoff unless the
remaining privacy, performance and package checks are met. Leave the
January 2 review and January 3 candidate decisions separate.

**December 31, 2026 · Recorder controls in source development builds.**
Manual markers, elapsed time, stop, review, copy and discard are available.
[Evidence D8](28-release-review.md#evidence-log) covers focused checks.
[Manual acceptance](13-run-and-manual-testing.md#diagnostic-recorder-acceptance)
is pending. Next connect clip selection, animation outcomes and preview
events under the existing [scope](27-developer-tools.md#candidate-scope).
Keep production access disabled pending privacy and playback checks.

**December 31, 2026 · Diagnostic Recorder session core.**
[Slice 1](27-developer-tools.md#candidate-scope) is implemented locally.
24 focused recorder and Help checks passed (release evidence D7).
Next add source-only dock controls, visible status and project lifecycle
handling. Recording is not yet connected to the editor or packaged build.
Shared workflow ideas are parked in the [review record](28-release-review.md#shared-toolkit-candidates).

**December 31, 2026 · Help accuracy pass.**
48 guides now include searchable crop and undo/redo instructions. Updated
subtitle delivery, regular versus experimental effects, theme and audio guidance.
[Release evidence D6](28-release-review.md#evidence-log) records 218 focused
checks and the outstanding candidate acceptance. L10 remains partial.

**December 31, 2026 · Offline Help implemented locally.**
How to use now has 46 task guides across nine categories, search and
illustrated steps. Animation catalog offers nine on-demand Ube Pao
examples. Error lookup and recovery remain available offline.
217 focused Help, modal, palette and animation checks passed, along with
client typecheck, focused lint and build (existing bundle warning).
Isolated Electron checks found no horizontal panel overflow across six
tabs at 390×660, 610×450 and 1200×760. [Manual acceptance](13-run-and-manual-testing.md#help-acceptance)
and packaged verification remain open. Next planned work is the bounded
Diagnostic Recorder. Defer contextual Help links.

**December 31, 2026 · Settings polish implemented locally.**
The owner accepted the Export layout and confirmed the existing burn-in
scope. Keep independent video controls for all Text tracks in the backlog.
Settings preserves custom dimensions across section changes until the
dialog closes. Unsaved custom sizes are flagged. Existing defaults and
profile storage are unchanged. Help and Settings use the same Developer
tools switch. See [Settings acceptance](13-run-and-manual-testing.md#settings-acceptance).

159 modal, Help and hint checks passed. A second pass covered desktop
window state, appearance, theme palette and Help (39 checks including
repeated Help coverage). Typecheck, focused lint and build passed with
the existing bundle warning. All sections fit isolated Electron windows
at 390×660, 610×450 and 1200×760 using a simulated desktop preference
bridge. Actual relaunch and packaged acceptance remain separate.

**December 31, 2026 · Export Manager implemented locally.**
The [client manager](25-system-ownership.md#export) separates review,
submission and recovery from presentation. Export now separates selected
files, submitted settings and next choices. A recovered job without a
review cannot confirm its file choices from encoder settings alone.
No engine, format, project or render changes. The lifecycle phase is
available to future diagnostics. No recorder or telemetry is running.

Local verification passed 217 focused tests in eight files, client
typecheck, changed-file lint and client build (existing bundle size warning).
The isolated Electron delivery smoke verified synthetic MP4 and SRT
outputs, worker loss and cancellation. Separate Electron layout checks
with fixture responses at 1200×760, 860×605 and 390×660 found no horizontal
overflow and visible actions. Complete the [editor walkthrough](13-run-and-manual-testing.md#export-manager-acceptance)
before candidate sign-off. The packaged app remains unverified.


**December 30, 2026 · Playback checkpoint closed locally.** The owner
confirmed Zoom, Fade and diagonal Slide through the clip end. Commit
`3c56aaa` includes the fix and safe diagnostics. Draft PR #13 still
points to `b956e6a` at this review. Include the fix in any candidate.
Keep the personal .ubeanim sample out of Git.

### January 3 Windows candidate

Track checks, findings and decisions in the [release review record](28-release-review.md).

**December 30 through January 1** — fix confirmed high-impact issues,
update docs and pursue the four bounded improvements below. Stop expanding
scope at the end of January 1. On **January 2, 2027** run the
[full app, project and release review](21-public-test-release-plan.md#january-2027-readiness-review).
Reserve **January 3** for the exact Windows build and retests.
Separate local acceptance from public distribution.

#### Evidence and blockers

- **Local candidate:** no confirmed current showstopper found in this
  focused pass. Still verify launch, project save/reopen, remaining
  [Motion acceptance](13-run-and-manual-testing.md#motion-controls-acceptance),
  short MP4 playback and caption delivery on the actual candidate.
  Record the revision, build and results. The previous ZIP predates the fix.
- **Export:** the local follow-up store contains one historical
  EXPORT_FAILED group, five occurrences on November 19. Preserve the
  December 2 deferral unless a new occurrence supplies fresh evidence.
  On recurrence capture the build, settings, stage and diagnostic ID.
- **Playback:** track the updated report of brief static near visual cuts (D31).
  Escalate a repeatable interruption or export mismatch. Do not reopen
  broad playback tuning on the strength of the resolved timeout.
- **Distribution hold:** [R3 inventory](22-third-party-inventory.md)
  remains open, including FFmpeg/Electron and fresh package notices.
  Check [branding](../TRADEMARK.md) and asset permissions separately.
- **Focused checks:** 255 tests across client preview, Help, export
  settings/status and engine export passed. One filtered modal test
  passed. These checks do not certify the packaged app.

#### Candidate improvements in priority order

1. **Export.** Start with the existing delivery and readiness review.
   Make the planned MP4, burn-in and combined/per-track SRT choices clear
   together, including subtitle-only output. Remove stale Dialogue wording
   where the UI now uses Text. Verify the summary against actual files,
   cancellation and recovery. Preserve rendering and overwrite rules.
2. **Settings.** Review Media, Timeline, Appearance and Developer for
   consistent labels, profile scope and discoverability. Verify keyboard
   navigation and compact layout, relaunch persistence and that the
   developer switch stays in sync with Help. Avoid preference migrations.
3. **Help.** Align Motion Lab, export and recovery instructions with the
   visible controls. Include the safe timeout-copy path and distinguish
   development-only controls. A tester should reach the relevant guide
   from an error and return without losing the edit.
4. **[Diagnostic Recorder](27-developer-tools.md#candidate-scope).**
   Begin with the event contract while reviewing the other surfaces.
   Target a small opt-in session covering a property change through
   playback and recovery. Include it for packaged testers only after
   privacy, responsiveness and build checks. If it misses the cutoff,
   retain the accepted timeout snapshot and existing reporting tools.

Project loss, inability to launch or reopen, blocked editing, repeatable
playback failure and wrong or failed output supersede optional polish.
For each change record user impact, reproduction, risk, verification
and remaining limitations. Defer broad redesigns and unverified features.

### Earlier checkpoints

**December 30 · False preview timeout fixed locally and accepted.**
Slide, Zoom and Fade intermittently stopped near the clip end. The video
snapshot showed no pending operation while the timeline advanced 585 → 735.
A queued waiting event can recover synchronously during clock.hold. The
outer handler then started a stale five-second timer. Preserve the recovered
state and require an outstanding wait or play request for the deadline.
No clock or timeout length changes. Copy error details before retry if it recurs.

A simulated regression reproduced those frames before the fix, then advanced
past 735 and verified a subsequent genuine stall still times out. 159 preview
and Help tests, client typecheck, focused lint and client build passed.
An isolated Electron Preview using the saved test project and real media
advanced beyond the cropped clip on Zoom, Fade, Slide, Pop and Bounce with
Pop exit. The waiting event was injected after readiness, not observed
naturally. The owner subsequently confirmed normal playback on all three
previously failing cases.

**December 30 · [Motion controls checkpoint](26-motion-lab.md#shared-motion-controls).**
Pop, eight-way Slide with distance, Fade opacity and easing are ready in
Properties and Motion Lab. Saved designs, clip snapshots and portable files
carry settings through retiming. Supersedes the individual checks below.
Local typecheck, lint, all 1,643 tests across 94 files and both client
and desktop builds passed. Vite flagged the main bundle size.
Use [one combined acceptance pass](13-run-and-manual-testing.md#motion-controls-acceptance)
after a full relaunch. Keep advanced motion and keyframes deferred.

**December 30 · [Configurable Pop](26-motion-lab.md#regular-pop).**
Independent entrance and exit overshoot controls are ready for manual
review. Restart before testing a cropped clip at 20% in and 0% out.
Focused tests covered the sample curve, compatibility, save/reopen,
Undo/Redo and decoded export. Next consider unifying Slide direction
choices before introducing adjustable travel distance.

**December 30 · [Configurable Zoom](26-motion-lab.md#configurable-zoom).**
Regular Zoom in and Zoom out each have an independent scale control.
One choice per direction. Older fixed effects keep their prior values.
Restart the app before testing. Editor, engine, save/reopen, Undo/Redo
and decoded export checks passed. Owner accepted the Zoom controls.

**December 30 · [Regular preset geometry](26-motion-lab.md#regular-preset-geometry).**
Corrected Slide, Rise, Drop and Zoom in preview and export. Restart the
app to load both changes. Check an off-center zoom with a slide exit
and a cropped Zoom preset. Existing projects can render differently.
No saved data migration. Manual acceptance pending.

**December 30 · [Animation compatibility](24-product-polish.md#editor-and-engine-compatibility).**
Regular animation Apply checks preset IDs and versions from engine health.
Relaunch the desktop app once to load the reporting engine. Older sessions
can show a nonblocking warning. No automatic restart or resubmission.

**December 30 · [Error notice actions](18-error-catalog-and-recovery.md#copying-and-help).**
Owner confirmed cropped Bounce in and Pop out worked after restarting.
The previously running session rejected the command before applying it.
A stale engine is consistent with this evidence. See the polish backlog
for startup compatibility checks. Shared error notices now support safe
copy and contextual Help. Windows clipboard use remains a manual check.

**December 30 · [Regular Pop](26-motion-lab.md#regular-pop) and [Bounce](26-motion-lab.md#regular-bounce).**
Properties now saves Pop in, Pop out and adjustable Bounce. Focused
checks cover cropped FFmpeg output, project reopen, undo and redo.
Owner confirmed the combined cropped edit after restart.
The developer trials remain available for comparison.

**December 30 · [Selected clip motion review](26-motion-lab.md#selected-clip-motion-review).**
Owner accepted the selected-clip Pop and Bounce preview. The trial remains
temporary. Owner approved regular clip integration starting with Pop.

**December 29 · [ML-F4 Bounce prototype](26-motion-lab.md#ml-f4-bounce-prototype).**
Developer tools → Experiments → Open Bounce sample. Review the entrance
at the default 20% height and compare the two rebounds. No exit, clip
application, library entry or project changes. Pop shares the controls.

**December 29 · [ML-F3 Pop prototype](26-motion-lab.md#ml-f3-pop-prototype).**
Developer tools → Experiments → Open Pop sample previews adjustable scale
overshoot with a reversed exit. The owner accepted the sample motion.
Clip application and saved preset changes remain pending.

**December 29 · [ML-F2 reusable motion operations](26-motion-lab.md#ml-f2-reusable-motion-operations).**
The existing ten presets now use shared travel, scale and opacity operations.
Regional export distinguishes canvas edges from ordinary displacement.
Focused preview and real FFmpeg checks passed. No new controls, timing or
format changes. ML-F3 exercises scale overshoot.

**December 29 · Editing hints.** Settings → Appearance → Show tooltips
defaults to on and persists locally. One [tooltip manager](25-system-ownership.md#ownership-map)
shows solid text on a 92% opaque background after one second of hover
or immediately on keyboard focus. New controls use data-hint for brief
hover and keyboard guidance. Use TooltipButton for actions that need
focusable disabled reasons. Keep filenames, accessible labels and important
status feedback independent. See the [manual checks](13-run-and-manual-testing.md#editing-hints).


**December 29 · [ML-F1 preset catalog](26-motion-lab.md#ml-f1-preset-catalog).**
The owner accepted the ML-E3 preview. Timeline Split guidance now lives in
Help. Clip validation and preset imports use the same registered effects
as playback. ML-F2 builds on those definitions.


**December 29 · [ML-E3 preview](26-motion-lab.md#ml-e3-and-later).**
The owner accepted ML-E2 on the original clip. Motion Lab now defaults
to a built-in scene. Import review shares its sample playback controls.
Properties can preview a timed custom entrance or exit on the timeline
before Apply. The [manual flow](13-run-and-manual-testing.md#motion-lab)
remains available for regression checks. No timing defaults or storage changes.

**December 29 · [ML-D stage 4](26-motion-lab.md#portable-preset-proposal).**
The owner verified the desktop review. Add to library now appends a new
design after confirmation. Open design is optional. Focused tests cover
recovery, duplicate submits and transfers between isolated libraries.
Desktop checks used a simulated picker. Next verify a real import, reopen
and re-export using the [manual steps](13-run-and-manual-testing.md).

**December 29 · Windows quick-start shutdown.** Save drafts and close the
main window to end the desktop, engine and launcher-owned Vite session.
The next launch can recover the previous client if cleanup is still pending.
Keep `stop-app.ps1` for recovery and explicit Ollama shutdown. See the
[launcher checks](13-run-and-manual-testing.md#launcher-regression-checks).

**December 29 · [Saved Shake and Tint](26-motion-lab.md#complementary-effects-review) in local acceptance.**
Motion Lab saves phase effects. Properties applies a copy and the timeline
and FFmpeg render it. Older builds may reject effect-bearing libraries
or projects. Test on a copy and avoid reopening with an older build.
See [manual checks](13-run-and-manual-testing.md#motion-lab).

**December 29 · [Motion Lab workspace](26-motion-lab.md) in local review.**
Option B uses the existing dialog lifecycle. Check the [manual gates](13-run-and-manual-testing.md#motion-lab)
before expanding the library. Project timing and export are unchanged.
Properties and regional preview now share snapshot conversion. Portable file actions still need
the ML-D contract and failure tests.

**December 29 · Motion Lab implemented locally on fix/animation-design-guidance.**
Animation creator is now Motion Lab. Custom animations loads saved designs
when open, including on return from Motion Lab. Refresh preserves draft
timing and the current project snapshot. Stale requests are ignored and a
failed read offers retry. Apply animations and Undo remain explicit.
No schema, timing or export changes. The five focused suites passed (210
tests), followed by a passing 37-test Properties rerun with one additional
late-response case. Desktop theme checks, lint, client typecheck and build
passed. [Portable presets](10-future-features.md#portable-animation-presets)
remain future work.

**After PR #12 · Animation design workflow review.**
PR #12 merged at `4058be2` with launcher, JavaScript and vision checks passing.
The creator and library now explain how to apply a saved design from
Properties. Saving alone leaves clips unchanged. The checkerboard message
describes only the preview overlay. The existing snapshot and export paths
remain unchanged. Creator, clip properties and regional preview tests
passed (60), along with focused lint and client typecheck.

The manual Load saved designs step motivated the December 29 changes.

**December 28 · Local stabilization checkpoint after PR #11.**
The owner accepted the Ube Studio appearance rollout and Animation creator
styling. Theme controls are available in regular launches. Earlier review-only
instructions are historical. The checkpoint includes playback preparation,
media drop and deletion safeguards, the adaptive workspace and Windows startup.
Workspace typecheck and lint passed. All 1,423 tests passed across 84 files.
Client and desktop builds passed with the existing client bundle-size warning.
The [brief preview speedups](10-future-features.md#brief-preview-speedups)
remain deferred for tester feedback. Review the roadmap before starting
new feature work. No push or PR is part of this local checkpoint.

**December 28 · Animation creator theme follow-up implemented locally.**
The creator inherits the active theme and accent. The [desktop checks](24-product-polish.md#theme-rollout-and-gates)
passed with a selected still at desktop and portrait widths. Region 2
stayed selected and sampled picture pixels matched across themes.
35 focused tests, lint, typecheck and build passed. No animation logic,
design persistence or project format changes.

**December 28 - [B3.5f](24-product-polish.md#theme-rollout-and-gates) enabled locally.**
Normal startup exposes Settings > Appearance alongside window sizing.
The 36-case standard-mode Electron matrix, 168 tests, typecheck and build
passed. A separate desktop restart with an isolated profile restored Light
and the Windows frame color. The existing bundle warning remains.
[Visual checks with personal footage](13-run-and-manual-testing.md#theme-review)
remain open. Earlier review-only instructions below are historical.

**December 28 · [B3.5e timeline states](24-product-polish.md#theme-rollout-and-gates) implemented locally.**
Muted audio and hidden Text retain label and selection contrast. The
locked audio lane keeps its stripes. Locked Text stays selectable without
offering trim handles. All 36 theme combinations and 62 focused tests
passed, along with client typecheck, lint and build.

**December 28 · [B3.5d preview and playback controls](24-product-polish.md#theme-rollout-and-gates) implemented locally.**
Speed fits beside Add track at 600 × 740 in the desktop fixture. Scroll
for Follow playhead and timeline zoom. The 36-case matrix, focused lint
and 187 tests passed. Theme selection
remains in review mode through acceptance.

**December 28 · [B3.5c header and panels](24-product-polish.md#theme-rollout-and-gates) implemented locally.**
Normal launches retain Dark and Purple. The isolated theme matrix and
231 focused tests passed. A separate Windows smoke check observed the real
overlay calls switching Dark to Light and back and ignoring invalid input.
The clipped Speed label at 600 × 740 was addressed in B3.5d.

**December 28 · [B3.5b preferences](24-product-polish.md#theme-rollout-and-gates) implemented in isolated review.**
Settings > Appearance has Dark, Light, Follow system, six accents and reset
in the theme-review client. Normal launches still use Dark and Purple.
154 focused tests, client typecheck, focused lint, build and the isolated
desktop checks passed. The desktop check covers reload in one profile,
not a full desktop restart. Retain B3.4 checks.

**December 28 · B3.5a implemented locally.** [Theme rollout and gates](24-product-polish.md#theme-rollout-and-gates)
now use the live client styles. Ube Dark with Purple applies before React
mounts. Shared controls, preview surround and timeline state colors use the
approved palette. Offline clips keep their warning and selection together.
184 focused tests, client typecheck, focused lint, build and 36 isolated
Electron combinations passed. Check native controls and real footage during
the remaining passes. Keep the picker hidden until remaining surfaces are ready.

**December 28 · [B3.4 New project](24-product-polish.md#ube-studio-visual-pass) implemented locally.**
Canvas shortcuts use the existing resolution presets. The folder preview
uses the same path builder as creation. Client typecheck, focused lint and
137 modal tests passed. Edge checked four sizes with a simulated picker.
Native folder selection and reopening a newly created project remain for
manual acceptance.

**December 28 · [B3.3 Home](24-product-polish.md#ube-studio-visual-pass) implemented locally.**
Home now shows responsive recent project cards and distinct loading,
empty and unavailable states. The artwork is decorative. Check a familiar
project folder on the owner's desktop.

**December 28 · B3.2a/b implemented locally.** [Startup window](12-testing-and-settings.md#app-settings)
is under Settings > Appearance on Home and in the editor. Restart the
desktop process once to pick up the new preload and main code. Five
isolated Windows launches verified normal bounds after maximize, custom
800 × 640, maximized and automatic. Scaled displays and monitor removal
have simulated coverage. [Physical monitor checks](13-run-and-manual-testing.md#settings-acceptance)
remain open.

**December 28 · Launcher regression fixed locally.** The B3.1 title change
left both readiness checks expecting the prototype name. The launcher now
reads the client title and clears inherited Electron Node mode for desktop
startup only. Verified the normal Windows script and a responding Ube Studio
window after launch. Repeat that check on future title changes. The full
launcher lifecycle suite was not run. Older session log cleanup skipped an
unverifiable process and preserved its logs. Visual acceptance remains open.

**December 28 · B3.2 revised locally.** The first native run was too fast
to see Pao. The approved [startup minimum](24-product-polish.md#ube-studio-visual-pass)
is now 800 ms on initial client launch only. The owner accepted the result.

**December 28 · Ube Studio B3.1 implemented locally.** Home, the client
title and About use Ube Studio. The client typecheck and all 130 modal
tests passed. Headless Edge checked ready (sample data) and unavailable
states at 1440×900, 900×680 and 390×800. Native window acceptance remains
open alongside B1/B2.

**December 28 · Phase B2.** [Text & Subtitles](24-product-polish.md#text-and-subtitles-panel)
now opens from the header or View in the Application menu. Assets owns
both SRT entry points. Review the placement and discoverability on actual
footage. No further import model or timing work is planned for this pass.

Owner accepted crop selection, subtitle color editing and
fixed-neighbor moves. Resizing felt smooth. The [adaptive desktop workspace](24-product-polish.md#editor-priorities)
and Phase B1 [application shell](24-product-polish.md#application-shell) are implemented locally.
Next check [window behavior and panel usability](13-run-and-manual-testing.md#adaptive-workspace)
on the owner's display, including drawer readability over real footage.
Further investigation of [brief preview speedups](10-future-features.md#brief-preview-speedups)
is deferred pending user or tester feedback.

**Playback checkpoint.** [Manual acceptance](24-product-polish.md#audio-across-cuts-manual-acceptance)
partially passed on the owner's footage. Conservative preparation reduced
interruptions and cuts looked correct. Brief transition noise remains.
Keep the shared clock and the candidate opt-in. Retain the
[preparation and replay plan](24-product-polish.md#preparation-and-replay-plan)
and [player ownership audit](25-system-ownership.md#preview-preparation-and-player-lifetime) for reference.
Selection, visual slot reuse and player teardown are now isolated locally.
Component tests cover rapid jumps and stale callbacks. Player and listener
counts stayed bounded during 50 synthetic seeks in Electron. The
[paused seek comparison](24-product-polish.md#paused-seek-comparison)
found that simultaneous speculative seeks delayed both visible players.
The local [paused priority trial](24-product-polish.md#paused-priority-trial)
reduced frame 55 buffering to 283–299 ms in standalone conservative mode.
Immediate Play still produced a brief startup interruption in one run.
The local [startup trial](24-product-polish.md#bounded-startup-trial)
crossed the sample cut six times without an audio pause event. The owner
heard improvement but still noticed brief apparent speedups.
Keep player limits and defaults unchanged. Seek separate
approval for behavior or budget changes.

### Playback evidence to date

**2026-12-26 · M3 manual editor stabilization.** M1 and M2 are complete.
PR #11 merged at `b418ba8`. Phase 4 on `fix/playback-clock-drift` now
preserves elapsed time across ready cuts. The [three-minute repeat](24-product-polish.md#phase-4-clock-accuracy)
showed stable audio timing. [Phase 5 memory checks](24-product-polish.md#phase-5-renderer-memory)
showed substantial idle recovery, including with pictures still active.
The [Phase 6 comparison](24-product-polish.md#phase-6-playback-benchmark)
found shorter aggregate pauses at 1080p but rapid restarts. Upscaled 4K
had longer worst-case stalls and more seeks with paired preparation.
The [Phase 7 readiness change](24-product-polish.md#phase-7-playback-readiness)
stopped rapid restart bursts in four local runs. [Phase 8](24-product-polish.md#phase-8-restart-timing)
reproduced timing jumps with scripted holds on audio alone. [Phase 9](24-product-polish.md#phase-9-output-continuity)
confirmed skipped and repeated audio in Windows process output.
[Phase 10](24-product-polish.md#phase-10-direct-and-coordinated-restarts)
reproduced larger skips with muted startup alone. Both coordinated
runs replayed audio after corrective seeks. [Phase 11](24-product-polish.md#phase-11-web-audio-scheduling)
preserved source continuity in isolation. Two short holds produced no
silence. [Phase 12](24-product-polish.md#phase-12-output-latency)
measured median process output lag of 61 and 81 ms against the playhead.
[Phase 13](24-product-polish.md#phase-13-presentation-sync) missed the provisional
one-frame target in both runs. [Phase 14](24-product-polish.md#phase-14-repeated-restarts)
found variable restart offsets and two prototype scheduling attempts per
resume. [Phase 15](24-product-polish.md#phase-15-single-start) eliminated
duplicate scheduling in isolation. All runs still missed the sync target.
[Phase 16](24-product-polish.md#phase-16-presentation-timing) found stable
output delay within runs and larger restart shifts in video presentation.
Shared presentation scheduling is deferred. Hardware attribution
remains open under the [defect and hardware classification](ARCHITECTURE.md#distinguishing-defects-from-hardware-limits).
[Playback preferences](10-future-features.md#playback-preferences)
remain in the backlog. No production scheduling or settings changes approved. Keep paired
preparation opt-in. See the [December review](16-review-plan-and-system-status.md#project-health-snapshot--2026-12-24)
for the historical comparison, checkpoint groups and focused baseline.

### M3 completion checklist

Use these checks to judge the manual editor. Record evidence or an explicit
deferral for remaining polish. Keep unresolved timing or data loss visible.

- [ ] **M3A · Core editing, substantially delivered.** Reconfirm import,
  multitrack trim and split, Undo/Redo, save, reopen and verified MP4
  output together on the stabilization build.
- [ ] **M3B · Editing workflow.** Check the narrow workspace on real footage.
  Compact controls, fixed-neighbor moves and confirmed media
  track deletion have [local evidence](24-product-polish.md#editor-priorities).
- [ ] **M3C · Playback correctness.** Residual speedups deferred for tester
  feedback. When revisiting, verify repeated review, distant seeks, explicit
  pause, stale work cancellation and real stalls. Repeat the dense three-minute
  fixture when timing or lifecycle behavior changes.
- [ ] **M3D · Performance scaling.** Compare sustained timing, memory and
  player counts on capable and constrained configurations. Check three-way
  endings and fallback behavior before choosing defaults.
- [ ] **M3E · Stabilization.** Review the grouped diffs, record regression
  and manual acceptance results against an identifiable build, reconcile
  documentation and classify outstanding defects before closing M3.

M4–M6 remain planned. Release readiness is assessed separately. The dated
entries below preserve evidence and earlier priorities.

### Local checkpoint and acceptance evidence

The M3 checkpoint is on `feat/dialogue-render-delivery`. Keep the commits
together in dependency order. Use this branch for the latest review until
merged. The table covers the initial integration following `52745a1`.
See the December review for the subsequent stabilization work and checks.

| Commit | Scope |
| --- | --- |
| `f016117` | Preview stability and pane sizing |
| `18b01f5` | Timed Text model, overlap and editing rules |
| `687fcd0` | Managed SRT sources, reviewed imports and Undo |
| `2ca2616` | Desktop rendering and MP4/SRT delivery |
| `0974d6b` | Assets, track controls and timeline integration |

The following documentation commit includes the Harbor sample. At checkpoint,
147 focused checks passed across preview, layout, command history, delivery
contracts and timed text allocation. See the dated evidence below for the
other checks. No full-suite or release approval is implied.

| Work | Decision |
| --- | --- |
| Import and timed editing | Working baseline. Reuse existing SRT review, managed copies, speaker grouping, overlap lanes, Undo and export choices. Reopen only for a reproduced issue or a dependency of the active step. |
| Text appearance | A1 and A2 implemented locally. Further styling paused for owner review. See [bounded plan](15-captions-concept.md#visual-consistency-scope). |
| Later decisions | Manual placement, a single import path, per-track video options, storage consolidation and removal of old write paths remain proposals. No AI, release work or legacy migration project. |

**Visual checkpoint A1.** Default text appearance is shared by Preview
and measurement. Drawing uses the measured foreground color. Inheritance
rules are tested, with custom styling still gated. 72 focused checks,
isolated Electron delivery including failure and cancellation, type checks,
targeted lint and both builds passed. The client bundle size warning remains.

**Visual checkpoint A2 — color editing accepted December 28.** On top of local checkpoint
`bebf03e`, Properties → Typography edits the selected saved subtitle’s color.
Reset restores inheritance. Isolated Electron verified white to green, reset,
Undo and Redo. Delivery verified green and white in the same decoded MP4
frame and byte-identical combined SRT. Existing project format unchanged.
No track-wide color UI, placement changes or other custom burn-in effects.
Pause further styling for owner review.

**CROP-02 — accepted December 28.** The selected
crop rectangle and handles now receive pointer input over titles and other
pictures. Normal selection outside the rectangle and after exit remains
available. Isolated Electron reproduced the original selection jump, then
verified title overlap, handle drag, Escape, Undo and timeline selection.
See [manual checks](13-run-and-manual-testing.md#crop-selection).
[Transition audio](24-product-polish.md#transition-audio) initial comparison
complete. Five exports matched. Preview paused across assets at 1×.
Continuous independent audio also paused at visual cuts and sought backward
about 250 ms in both overlapping runs. [Playback assessment](24-product-polish.md#playback-coordination-assessment)
and frame 105 test trace complete. A ready visual boundary paused and
restarted independent audio without any decoder wait. Phase 1 now passes
the ready silent handoff test. Electron still shows audio interruptions
during outgoing final-frame seeks. Phase 2 comparison complete. Both
preparation modes reduced six pauses to one at simultaneous clip ends.
The standalone conservative experiment now prepares two tied endings.
Two Electron runs had zero audio pauses or seeks on the two-layer fixture.
A third simultaneous ending still paused audio for 24 ms. Defaults unchanged.
**2026-12-24 Phase 3.** Three minutes with 168 visual clips had no unintended
audio stops or seeks. Pause, backward seek and resume worked. Median audio
lead grew from 37 to 208 ms and renderer working set rose. Keep opt-in.
See the playback assessment for clock simulation and memory limitations.
The [standing performance principle](ARCHITECTURE.md#performance-principle)
applies across M3. Performance remains the proposed default and Balanced
the optional lower-resource profile. Neither is a shipped setting.
Phase 4 results supersede the initial drift finding for this fixture only.

Before broadening scope, record what the editor can do now, the remaining
failure or limitation and the smallest next check. Avoid another full SRT
assessment. Keep the full suite, commits and publication subject to the
[session checklist](20-development-session-checklist.md).

## Unified Text model - 2026-12-23

Shared model and move/trim bounds implemented. The Text list, subtitle
timeline, export settings and output planner now use the same track
projection. Saved formats, import choices and output defaults are unchanged.
See [ownership and sequencing](25-system-ownership.md#unified-text-model).

Same-track Text overlap implemented. Timeline slots keep simultaneous clips
selectable. Preview and export retain authored positions and clip order.
Explicit SRT destinations keep all entries together. Automatic placement
still creates fresh tracks. Harbor plus a manual clip passed isolated
desktop review, Undo, Redo and reopen. No v11 or older-build support
for overlaps during pre-release. Use this build for affected projects.

Shared row controls implemented for Text and native Subtitle tracks.
Rename, lock, add and delete now act on the chosen row. Subtitle selection
sets the list destination. Properties shows words before collapsible Timing.
In isolated Electron, Harbor passed rename, lock, unlock, add, timing
disclosure and cancellation of populated deletion at 1152 × 720.

The export dialog and planner now share per-track SRT and burn-in defaults
and overrides. 39 focused export checks passed. The
[styling assessment](25-system-ownership.md#subtitle-styling-assessment)
found that Preview, measurement and rasterization rely on fixed styling.
The owner subsequently approved the visual consistency step above.
The current burn-in safeguards remain active.
Keep the existing import choice until one path can retain styling, timing,
speaker records and per-track video/SRT choices. Populated media track
deletion and transition audio remain separate work.

## Timed text editing and removal - 2026-12-23

Subtitle moves preserve timing offsets. Trim changes one edge. Overlaps
reflow in display lanes. Populated Text and Subtitle tracks require explicit
confirmation, with lock checks and one-step Undo. Owner UX acceptance pending.
Visual and audio removal remains empty-only pending linked-clip policy.
See [checks](13-run-and-manual-testing.md#timed-text-gestures-and-removal).

## Preview stability and SRT assets - 2026-12-23

Routine optimization status lives in Assets. Playback errors still offer
recovery in Preview. Isolated Electron at 1152 × 720 measured a constant
279 px viewport and 251 px canvas through video, gap and video. Verified
[Harbor.srt](samples/Harbor.srt) impact, 6+1+1 placement and one-step Undo.
Managed [SRT assets](24-product-polish.md#srt-files-in-assets) implemented.
Isolated desktop checks passed for review, cancellation, ruler placement,
removal, Undo, reopen and explicit Text row targeting. Next is owner UX
acceptance. Phase B2 later moved one-time import to Assets.
Use a test project because saving an SRT asset requires disk format v10.

## Unified Text and Dialogue - 2026-12-22

**Earlier interface checkpoint.**
Add track offers Visual, Audio and Text. At this checkpoint Properties housed Import SRT,
the optional Text list and the selected editor. Subtitle rows share the
timeline scroll area. No transcript split, extra strip or automatic height
change. The stored Title and Dialogue types remain compatible.

Text import defaults to fresh rows. Visible Text is rendered in video.
Choose Subtitles (optional burn-in) for independent video inclusion,
sub-frame timing or speaker grouping. Overlapping subtitle lines use display
lanes only. Edit their timing in Properties or on the timeline. Original single-lane projects
retain drag and trim. See [acceptance checks](13-run-and-manual-testing.md#unified-text-and-dialogue)
and [ownership](25-system-ownership.md#timed-text-ownership-proposed).

Isolated Electron verified the default two-row import, unchanged timeline
dimensions when toggling the list, selection and Delete/Undo on both old
captions and overlapping subtitle rows. Reopen, lock protection, unlock and
switching back to editable Text passed. 227 focused checks, client typecheck,
focused lint and client and desktop builds passed (bundle warning).
The later gesture and storage work is recorded above.

[Compatibility assessment](15-captions-concept.md#compatibility-assessment-2026-12-22)
completed for synthetic disk reloads and SRT delivery. Two ordinary rows
preserved four overlapping inputs, a locked manual row, Undo and Redo.
83 focused checks passed.

[Track allocator](../packages/timeline-core/src/timedTextAllocation.ts)
uses the lowest available new row so the four-entry example gives 3+1.
Text > New tracks as needed now uses the same rows for impact review
and the approved snapshot. Isolated Electron verified Cancel, creation,
timeline order, Undo, Redo and reopen with all four lines and a pre-existing
manual title. Single existing destinations reject incoming overlaps.
103 focused tests passed across seven files. Client, engine and core type
checks, focused lint and client and desktop builds passed with the existing
client bundle warning. No export changes or full test gate.
Keep the existing formats and rendering rules. Responsive layout changes,
speaker automation and AI remain deferred. Text content stays in Properties
with six independently collapsible groups.

**Compact track headers.** Standard Title rows now use 56 px instead of 78.
Ordering and removal share the three-dot menu. Mute, title visibility, lock
and + Text remain direct. Isolated Electron checks covered seven window sizes,
menu boundaries, Escape focus and visual reordering with Undo. 95 focused
checks passed on rerun. See [polish](24-product-polish.md) for deferred sizing.

**Audio row decision.** Removed Move up/down from audio menus. The engine
rejects audio swaps, so these controls produced an error without an edit.
Keep mute and empty-row removal. Defer organization to the
[polish backlog](24-product-polish.md). No engine or saved format changes.

**Add track sizing.** The label overlapped Split audio and Speed because
the icon-only rule sized the trigger to 32 px. Isolated Electron checks now
measure 80 px with no overflow at 960, 1123 and 1366 px wide. Verified
Visual, Audio and Title (text) creation and Undo for each.

**Compact toolbar.** Text replaces the previous Title and Dialogue choices.
The reviewed SRT importer and text navigation are now in Properties.

**Responsive layout follow-up.** At 1152 × 720 with Assistant and Text open,
Preview had zero height. The desktop now starts within the current display
work area. Client layout reserves canvas space, bounds the timeline against
the measured workspace and puts expanded text beside the tracks when space
is limited. Saved layout preferences keep their existing format. No changes
to project files, playback or output. Check the [manual guide](13-run-and-manual-testing.md)
when testing custom splitter sizes and smaller displays.

20 focused checks, both affected typechecks, targeted lint and client and
desktop builds passed. Vite still warns about the main chunk size. Isolated
Electron checks at seven content sizes from 960 × 560 to 1920 × 1080
kept Preview visible. At 1152 × 720 the viewport measured 206 px high.
Title drag and Undo worked. Eight tracks scrolled independently and
resizing preserved the stored 280 px timeline preference. Narrow toolbars
can scroll horizontally. Owner visual acceptance remains open.

Local implementation on `feat/dialogue-render-delivery` supersedes the
earlier single-lane restrictions below. Expand Text selects Titles for editing
in Properties. Text tracks adds Title or Dialogue rows. Reviewed SRT import
supports both kinds, optional speaker organization, timing and conflict
feedback, explicit confirmation and one-step Undo. Export combines optional
MP4, burn-in and SRT choices. Existing single-lane projects retain the
original replacement and download shortcuts. No new storage version.

See the [acceptance checks](13-run-and-manual-testing.md#unified-text-and-dialogue)
and [remaining limits](15-captions-concept.md#integrated-workspace).
Focused checks passed (172 import, output, Help and related checks, 48
editor interaction checks and 13 export regression checks). Desktop testing
covered the integrated editing flow and synthetic FFmpeg delivery, including
a forced worker loss followed by retry. Client and desktop builds and
isolated production staging passed with the Vite chunk-size warning.
The existing error catalog covers these command and export failures.
The full JavaScript gate and packaged-app acceptance have not run.

Owner acceptance is pending. Reimport reconciliation, custom Dialogue styles,
AI, release work and unrelated selection and movement polish stay separate.

## Earlier M3 architecture, systems and maintainability work - 2026-12-17

The [ownership audit and roadmap](25-system-ownership.md) cover source at
`58a846f`. [Clipboard characterization](25-system-ownership.md#step-1-results)
is complete on `test/clipboard-contract` with 19 focused tests passing.
[Shared destination selection and locks](25-system-ownership.md#step-2-results)
are implemented on `refactor/paste-destination`. [Step 3](25-system-ownership.md#step-3-results)
verified draft handoff and corrected media trim cancellation on Escape and
lost capture on `test/edit-lifecycle`. 37 focused checks passed. Desktop
acceptance is pending. [Dialogue integration](25-system-ownership.md#step-4-dialogue-integration)
on `feat/dialogue-session` preserves complete rows through live edits, receipts,
Undo/Redo, reopening and backup recovery. Isolated Electron checks passed at
`6c612cc` for rename, Undo/Redo, reopen and switching to single-lane controls.
`feat/dialogue-wording` adds cue selection and direct wording edits for native
rows. Desktop verification passed on disposable data. Owner UX review remains
open. Timing edits, SRT actions and export remain gated for
these projects. The 2026-12-18 desktop review reproduced identical labels for
two speakers on the same row with matching start times and words. Phase A on
`feat/dialogue-labels` displays speaker names, read-only millisecond ranges
and an editor-only [uncertainty marker](15-captions-concept.md#speaker-uncertainty).
71 focused tests passed. Electron distinguished the original matching lines in
both list and selection. Phase B on `feat/dialogue-overlaps` adds informational
[overlap indicators](15-captions-concept.md#overlap-indicators) and selection
details. On `feat/dialogue-overlap-preference`, Settings > Timeline > Editing
aids controls both. 49 focused checks and two isolated Electron launches
verified the preference and unchanged project file. Next review visual
clarity and the 100 ms list threshold. Confirmation storage and automatic
scoring remain deferred.

**SRT import C1, 2026-12-18.** On `feat/dialogue-srt-parser`, the internal
[Dialogue parser](15-captions-concept.md#dialogue-import-timing) accepts
concurrent and sub-frame cues. 71 focused checks, timeline-core typecheck
and targeted lint passed. The live Import button still uses the single lane.
**C2, 2026-12-18.** On `feat/dialogue-import-preview`, the internal
[impact preview](15-captions-concept.md#impact-preview) compares source timing,
proposed rows and effects on current edits. 92 focused checks, timeline-core
typecheck and targeted lint passed.

**C3, 2026-12-18.** On `feat/dialogue-import-transaction`, the internal
[reviewed transaction](15-captions-concept.md#reviewed-import-transaction)
uses session-owned approvals, one save and one inverse. 84 focused tests,
four typechecks, targeted lint and a staged production build passed (bundle
size warning). Keep live Import unchanged until C4 passes and C5 connects
explicit user authorization. No new desktop import workflow is available yet.

**C4.1, 2026-12-18.** On `feat/dialogue-output-plan`, the internal
[delivery planner](15-captions-concept.md#delivery-choices-and-output-review)
resolves per-track burn-in and separate SRT choices without project edits.
71 focused tests, three affected typechecks, targeted lint and a staged
production build passed (bundle size warning).

**C4.2, 2026-12-18.** On `feat/dialogue-srt-output`, the internal writer
generates combined and per-track SRT content in memory. 85 focused tests,
timeline-core typecheck, targeted lint and a staged production build passed
(bundle size warning). The shared text check also rejects whitespace-only
boundary lines on legacy export. The live dialog and advanced export guards
remain unchanged.
Desktop acceptance, player checks and file publication remain pending.

**C4.3, 2026-12-18.** On `feat/dialogue-stacking-overflow`, the internal
[stack planner](15-captions-concept.md#delivery-choices-and-output-review)
holds each placed cue steady and identifies cues that cannot fit. 19 focused
tests, timeline-core typecheck and targeted lint passed using synthetic
measurements.
Burn-in, visual acceptance and advanced output guards remain unchanged.

**C4.4, 2026-12-18.** On the same branch, native Dialogue Preview stacks
all rows using measured default-style boxes and reports active overflow.
Legacy preview is unchanged. 254 focused tests, client typecheck, targeted
lint and staged client build passed (chunk size warning). An isolated Edge
fixture verified wrapping, separation and stable placement after a cue ends
at 1920x1080, 1080x1920 and 640x360. Desktop acceptance and long-project
performance remain open. Next C4.5 requires burn-in design review before
changing the engine. Preserve advanced export guards through C4.6.

**C4.5 exploration, 2026-12-18.** C4.3–C4.4 checkpoint `4555cba`.
The [static Dialogue experiment](15-captions-concept.md#c45-static-dialogue-feasibility-2026-12-18)
preserved the portrait fixture's four lines across browser and FFmpeg
composites. Explicit ASS breaks also restored four lines. No runtime
adoption. Encoded multilingual line widths for D were within 2 px of actual
portrait Preview with up to 6 px vertical drift. Short FFmpeg timings
overlapped. Isolated edit, seek and cache checks are recorded in the same
experiment. A subsequent isolated baseline and full-chroma overlay test
matched vertical bounds on the portrait sample. Separate browser startup
and image handoff dominated short-clip cost. Cancellation left an unpublished
partial. The isolated Electron comparison measured 527 ms median warm D
vs 445 ms B and about 78 MiB additional idle private memory. Explicit
worker-loss cancellation unblocked the caller and recovered frame checksums
matched. Approved direction is an on-demand worker scoped to one delivery.
Keep export gated. Real project recovery, wrapping, desktop
responsiveness and long-project memory remain unverified.

**C4.5A, 2026-12-18.** On `feat/dialogue-render-delivery`, the internal
preflight shares default geometry and frame boundaries with Preview. It
rejects overflow and excessive concurrent pixel costs without emitting a
partial schedule. 142 focused tests, client and timeline-core typechecks,
targeted lint and a staged client build passed (chunk size warning).
No advanced export or new settings enabled.

**C4.5B, 2026-12-18.** On the same branch, the internal engine
[measurement contract](../apps/engine/src/dialogueMeasurement.ts) checks
reviewed video cues, request identity, cancellation, worker loss and timeout.
35 focused tests passed with simulated workers, along with timeline-core,
engine and client typechecks and targeted lint. No desktop worker or IPC
is connected. C4.5A and B are checkpointed at `0f2879a`.

**C4.5C, 2026-12-18.** The [browser adapter](../apps/client/src/dialogueMeasurement.ts)
matched Preview box dimensions in 24 isolated Electron cases. The multilingual
portrait sample also matched fallback fonts. 159 focused tests, three
typechecks, targeted lint and a staged client build passed (chunk size
warning). No live export connected.

**C4.5D, 2026-12-18.** The [isolated round trip](13-run-and-manual-testing.md#isolated-dialogue-measurement)
connects the engine contract to the browser adapter through a hidden
sandboxed Electron window. Two successful 65-cue runs surrounded second-batch
cancellation, worker destruction and stale token checks. All five closed
their windows. 159 focused tests, five typechecks and targeted lint passed.
Normal launch and advanced export remain unchanged. C4.5C and D are
checkpointed at `cc683c5`.

**C4.5E, 2026-12-18.** The isolated [foreground renderer](../apps/client/src/dialogueRaster.ts)
records visual lines and baselines and draws one bounded transparent canvas
at a time. Six portrait fixtures passed inside the five desktop lifecycle
checks. 163 focused tests, client typecheck, targeted lint and staged
client build passed (chunk size warning). No image transport or live export.

**C4.5F, 2026-12-18.** Preview and isolated rendering share the default
shadow settings. Delivery and allocation include six pixels per side in
the raw RGBA budget. The [pixel comparison](15-captions-concept.md#c45-static-dialogue-feasibility-2026-12-18)
matched vertical text bounds at three sizes with some pixel differences.
163 focused tests, three affected typechecks, lint, the hidden Electron
smoke check and staged client build passed (chunk size warning).
C4.5E and F are checkpointed at `b17d6de`.

**C4.5G, 2026-12-18.** The isolated worker sends one padded RGBA image
at a time. Six [desktop checks](13-run-and-manual-testing.md#isolated-dialogue-measurement)
passed including loss during transfer and a fresh seven-frame FFmpeg
composition with two overlapping cues. 169 focused tests, five typechecks
and targeted lint passed. The 16 MiB image ceiling is experimental.
The reference fixture uses one FFmpeg input per cue. Keep live export gated.

**C4.5H, 2026-12-18.** An [isolated strip stream](15-captions-concept.md#c45h-bounded-composition-experiment)
used one caption input and no per-cue files. Active pixel storage stayed
constant from 100 to 1,000 same-size cues. Seven decoded portrait frames
matched reference luma. Cancellation passed. One static 4K caption still
required 65.1 MB of pipe data per second. 41 focused tests, targeted lint,
the original six smoke cases and the separate stream run passed.

**C4.5I, 2026-12-18.** [Boundary-only streaming](15-captions-concept.md#c45i-boundary-only-streaming)
matched per-frame hashes and timestamps across 7,026 frames in eight
isolated cases. Both cancellation checks, 41 focused tests and targeted
lint passed. The 4K case saved 93% of pipe bytes. The dense case saved
5%. No general speedup established. C4.5G–I checkpointed at `71563c2`.

**C4.5J and C4.6 first checks, 2026-12-18.** The internal
[selector](15-captions-concept.md#composition-selection-and-frame-conversion)
chose boundary updates in six cases and per-frame in two dense cases.
All eight comparisons and both cancellation checks passed. 84 focused
tests, engine typecheck and targeted lint passed. A legacy 60-to-30 fps
export lost one of two one-frame cues.

**C4.6 conversion review, 2026-12-18.** The internal plan now groups
at-risk burned cues into one warning. The legacy render and review agree
on which cue disappears. 86 focused tests passed.

**C4.6 advanced conversion checks, 2026-12-18.** All eight isolated
H.264 cases matched the review, including fractional rates and padding.
The eight stream comparisons and both cancellation checks passed again.

**C4.6 [dialog review design](15-captions-concept.md#export-dialog-warning-behavior),
2026-12-18.** One explicit start action, grouped consequences and fresh
review on changes. The current settings and attempt ID cannot establish
which cues were reviewed.

**C4.6 isolated review freshness, 2026-12-18.** The engine checks session
generation, confirmed project identity and delivery choices before consuming
one review. 42 focused tests, both affected typechecks and targeted lint
passed.

**C4.6 isolated request ordering, 2026-12-18.** Older requests cannot
replace a newer review. Delayed responses cannot restore an obsolete
decision. 47 focused tests, client, engine and timeline-core typechecks
and targeted lint passed.

**C4.6 isolated reopen checks, 2026-12-18.** Engine-issued dialog IDs
separate repeated revisions. Delayed requests, replies, old tokens and
close messages were checked across a simulated transport. 49 focused
tests, all three affected typechecks and targeted lint passed.

**C4.6 [live integration assessment](15-captions-concept.md#live-export-integration-review),
2026-12-18.** The test-only legacy MP4 review and start contract passed
11 cases, 45 focused tests total. Engine typecheck and targeted lint
passed. The harness simulates confirmed edits and job reservation.

**C4.6 reviewed single-lane MP4, 2026-12-18.** The dialog and live engine
now review confirmed edits and warn about frame-rate loss. The legacy
start API, renderer, standalone SRT and advanced guards remain intact.
152 focused tests passed, including decoded 24 and 30 fps exports.
Four affected typechecks, targeted lint and client build passed with the
chunk-size warning.

**C4.6 automated desktop acceptance, 2026-12-19.** An isolated Electron
production build passed the [single-lane MP4 check](15-captions-concept.md#live-export-integration-review).
The dialog identified only the affected cue, restored defaults on reopen
and produced the expected decoded frames for both choices. Owner UX
feedback remains open. Advanced delivery and combined publication remain
gated pending separate review.

**Workspace selection, 2026-12-19.** [Selection and draft handoff](15-captions-concept.md#delivery-order-and-acceptance)
implemented locally. 65 focused tests, client typecheck, lint and build
passed with the existing bundle-size warning. Keep advanced
output and import gates intact. [CROP-02 and MOVE-01](24-product-polish.md#deferred-manual-reports--2026-12-19)
are deferred until after the current focus.

**Unified Text list, 2026-12-19.** Expand Text shows Titles and Dialogue
in one chronological list. 105 focused checks, client typecheck, lint
and build passed with the existing chunk-size warning. Isolated Electron
acceptance verified selection, editing, Undo/Redo and reopening. Next
review shared Properties and creation controls with the owner. The
standalone SRT flow and advanced project restrictions remain unchanged.

**Development desktop follow-up, 2026-12-19.** Mixed editing and
reopening passed at both window sizes. [Layout measurements](15-captions-concept.md#delivery-order-and-acceptance)
showed automatic expansion persisted after collapse.

**Temporary Text expansion, 2026-12-19.** The editor now keeps automatic
height changes out of saved layout preferences. 117 focused tests, client
typecheck, lint and build passed with the existing chunk-size warning.
Electron verified restoration after collapse and reopen, and persistence
of a manual resize. Next review shared editing and creation controls.

## Paused - M3 product polish - 2026-12-17

The owner chose to start with [Phase 1A: timeline copy/paste and clip interaction](./24-product-polish.md)
after PR #7. Zoom-only trimming and selected-track paste are implemented locally on `fix/short-clip-targets`.
Focused checks passed. The owner accepted both desktop changes on December 17.
Phase 1B fixed ZOOM-01, added ZOOM-03 draft feedback and clarified split zoom
timing (ZOOM-02) on `fix/clip-local-zoom-labels`, based on `fix/property-draft-feedback`.
Automated UI checks passed. The [rendered comparison](24-product-polish.md#phase-1b--rendered-comparison-at-5516ad9)
preserved framing across the split but found a scale timing discrepancy and
occasional early paused frames. ZOOM-04 is fixed locally on
`fix/export-scale-timing` based on 10bdb7f. Focused FFmpeg checks passed.
Automated desktop export acceptance passed at 28e1c54. Owner accepted ZOOM-04
on December 17. Precise paused-frame work remains deferred. UI-02 is implemented
on `fix/text-properties-focus` based on c3d1fb7. Isolated desktop checks passed.
Owner acceptance remains open. The [draft review](24-product-polish.md#draft-safety-in-text-and-captions)
confirmed unapplied edits can disappear in captions and Text Properties.
CAP-01 implemented on `fix/caption-draft-safety` based on 8dbc71f. Focused
checks passed. Owner acceptance pending. TEXT-01 now saves directly on
`feat/direct-text-properties`. Owner feedback on the basic workflow at
6162a73 was positive. CROP-01 implemented on `feat/direct-crop-properties`
based on 4f12631. Focused desktop checks passed. Owner accepted the basic
workflow at 1c8e635. [CAP-02](24-product-polish.md#dialogue-integration) implemented
on `feat/direct-caption-edits` based on 4919112. Focused checks and isolated
desktop exports passed. Owner reported the basic workflow working at e69caad.
New captions still require Add. Continue with the [unified Text and subtitle
plan](15-captions-concept.md#delivery-order-and-acceptance). Internal speaker
analysis, disposable mapping previews and the 100/1,000-entry desktop
comparison are complete. The [unified Text direction](15-captions-concept.md#unified-text-architecture)
includes optional grouping and preserving simultaneous dialogue. The read-only
schema 8 transcript is complete internally. Migration reporting is fixed.
The [timing prototype](15-captions-concept.md#disposable-timing-experiment)
and [edit policy](15-captions-concept.md#timing-edits-and-history) are complete
on disposable data. [Schema 9 storage](15-captions-concept.md#schema-9-storage)
is active on save with lightweight migration and rolling backups. Live snapshots retain v9
when conversion to a single lane would lose data. Advanced export remains gated. AI transcription
and diarization are deferred.
Keep earlier feature acceptance and deferred work below. Release work remains
paused and AI expansion is outside this pass.

## Engineering checkpoint - 2026-12-15

The [runtime summary](./ARCHITECTURE.md) and session workflow distinguish
current behavior from intended behavior. The [no-contact dependency review](./22-third-party-inventory.md#no-contact-distribution-review---2026-12-15)
does not clear the ZIP for distribution.

Export baseline at `3eab6f4`: in-memory argument construction for 1280x720,
30 fps, consecutive one-second clips from `C:\media\a.mp4` with linked audio,
no effects, default output settings and `out.mp4.part`:

| Aligned video layers | Last accepted segment count | Graph / joined argument characters | First `TOO_MANY_CUTS` |
|---|---:|---:|---:|
| 1 | 42 | 25,721 / 27,749 | 43 |
| 2 | 22 | 25,065 / 27,171 | 23 |

These are fixture-specific argument checks, not completed renders or general
clip limits. The file-backed graph change now accepts the 43- and 23-segment
command cases. A separate real FFmpeg test rendered 60 still clips into 120
frames with only the MP4 remaining. All 100 focused export/lifecycle tests,
engine typecheck and changed-file lint passed. Native long-project acceptance
and broader FFmpeg version compatibility remain unverified.

An isolated engine smoke exported 60 half-second cuts with linked audio.
The 36,611-byte graph left 6,103 joined argument characters. Both streams
lasted 30 seconds; decoded colors matched all 900 frames and tones matched
the middle 300 ms of every clip. Cancelling a second export with caption
burn-in at about 40% left only the original MP4 with its SHA-256 unchanged.
This did not exercise desktop controls or establish sample-accurate audio at cuts.

The editor now enables audio-only MP4 export over black. When all populated
audio tracks are muted and there is no visual clip or visible Text clip, Export
explains how to unmute. The renderer and project format are unchanged.
An automated production Electron smoke with a disposable profile verified
focus guidance, Unmute, MP4 export through the dialog and disabling Export
again after Mute. The three-second output contained 90 black frames and a
440 Hz tone in the middle second. This used a synthetic project prepared via
the engine, not manual picker, mouse-hover or listening acceptance.
The owner subsequently confirmed all four checks in the development desktop
launched with `scripts\start-app.ps1`: adding audio without video, exporting
and listening to the MP4, hovering over disabled Export for Unmute guidance
after muting, and re-enabling Export by unmuting. This was not a packaged ZIP test.

## Earlier focus - 2026-12-01

Owner chose to pause release/compliance work and return to feature development.
Keep the [release evidence and open gates](./22-third-party-inventory.md#development-priority-update---2026-12-01)
for later; do not make further supplier research/outreach a prerequisite for
local editing features. External FFmpeg setup is a recorded future option only;
the existing bundled-tool implementation is unchanged.
The owner prioritized single-clip timeline copy/paste before the next caption
slice. Implemented locally: saved-setting snapshots, paste at the playhead on
the original track (superseded by selected-track paste on December 17), toolbar/keyboard/context-menu actions, and an overlap choice
of Cancel or a new compatible track. Existing clips never shift or get overwritten;
paste/new-track creation is one Undo/Redo step. After rebuilding/relaunching the
production app, the owner reported copy/paste working as expected on 2026-12-01.
Basic flow accepted; separate edge-case checklist items remain unconfirmed.
The owner next approved caption SRT import/export and optional burned-in output:
implemented locally with confirmed SRT replacement, burn-in off by default,
and black/silent extension through trailing cues when enabled. Native acceptance
for this new slice remains pending.
The owner then approved separate editable Text tracks, always above media and
reorderable among themselves. Implemented locally: text-track creation/name/
visibility/lock/order/removal, timed objects with typography drafts and Apply/
Cancel, timeline move/trim/split/delete/copy/paste, canvas position/proportional
resize, confirmed Undo/Redo, and default Text export including text-only projects.
SRT remains independent and optionally burns above Text. New saves use schema 3;
v1/v2 migrate in memory without rewriting on open. Keep pre-upgrade copies.
Focused checks and an isolated browser smoke pass; native desktop acceptance
remains pending. At the owner's request, the production app was subsequently
rebuilt/relaunched with the normal alpha profile; its responsive window and
owned listening engine were verified. The ZIP remains unchanged.
The owner's initial Text-track report was "looks good", followed by a request
to polish selection borders/handles and Properties checkboxes. That focused UI
polish is implemented with browser verification; individual desktop checklist
items are not thereby all accepted. The polished production app was subsequently
rebuilt/relaunched; the owner reported it "looks better".
The next approved slice adds dashed textbox borders and double-click inline
plain-text editing with a native caret, newline entry, outside-click/Ctrl+Enter
commit and Escape cancellation. Whole-text Bold/Italic remain unchanged;
highlighted-word rich formatting is deferred until inline editing is accepted.
Focused component/editor history checks, typecheck/lint and an isolated browser
check pass, including native caret/word selection, wrapping/trailing newlines,
outside-click commit, validation and locks. At the owner's request, production
was then rebuilt/relaunched with inline editing; its responsive native window
and owned listening engine were verified. Native acceptance remains pending.
The owner's basic inline-editing report was "looks oks"; the owner then approved
highlighted-word Bold/Italic and using a maintained editor library.
This slice uses Lexical in canvas and Properties, preserving word-level
bold/italic, caret typing styles and local text history. Font/size/color/alignment
remain object-wide. Saved format 4 adds validated runs; versions 1/2/3 migrate
without rewriting on open, preserving legacy whole-text styles. Clipboard,
split, project history, Preview and escaped ASS export retain runs.
Focused validation passes: 34 distinct cases across the selected run and its
approved single-case correction/rerun, affected typechecks/lint, isolated client
compilation and browser interaction checks. Native acceptance for this rich-text
slice is separate from previous inline-editing acceptance. At the owner's request,
production was rebuilt/relaunched with rich text; its responsive native window
and owned listening engine were verified. The owner subsequently reported
"this looks awesome": basic rich-text desktop feedback is positive, while
explicit save/reopen/export and edge-case acceptance remains outstanding.

The next approved slice adds whole-text outline and shadow; background boxes
remain deferred. Properties now offers outline color/width and shadow color/
opacity/blur/signed offsets with live drafts, Apply/Cancel and confirmed
Undo/Redo. Preview and default Text export render effects; copy/split/history
and deep render snapshots preserve them. New saves use schema 5; versions
1/2/3/4 migrate in memory without rewriting on open. Older builds are unsafe
for new saves; keep pre-upgrade copies.
All 41 focused tests pass (130 unrelated cases excluded), including real FFmpeg
effect frames and migration/save/reopen/backup preservation. Affected typechecks,
lint and isolated client production compilation pass (existing 867.06 kB chunk
advisory). Browser checks cover effects, draft/Apply/Cancel, formatting retention,
scaled/transparent selection controls and inline toolbar isolation. Two temporary
harness issues were encountered; the owner approved one final targeted check,
which passed. Temporary services/routes/fixtures/build output are removed.
Native effect acceptance is pending; the active app was not restarted and the
ZIP was not rebuilt. Full-suite validation remains subject to owner approval.
At the owner's subsequent request, production was rebuilt and relaunched with
outline/shadow support. Its responsive native window and owned listening engine
were verified. The ZIP remains unchanged; native effect acceptance is pending.
This does not authorize AI expansion, clear deferred diagnostics or certify
release readiness.

The owner next approved content-fitted Text backgrounds: rectangular boxes
behind each wrapped line, with color, opacity and project-pixel padding rather
than filling the configured text-box width. This is implemented in schema 6;
v1-v5 migrate in memory without rewriting or adding a background. Focused
schema/migration, Properties, inline-editing, history/copy/snapshot and actual
FFmpeg render test pass. Affected typechecks and lint pass, as do an isolated client
production build (existing 869.18 kB chunk advisory) and browser checks for
content-fit line fragments, draft/Apply/Cancel and rich formatting retention.
Backgrounds now persist through commands, undo, copy/paste, splits and export.
The schema-6 production build was rebuilt and relaunched; its production smoke
passed. In an isolated project, a colored background applied with custom
opacity/padding remained enabled with those values after navigating away and
reopening the project. Broader owner desktop acceptance remains pending; the ZIP
is unchanged.

**Owner triage update (2026-12-02):** the repeated `EXPORT_FAILED` follow-up recorded
in the [manual smoke report](./13-run-and-manual-testing.md) is deferred and
non-blocking. Preserve its pending record; do not void or resolve it based on the
single successful smoke export. Revisit only if it recurs with enough occurrence,
build and diagnostic evidence to support a valid root-cause investigation. This
defers that task, not the broader K24/K26 status.

**Feature update (2026-12-02):** multi-zoom ranges were implemented on
`feature/multi-zoom-ranges` and merged into `main` as PR #3 (`a1b96a1`).
The owner reports the UI looks good and has been
tested enough for this pass; this is positive basic acceptance, not confirmation
of every edge case in the [manual checklist](./13-run-and-manual-testing.md#zoom-range-acceptance).

## M1 - Foundation
- pnpm monorepo with `apps/desktop` (Electron), `apps/client`, `apps/engine`, `apps/vision` (stub), `packages/schema`, `packages/timeline-core`.
- Electron shell that launches the engine and loads the client, with a minimal preload API.
- Zod schemas for project, commands and API payloads.
- `timeline-core` with the time helpers and the first commands (SetProjectFps, AddAsset/RemoveAsset, AddTrack/RemoveTrack, AddClip, TrimClip, SplitClip, RemoveClip) and their tests. MoveClip, SplitAudio, SetClipTransform and InsertSequence come in later milestones.
- Vitest, lint and typecheck set up across the workspace (see [Testing and Settings](./12-testing-and-settings.md)).
- Engine skeleton with health endpoint, session token and Origin check, and component diagnostics.
- Client shell: landing screen and the editor's resizable four-pane layout with placeholders.

**Done when:** client talks to the engine with the token, the layout resizes, and schema and `timeline-core` tests pass.

**Status: complete.** The vision stub serves `/health` on Python 3.12 (pinned `>=3.11,<3.13`, since the machine's Python 3.14 is likely too new for torch and CLIP wheels) and the engine reports it as `ok`.

## M2 - Manual vertical slice
Acceptance is split into three parts:
- **Import and proxy:** import a video, probe metadata, generate a proxy, show progress and errors.
- **Playback and split:** place a clip on one track, scrub, play in the preview with the shared clock, split.
- **Save/open and export:** create, save and open a project folder with atomic writes, and export an MP4 with progress.

**Done when:** a user can import, split, save, close, reopen and export a correct file.

**Progress:**
- Slice A (project folder, atomic save/open with backup recovery, recent projects, folder dialog, new-project form with frame rate and resolution, engine parent-exit watchdog): complete.
- Slice B step 1 (ffprobe import by reference or copy, duplicate detection, 540p CFR proxies with progress, range-served media, assets pane, media picker): complete.
- Slice B step 2 (one-track timeline with ruler, zoom and scrubbing; shared playhead clock; `<video>` preview; add to timeline, split and delete in the UI; Space, S and Delete shortcuts; 0.5x-2x speed): complete.
- Slice C (render plan, FFmpeg export with progress, cancel and verified output; offline-media check K7; real save status in the top bar; Export dialog): complete. **M2 is complete.**

## M3 - Timeline usability
**Entry gate:** the owner chose to proceed toward a demoable editor while deferring
the remaining stabilization gate. K24/K26 remain partial. On 2026-12-01 the owner
reports idle Export Tab containment and Escape dismissal work, superseding the
earlier K17 failure for those checks only; broader native modal paths remain
separate. Keep gaps visible in [Review Plan](./16-review-plan-and-system-status.md),
and do not describe the product as release-ready.

Diagnostics stabilization: documentation now distinguishes targets from implemented behavior. Windows launcher retention/configuration and terminal storage warnings passed local and hosted safety checks; the engine now also persists bounded, allowlisted structured diagnostics locally. K29's partial-failure and accurate-accounting fix is verified locally; fresh hosted verification remains pending. In-app storage warnings, periodic monitoring and cleanup/recovery controls remain pending (K21); this does not imply a complete diagnostics/settings feature. Optional real owned-Ollama lifecycle verification and fresh hosted verification of the newest local slices remain pending.

The specialist review findings have maintained lifecycle/collision/cleanup regressions and safe media/export test teardown. The owner accepts proceeding with product work before every stabilization item is closed; this does not change the recorded K24/K26 or K17 status. The modal slice adds development-only Testing Library/jsdom dependencies; no saved-schema migration or AI infrastructure is needed. Planned features are not defects and should not become an unlimited stabilization scope.

Demo-media progress: still-image import/insertion/preview, visual clip movement with snapping and cross-track dragging, visual edge trimming, adding, reordering and removing empty visual/audio tracks, unused asset removal, layered preview, layered video/image export, and dedicated audio rows with placement, move/trim, mute/reorder, synchronized preview, and loop-on-extension export are implemented with focused local coverage. Undo/redo is implemented with engine-confirmed inverse-command history. Missing-media relinking restores matching original-media references without automatically preparing proxies. The owner has accepted the basic relink and asset thumbnail/context-menu flows; full edge-case acceptance remains separate. Autosave/backup recovery now has explicit status and recovery guidance. Other M3 work includes broader track management and error/loading states.

- Audio clip movement and trim are implemented.
- Timeline navigation supports manual horizontal scrolling during playback, an explicit Follow playhead toggle, deeper 0.01-400 px/s zoom, Fit timeline and hour-aware rulers for long videos. Focused local coverage is separate from owner acceptance.
- Missing-media relink flow is implemented for matching original-media fingerprints; the owner confirmed the basic relink flow works. Asset thumbnail cards and right-click actions are implemented and owner-approved. Autosave/backup-recovery polish now distinguishes pending, unconfirmed, rejected and failed edits, offers explicit retry for confirmed save failures, and keeps backup recovery guidance visible; focused validation and manual acceptance are tracked separately.
- Broader track management.
- Track renaming and lock/unlock are implemented for visual/audio rows with autosave and engine-confirmed Undo/Redo; manual acceptance remains pending.
- Error and loading states in every pane.
- Import/preview feedback polish now distinguishes active imports from uncertain recovery, displays queued/running/failed preview preparation and offline Relink guidance, offers right-click thumbnail reload, and explains pending-edit control locks. Manual acceptance and remaining stabilization gaps are separate.

### Next priority - Fast time-to-edit for long video

**Direct-source playback and optional optimization controls implemented; representative long-video acceptance pending.** Complete that acceptance before moving to M4: editing supported originals must not wait for full-video conversion. The three-hour high-resolution workflow demonstrates why lowering proxy resolution alone is insufficient.

1. Direct-source video preview, independently loaded thumbnails, actual decode/readiness checks and bounded actionable fallback.
2. Auto preview policy with optional background proxies, explicit prepare/cancel/retry, compatible cache reuse and safe paused source switching. Deliver and measure these first.
3. If measurements require it, separately design demand-driven playable segments for unsupported/slow sources.
4. Tune preview profiles, encoding/hardware paths and background resource budgets using measured evidence, preserving original-source export.

Settings direction:

- An initial tooltip pilot adds hover and keyboard-focus descriptions for
  timeline Split, Delete, Copy and Paste, including unavailable-action reasons.
  Pointer exit dismisses them immediately, while keyboard focus and hovering
  the description keep it available; Escape dismisses it. The owner reported
  the revised hover behavior looks smooth. Other controls retain their existing
  labels or native hover text. Edge placement and broader accessibility
  acceptance remain manual checks. Focused timeline tests (30), client
  typecheck, affected-file lint and the client build passed; the build retains
  its large-chunk advisory.
- A first Settings dialog is available from Projects and the editor. Media offers
  a locally saved import default with an Assets override; Timeline sets initial
  follow behavior for newly opened projects; Developer shares the existing Help
  visibility preference. The owner reported the initial Settings UI looks good;
  native-window and small-window acceptance
  remain manual checks. Preview profiles and other settings are still planned.
- The preview experiment switches are in the development-only **Experiments**
  tab of the bottom developer dock, accessed through the **Show developer
  tools** preference in Help and the editor status bar. The **Console** tab
  contains preview timing and segment diagnostics rather than overlaying the
  picture. Closing or hiding the dock leaves enabled experiments and tracing
  active; switches default off and reset on reload. Production gates and
  playback fallback remain. Dock layout has not yet received owner acceptance.
  Focused preview, developer-control and Help tests pass (221), as do client
  typecheck, affected-file lint and the production client build; the existing
  large-bundle advisory remains. The initial dock has no Network capture,
  side docking or detached window.
- Consider a user-facing Settings menu for validated preview quality and
  per-device resource limits after measuring performance and resource costs.
  Do not expose the current experimental switches or temporary limits as
  production-ready settings. Preview settings must not reduce export quality.
- The owner prefers user-selectable preview performance profiles to a permanent
  one-size-fits-all preparation limit, with a future machine-based suggestion.
  The preliminary [profile design](./05-preview-and-export.md#proposed-preview-performance-profiles)
  keeps the suggestion advisory and the resource choices subject to validation.

  On 2026-12-09 the owner clarified the intended default: prioritize smooth,
  seamless-looking editing playback even at higher resource cost. Performance
  is now the proposed default; Balanced is the user-selectable lower-resource
  alternative. This supersedes the earlier conservative-default proposal, not
  the need for measured safety bounds, buffering correctness and production
  validation. It does not enable experiments in release builds or implement
  settings. The owner also reported paused transition starts were much better
  after bounded paused preparation; broader acceptance remains open.

A single exploratory resource comparison on the isolated dense-cut project
started at 14:01 (about 14 seconds) with each setting combination. Approximately
40 seconds were sampled per pass on a 12-logical-processor machine, first with
both experiments off, then with both on. Sampled editor/engine/child-process
CPU peaked at about 165% versus 375% of one logical processor (about 14% versus
31% of total logical-processor capacity). Summed process working sets peaked at
about 1,257 MiB versus 1,748 MiB; shared pages can be counted more than once.
The experimental pass included preparation after seeking; one FFmpeg process
was observed at a time, and temporary segment-directory files reached 3.30 MiB
in the samples. No segment directory was present before that pass.
These are roughly one-second snapshots, not exact peaks or total resource use;
short-lived processes and files can be missed. Process I/O includes non-disk
transfers, so physical disk activity was not measured. Preparation time, GPU
load and frame/audio accuracy were not established. The runs used different
timeline zoom and warm-cache conditions and are not a controlled benchmark;
more representative measurement is needed before setting resource budgets.

Phases 1-2 now provide original/silent-video range playback, independent original thumbnails, a five-second media readiness and playback-start deadline, project-guarded prepare/cancel/retry, cancellation settlement, existing-cache reuse and paused-only proxy adoption. Import/open/relink no longer queue conversions. The local buffering change holds the playhead for active media readiness/start, with focused synthetic coverage. On 2026-12-03 the owner reported a better gap transition, synchronized overlapping audio, working pause/seek, no reload at an unchanged source-contiguous split and good export from the open test project using the November 4 recording. Gaps and cuts that skip source material still loaded in that test. A subsequent local change preloads one upcoming video, but the owner still observed loading at a gap after starting more than five seconds ahead. Local diagnostics identified an outgoing final-frame seek as a source of delay in the observed runs. A temporary, development-only, default-off final-frame preparation experiment has focused and synthetic browser coverage; the later single-cut owner comparison is recorded below. Broad real-media latency, audio synchronization and acceptance remain unverified. Frame-exact behavior, profile/format-version cache invalidation, automatic performance detection, production segments, selectable quality/hardware tuning and broad latency certification remain deferred.

On an isolated copy using a completed 540p proxy, the owner reported greatly
improved, seamless-looking transitions. Preparing the full recording on this
machine took 25 minutes 31 seconds and 978 MiB; the experiment-toggle state
and proxy audio synchronization were not separately confirmed. This observation
does not establish frame accuracy or long-video acceptance.

On 2026-12-07 an isolated project referenced the owner's approximately 81-minute,
3440x1440, 60 fps recording with both experiments off and no proxy. The import
success state appeared in the post-picker action observation after about 1.4
seconds; the original then appeared in Preview after placement. Two paused seeks
to approximately 40 and 75 minutes showed changed pictures in post-action
captures returned after about 1.3 seconds each. These elapsed times include
desktop-control and observation overhead, are not precise latency measurements,
and do not establish the one-second seek target, source-frame accuracy or cold
cache performance. The owner played the single uncut clip for over a minute at
each position and reported smooth video without visible glitches. This test had
no clip transitions; the owner also reported clear audio matching visible
events. This subjective check does not measure audio synchronization or complete
representative long-video acceptance.

An isolated synthetic reference project now abuts source frames 0-149 and
300-599 at timeline frame 150, with linked audio. With both experiments off
and then on, a paused step back from 00:00:05:00 displayed frame 148 at
00:00:04:29 instead of the expected frame 149; at 00:00:05:00 the image showed
frame 300. An isolated offscreen Electron test of the same original reproduced
the mismatch: seeking to 149/30 seconds reported 4.966666 seconds and decoded
the same image as the interior of frame 148, while seeking one microsecond later
decoded the same image as the interior of frame 149. This explains the observed
original-media discrepancy, but does not establish a general fix across media
formats or rates. Playback advanced across the cut in both configurations.
The owner's visual impression was acceptable for general use; audible sync and
frame-exact continuous presentation remain unverified. The displayed
"Fallback: original" in that historical experiment named the available fallback and did not report the
active player's source, so segment adoption was not established.

A focused offscreen Electron seek experiment compared decoded images against
interior points of FFprobe-identified presentation intervals. Across 124 sampled
positions in synthetic 25, 30, 24000/1001 and 60 fps originals, two mixed-rate
combinations, one dropped-frame VFR example and a nonzero-offset 30 fps segment,
a one-microsecond forward adjustment matched the interval reference at every
sampled position. This is not a general guarantee: at a deliberately chosen
point half a microsecond before a source-frame boundary, that adjustment crossed
the boundary and selected the next frame. Half a project frame also crossed
source-frame boundaries in the mixed-rate examples. Do not apply either offset
universally; investigate a source-timestamp-aware paused-seek approach before
changing preview behavior. The experiment did not test audio, continuous
playback, segment-to-original equivalence, real recordings or broad VFR cases.

A further paused, offscreen Electron probe on the original reference found that
`requestVideoFrameCallback` reported media time 4.933333 for the image decoded
at the 149/30 boundary, matching frame 148; an interior seek reported 4.966667
and matched frame 149. This callback identifies the observed frame in this
fixture, not the next frame's interval or a universal timestamp mapping. A
short FFprobe interval requested at 4.966666 seconds instead returned frames
starting at the previous keyframe (0 seconds) and stopped at 0.166667 seconds,
well before the target. Project assets currently retain average frame rate but
not individual presentation timestamps or stream start time. A bounded next
investigation should validate timestamp origins and source/proxy/segment
mappings before designing any indexed or on-demand paused-seek correction.
No preview behavior was changed.

The synthetic 149-to-300 cut was also exported using the saved reference
project, the current render-plan and FFmpeg argument builders, and default
export settings. Comparing the decoded frame-number region against nearby
source frames found output frames 147-153 matched source frames 147, 148, 149,
300, 301, 302 and 303 respectively. This confirms the intended cut in this one
render-pipeline check despite the paused-preview discrepancy. It does not
establish audio sync, desktop export UI behavior, continuous preview accuracy
or frame-accurate export across other media and frame rates.

**Owner decision (2026-12-07):** defer the paused-preview frame discrepancy as
a non-blocker for current development. Revisit it if misleading cuts affect
the owner's workflow or frame-accurate preview becomes a product requirement,
and before making frame-accuracy claims. The existing evidence and limitations
above remain open; this decision does not certify export, audio sync, other
formats or overall release readiness.

On 2026-12-07 a synthetic nonzero-offset segment-encoding check matched frame
luminance and audio pulse timing for two adjacent segments; playback across the
join and real media remain untested. The proxy argument builder now supports
validated segment ranges, with real-FFmpeg regressions; two generated segments
also played sequentially in a separate muted browser test. The default-off
development editor now prepares and plays eligible nearby short clip groups
through project-scoped engine routes and a temporary cache. A synthetic browser
run crossed three adjacent cuts with unmuted segment players and no media error;
audible sync, seamless presentation, frame accuracy and owner acceptance were
not established. Groups longer than ten source seconds use the existing
fallback; production segments and configurable budgets remain deferred.

On the isolated comparison copy without a full-file proxy, the owner reported
that short-segment preview improved dense-cut playback, but the first transition
after a long clip still paused. Replaying with segments off was worse; enabling
both short segments and final-frame preparation appeared smooth, with audio in
sync and no visible glitches. This was not a controlled cold-cache comparison,
so it does not identify the cause of the initial pause or establish general
seamless playback.

A targeted trace at the owner's confirmed 17.3-second cut used the isolated
copy with short segments enabled and no full-file proxy. With final-frame
preparation off, the incoming segment was ready before playback, but the
outgoing original's final-frame seek held video readiness for about 405 ms.
On one subsequent rewind with final-frame preparation on, the prepared outgoing
frame was selected and no outgoing seek wait was recorded at that hold. These
are individual warm-run observations, not a cold-cache benchmark or proof of
frame-exact rendering or general seamless playback. Temporary instrumentation
was removed.

**Final-frame production-readiness review (2026-12-07, before the comparison
below):** keep the experiment
development-only for now. It verifies source/target readiness before use, keeps
the normal seek/buffering fallback, and releases superseded prepared players;
focused mocked-media tests exercise failure, stale mappings and cleanup. The
prepared player is muted. Preparation failures currently emit a console warning
and fall back rather than producing a user-facing notice. The switch also
changes upcoming-player preparation and nearby retention, so it is not an
isolated final-frame-only change. The earlier resource comparison enabled both
experiments and cannot attribute cost to this one; the owner's positive cut
feedback likewise used both. Before considering a production default, compare
the final-frame switch alone against the existing path on the same real cut,
check the fallback and picture/audio behavior, and measure its incremental
resource cost. Keep precise paused-frame accuracy separately deferred and avoid
claiming a device-independent budget or seamless playback.

On 2026-12-07, one exploratory resource pass per mode used the same isolated
dense-cut project and started at 00:00:14:01, with short segments off and the
original source. Sampling began shortly before playback and continued for about
31 seconds per pass. The sampled editor process-tree CPU peaked at about 170%
of one logical processor with final-frame preparation off and 163% with it on;
summed working sets peaked at about 1,361 MiB and 1,512 MiB respectively.
Samples were about 1.25 seconds apart and may miss short-lived peaks or process
CPU; shared working-set pages can be counted more than once. The on pass
followed the off pass without restarting, so cache and retained-memory state
were not controlled. These observations are not an incremental memory budget or
a reliable CPU benchmark. Playback advanced beyond the 17.3-second cut in both
passes, but screenshots and playhead observations do not establish continuous
picture quality, audio synchronization, final-frame selection or fallback.
In a separate manual comparison of the cut with short segments off, the owner
reported a noticeable pause with final-frame preparation off and playback that
appeared seamless with it on. The owner also reported that audio paused with
the video in the off pass and played smoothly through that point in the on
pass. This is subjective feedback on this cut, not proof of precise audio
synchronization, frame-exact presentation or general seamless playback.
Fallback failure coverage remains the earlier mocked-media evidence.

**Proposed production path (2026-12-07):** first separate final-frame
preparation from the experiment's expanded upcoming preloading and nearby
retention. Preserve the existing normal path's single upcoming player during
playback, and initially allow at most one additional muted final-frame player
for an eligible active layer near its end. Do not retain past players or
prepare upcoming groups' final frames in this first production candidate.
Select the earliest eligible active ending deterministically; other layers
continue through the normal hold and buffering path. Reuse the existing
source, target, readiness and seek checks, cleanup and local failure warning;
never let speculative preparation bypass the active-media error or timeout
path. Keep the short-segment experiment independent and development-only.

The proposed two extra video elements are a concurrency ceiling, not a byte,
decoder or device budget. Disabling paused prewarming and nearby retention may
reduce the benefit seen in the experiment, so do not assume the previous
manual result transfers to this narrower candidate. Before enabling it in
production, add focused regressions for allocation and cleanup, contention,
source/mapping changes, incomplete/failed preparation and the existing
buffering fallback; compare picture and audio around the same real cut with
the candidate off and on, and sample resource use under comparable conditions.
If benefit, resource cost or fallback behavior is not acceptable, retain the
development gate rather than treating this proposal as release approval.

**Conservative candidate (2026-12-07):** implemented locally behind a separate
default-off development control. It cannot be combined with either existing
experiment, so the normal single upcoming preloader remains unchanged and
there is no nearby retention or paused prewarming. During playback it prepares
at most one eligible active group's final frame; ties use track order and IDs.
It reuses the experimental readiness checks and normal fallback. It is not a
production profile or a recommendation for any device. Focused preview-boundary
and control tests passed (82 tests); client typecheck, affected-file lint and
production client build passed. The production build reported its
existing large-chunk advisory.

On 2026-12-09, following the same-cut off/on comparison instructions, the owner
reported seamless-looking playback with the conservative candidate enabled,
compared with a noticeable transition pause when disabled. This supports the
candidate on this cut only. The owner separately confirmed uninterrupted audio
that matched the picture in the enabled pass; this is subjective listening
acceptance, not precise synchronization measurement. Controlled resource validation, broader
media acceptance and frame accuracy remain outstanding. Keep the development
gate; this observation does not establish a production default or device budget.

**Conservative resource observation (2026-12-09):** one off pass followed by one
on pass sampled the same running editor process tree for about 31 seconds each.
Both other experiments were off. The owner positioned the baseline paused near
14 seconds; the on pass started at 00:00:14:03. Sampling began shortly before
Play and the transport was observed beyond the comparison cut in both passes.
There were 20 interval samples per pass, approximately 1.5 seconds apart including
collection overhead. Summed process working sets peaked at about 1,192 MiB off
and 1,247 MiB on. Coarse sampled CPU peaks were about 203% and 201% of one logical
processor, respectively; this is not evidence of a CPU improvement. No GPU,
decoder or I/O cost was measured. Initial UI automation did not change controls;
the owner prepared the baseline before sampling, after which transport control
worked. No project edits or restart were performed.

The on pass followed the off pass without a restart or controlled cache reset,
and wall-clock sampling was not precisely aligned to playback. The approximately
55 MiB peak difference cannot be attributed solely to the candidate: caches,
allocation/collection and shared working-set pages affect it, and shared pages
can be counted more than once. Sampling can miss transient peaks. These are
exploratory observations, not a byte budget, controlled benchmark or acceptance
threshold. Controlled resource validation remains open; do not infer savings
against the older expanded-experiment run under different conditions. The editor
was left paused with the conservative candidate enabled and other experiments off.

**Conservative regression follow-up (2026-12-09):** the existing mocked-media
gap/start barrier, pause during loading with independent audio, seeking away
from a loading clip, and source-contiguous split clock tests now run with the
candidate both off and on. All eight selected cases and affected-test lint
passed. This verifies coordination under synthetic media events, not native
picture/audio smoothness; candidate-specific manual gap, pause/seek and
contiguous-split acceptance remains separate. No runtime code or open-project
timeline was changed for this follow-up.

The owner then reported correct resumption across a gap and no unnecessary
interruption at the tested unchanged contiguous split with the candidate on.
For pause/seek, the owner instead observed that starting immediately before a
transition still invokes loading/buffering even after waiting while paused.
This is consistent with the candidate's deliberate lack of paused preparation;
it does not establish a new regression or confirm the separate stay-paused
intent check. Paused transition-start responsiveness remains a known limitation
to consider in future profiles, not evidence that waiting paused prewarms media.

**Bounded paused preparation (2026-12-09, supersedes the initial candidate's
playing-only policy):** the owner approved addressing paused transition starts.
The development candidate now prepares while paused within five timeline
seconds: at most one upcoming player and one eligible active final-frame player.
There is still no outgoing retention or upcoming final-frame preparation.
Paused preparation does not play media or display the prepared final frame;
the existing readiness checks and buffering fallback remain. Seeking away or
disabling the candidate releases or updates speculative players. Existing
mocked-media regressions plus a StrictMode paused-prepare/use/seek-away case
passed: 87 selected preview-boundary/control tests. Client typecheck, affected
lint and production client build passed (existing large-chunk advisory).
An old assertion that no video element exists in a paused gap now instead
checks no visible video and at most one speculative upcoming player.

Help and manual guidance reflect the change. The owner reported paused starts
were much better after this update, not that every transition was seamless.
The earlier resource samples concern the playing-only version and do not
validate this new paused policy. Profiles,
export behavior, project persistence and release availability are unchanged.

**Expanded preparation comparison (2026-12-09):** following instructions to
disable the conservative candidate, enable expanded final-frame preparation
and leave short segments off, the owner reported picture or audio pauses/glitches
in all three checks: paused start near the cut, two nearby rewind/replay passes
and the following dense cuts. The owner rated it about the same as the
conservative candidate. Exact symptoms, locations and durations were not yet
isolated; this does not demonstrate a regression or identify the cause. More
players/retention have not shown a clear benefit in this pass. Do not promote
the expanded experiment to the default Performance profile on this evidence.

The owner clarified that picture and audio stop together and resume together,
with a Loading message. Loading occurs on most playhead moves, with variable
duration, rather than only at a particular cut. This points the next bounded
investigation toward seek-to-ready responsiveness; it does not establish a
specific decoder/cache fault. Coordinated buffering is preserving alignment,
but frequent visible seek waits remain a usability gap. No further replay,
resource pass or runtime change was performed for this clarification.

**Focused seek-path investigation (2026-12-09):** the owner confirmed noticeable
waits after individual paused clicks, while scrubbing and after Play at a new
position. Static tracing found:

- Timeline pointer-down and every scrub pointer-move call `clock.seek`
  immediately; no application-level coalescing of scrub destinations exists.
- Active visual slots try to reuse the current track's player, while source
  assignment is guarded by source identity. Ordinary same-source seeks do not
  intentionally reopen the source on every move. Crossing gaps, unavailable
  layers, changing sources and experimental slot promotion can have different
  lifecycles; this is not a no-remount guarantee.
- Paused positioning uses half-project-frame seek tolerance; moving to another
  frame can assign `currentTime` even with the same player/source. Active
  seeking or insufficient readiness invokes the shared readiness hold. Starting
  playback also waits for media play promises, with coordinated audio holds.
- Speculative players target upcoming clip starts and final frames, not a
  general decoded-frame cache around arbitrary seek destinations. The media
  routes support byte ranges but send `Cache-Control: no-store`; this alone
  does not measure browser media buffering, disk caching or decode latency and
  is not evidence that changing HTTP caching would fix the waits.

Five existing focused source-reuse/readiness/start regressions passed. These
mocked-media tests do not measure the owner's seek latency. No runtime source
change, app restart, resource sampling or repeated manual comparison was made.
The time split between source access, seek/decode readiness and playback start
remains unmeasured; scrub request churn alone cannot explain individual clicks.
The next recommended bounded evidence is a local development-only timing trace
of one paused seek and its Play, without recording paths or footage, before
choosing a cache, proxy or scheduling change. Do not mask Loading or weaken
readiness/synchronization checks to claim improved responsiveness.

**Opt-in preview timing trace (2026-12-09):** implemented behind the existing
development-tools/experiments surface, default off and unavailable in releases.
Each active video/audio player displays only its latest seek-event,
readiness-wait and play-promise duration/outcome. Phases can overlap, pending or
cancelled samples are explicit, and disabling clears values. No paths, source
positions or footage are collected by the trace, and nothing is logged, saved
or uploaded. Hiding developer tools leaves an enabled trace active, consistent
with experiment visibility semantics. Help and manual guidance explain these
limits. Focused automation passed 89 selected preview-boundary/control cases,
including deterministic timings, cancellation/stale play completion, visibility
and release gating. Client typecheck, affected-file lint, production client
build and whitespace checks passed; existing large-chunk advisory remains.

A single native sample in the isolated comparison project used original media
with all playback experiments off after development reload. First positioned
paused at 00:00:04:07 to mount the video, then enabled tracing and sought to
00:00:08:09 within the same video clip. The video displayed seek 339 ms and
readiness 346 ms; the independently active audio displayed seek 16 ms and
readiness 26 ms. After readiness settled, one Play produced 10 ms startup
samples for both video and audio. These are overlapping media-event intervals,
not additive, isolated decode or click-to-picture measurements. The sample
points toward video seek/readiness rather than the subsequent play promise
as the larger measured interval at this position; it does not separate source
I/O, decoder work, browser scheduling or competing workload effects, establish
all-seek behavior, or prove that a particular cache/proxy change will fix it.
No project edits, restart, new proxies or resource benchmark were performed.
The editor was left paused at 00:00:15:01 with all experiments and tracing off.

**Existing-proxy seek comparison (2026-12-09):** after owner approval, the
development editor was launched and the earlier isolated full-proxy project
opened. With all playback experiments off, the existing 540p proxy was
available and Preview indicated Optimized preview. After mounting paused at
00:00:04:09, tracing was enabled and one seek to 00:00:08:09 was made within
the first clip. Video seek/readiness were 23/53 ms; independent audio
seek/readiness were 8/45 ms. One subsequent Play reported 54 ms startup for
each player. The editor was left paused at 00:00:15:10 with tracing and all
experiments off. No encoding or project timeline edit was performed.

The earlier original sample measured video seek/readiness at 339/346 ms, from
00:00:04:07 to the same destination. The proxy result is encouraging, but these
single samples followed different app launches and may have different cache,
background-load and scheduling conditions; the phases overlap and are not
decode-only or end-to-end measurements. This does not isolate resolution from
codec or keyframe spacing, establish typical or worst-case performance, or
verify frame accuracy or audio presentation. The full proxy previously took
25 minutes 31 seconds and 978 MiB to prepare, so this evidence does not make
full-file conversion a suitable prerequisite for editing long videos.

**Long-clip window investigation (2026-12-09):** documented a proposed
development-only, paused-seek-first approach in
[Preview and Export](./05-preview-and-export.md#long-clip-paused-seek-experiment).
It requires explicit in-range checks and source fallback; the current
whole-group mapping and duration clamp cannot safely support partial windows
by merely removing the ten-second eligibility limit. Switching back to the
existing source before playback preserves the existing readiness barriers
while deferring seamless adjacent-window playback to a separate design.

One five-second 540p/60 fps segment from the comparison recording took
1,526 ms to encode and occupied 1,209,283 bytes. One recorded warm seek in an
isolated offscreen Chromium player took 5.5 ms from seeking to seeked; an
earlier probe produced no captured result. This is not an editor, scheduler,
source-frame, audio or cold-cache acceptance test. The segment and probe files
were removed. No runtime code, project timeline or experiment setting changed.

**Paused long-window experiment (2026-12-09):** the existing development-only,
default-off short-segment control now also requests a frame-aligned window for
the current paused position in a long source-contiguous group. A window is
selected only for an in-range paused seek; unavailable, stale or truncated
windows use the existing source. On Play, a long window is replaced with the
original/full proxy and the coordinated readiness hold remains active while
the fallback loads. The **Paused segment source** indicator identifies the
selected source after loading; it does not certify the displayed frame.
Short-group segment playback, release gates, export and project data are
unchanged. Continuous playback across long windows is not implemented.

The focused preview-boundary, segment and control selection passed 101 tests;
one additional source-replacement regression passed separately. Client
typecheck, affected-file lint and production client build passed; the existing
large-chunk advisory remains. These use mocked browser media. Owner desktop
acceptance, actual frame and audio validation, preparation latency and resource
cost for this integrated long-window path remain open. No engine change or
app restart was needed for this slice; development frontend reload can reset
session experiment switches. One desktop automation attempt to position the
playhead did not move it; no repeated action or native acceptance was claimed.
The owner subsequently reported that the experiment "works awesome." The
specific positions, visible-frame accuracy, audio synchronization and resource
cost were not separately confirmed, so broader acceptance remains open.

**Reference-frame comparison (2026-12-09):** in an isolated 30 fps project
with the untrimmed numbered reference clip at timeline zero and no proxy, the
original source displayed frame 210 at `00:00:07:00` and frame 208 after stepping
back to `00:00:06:29` (expected 209). With short-segment preview enabled and
**Paused segment source** visible, those positions likewise displayed frames
210 and 208 respectively. This is a two-position observation, not proof of
general frame accuracy or of the discrepancy's cause; a similar original-source
discrepancy was already documented above. The owner reported that beeps and
flashes lined up when listening around 7-10 seconds. This is subjective feedback,
not a measured synchronization test. Long-window playback switches back to the
original or full proxy, so listening during Play does not validate segment audio
playback.
The experimental status text now distinguishes paused windows from fallback
playback for longer groups.

**Integrated long-window sample (2026-12-09):** in the isolated dense-cut
project using the original recording and no full proxy, the development timing
trace recorded these individual paused seeks (times are seek/readiness):

| Segments | Seek | Video | Independent audio |
|---|---|---|---|
| Off | `00:00:04:09` → `00:00:08:09` | 341/347 ms | 16/27 ms |
| Off | `00:00:08:09` → `00:00:10:09` | 132/137 ms | 7/11 ms |
| On, window ready | `00:00:10:09` → `00:00:08:09` | 26/30 ms | 11/16 ms |
| On, window ready | `00:00:08:09` → `00:00:10:09` | 2/6 ms | 1/6 ms |

**Paused segment source** was visible at both tested positions with segments
on. The enabled pass followed the baseline, so cache and workload were not
controlled. These overlapping event intervals are not click-to-picture timings
or a general latency guarantee.

At `00:00:10:09`, preparation was still shown when the enable action returned
after approximately 2.7 seconds; the paused-segment indicator was visible at a
later observation approximately 9.9 seconds after the action began. Those
observations include desktop-control and observation overhead, may include
other nearby segment preparation, and are not an exact encoding measurement.
On Play from that position the indicator disappeared; one video seek/readiness
sample was 102/150 ms and video/audio play-promise samples were 4/5 ms. This
does not establish perceived smoothness, picture accuracy or audible sync.
In a subsequent listening check, the owner reported brief pauses that resumed
on their own: at the first transition around 17 seconds with the experiment
on, and at that and other transitions, including a series of cuts, with it
off. Audio seemed synchronized with the picture. This is subjective feedback,
not a diagnosis; playback with the experiment on uses the fallback source.

**Focused transition follow-up (2026-12-10):** the isolated comparison's first
reported cut is at timeline frame 519 (`00:00:17:09` at 30 fps): it jumps from
source-out 499 to source-in 1998. The next cut follows 21 project frames later
and jumps backward to source-in 703. With all experiments off, the normal
playback path prepares at most one upcoming video and holds for media boundary,
readiness and playback-start coordination. The previously observed outgoing
final-frame seek is one possible contributor, not an established cause of
this particular pause.

One instrumented play from `00:00:14:03` advanced past the first cut. A
snapshot at `00:00:17:11` showed the active video player's start promise at
5 ms, with seek and readiness not sampled. The trace is per-player and the
outgoing player's measurements were not captured at the boundary, so this
observation does not measure the pause or identify its cause. No timeline edit
was made. Further diagnosis needs boundary-specific evidence rather than
repeating the same snapshot.

The development-only timing trace now retains a bounded history across player
replacement, including boundary-owner holds, observed clock barriers and
playback media phases. Focused preview tests, client typecheck and affected-file
lint pass. On 2026-12-15, one traced play from `00:00:14:04` crossed the first
two cuts with preview experiments off. At frame 518, aggregate clock buffering
lasted 419 ms; at frame 519 the boundary hold lasted 8 ms and the video start
promise 4 ms. Before the next cut, frame 539 video seek/readiness took 45/46 ms
and aggregate buffering 46 ms; those intervals overlap. At frame 540 the
boundary hold was 5 ms and the video start promise 4 ms. The original 20-event
history discarded the older media events corresponding to the 419 ms hold,
so its owner and cause are not established. These are one instrumented run,
not an end-to-end pause, presentation timing or audio-sync measurement.
The history limit was increased to 100 and a bounded-retention regression was
added; 106 focused preview tests, client typecheck and affected-file lint pass.
With owner approval, a second play from `00:00:14:04` retained the earlier
events: at frame 518, the outgoing clip (timeline start 20) had a 438 ms seek,
439 ms readiness wait and 439 ms aggregate buffering. The playback path seeks
the outgoing player to its final frame when entering a non-contiguous boundary,
consistent with this observation. At frame 519 the boundary hold was 5 ms
and incoming video start 4 ms. At frame 539 the outgoing clip (timeline start
519) showed a 56 ms seek and 58 ms readiness/aggregate buffering, before the
frame 540 boundary hold and incoming start, both 4 ms. These overlapping
intervals are not additive. This supports investigating outgoing final-frame
seeks as a contributor in these runs, not a general diagnosis or proof of the
perceived pause's duration, picture presentation or audio synchronization.

On 2026-12-15 the owner reported that another conservative-candidate playback
looked seamless, but moving the playhead near a transition still loaded. An
owner-approved development-only combination now allows short-segment preview
with the conservative candidate. It retains the one-upcoming and one-final-frame
player limits, omits outgoing retention, and prepares long paused-window final
frames from the original/full proxy used for playback. Existing fallback and
readiness barriers remain. Focused synthetic tests cover source switching and
player bounds; 201 preview/control tests, client typecheck, affected-file lint
and production client build pass (existing large-chunk advisory). One earlier
focused run failed because a paused-window test observed the source before its
status label rendered; the test now waits for both. At that point real-media
benefit, picture/audio behavior and resource cost remained unverified; later
owner feedback is recorded below. It is not enabled in production.

After the owner reported that the combined experiment played through cuts but
still loaded after playhead moves, one traced seek/play sample was taken with
both controls on. Seeking from `00:00:18:26` to `00:00:14:04` initially showed
217 ms video seek and 283 ms readiness while nearby segments were preparing.
Later, with `Paused segment source` visible, the latest video seek/readiness
were 21/31 ms; those per-player values may have replaced earlier samples.
On Play, the long-window path returned to the original/full proxy, and the
trace recorded 70 ms video seek and 121 ms readiness/aggregate clock
buffering, followed by a 5 ms video start promise. These intervals overlap and
are not additive or end-to-end times. Segment preparation elapsed time,
source I/O versus decode, picture presentation and audible sync were not
measured; this single warm-state sample does not establish typical latency.
The owner interrupted the subsequent automation; playback was observed paused
at `00:00:14:14`. No further playback was attempted.

The owner approved an optional, default-off development prototype for one
additional playback-source player. While paused on a prepared long-clip
segment, it prepares the original/full proxy at the playhead and promotes it
only when mapping, position and readiness still match. Otherwise the existing
buffering fallback applies. It adds a third speculative player beyond active
layers and is not a production feature or a hardware recommendation.
Focused preview/control tests pass (207), including reuse without a repeat
seek, readiness/error fallback, one-player limit, start barrier, stale Play
completion and StrictMode reattachment; client typecheck, affected-file lint
and production client build pass (existing large-chunk advisory). An initial
StrictMode test exposed a reattachment issue that was corrected. Real-media
benefit, picture/audio acceptance and resource cost remain open.

On 2026-12-15 the owner reported that loading remained noticeable near the end
of a long clip and suggested that seeking distance or nearby cuts might
contribute. With the conservative candidate, segments and playback-source
preparation enabled, one paused seek within the first clip from `00:00:10:17`
to `00:00:11:17` showed video seek/readiness samples of 256/311 ms in the
immediate post-action observation. One same-length seek from `00:00:15:18` to
`00:00:16:18` showed 341/385 ms. Both observations showed nearby segment
preparation, and both later showed `Paused segment source`; subsequent
per-player values were overwritten. The intervals overlap, and these are not
end-to-end times. The ordered samples had uncontrolled cache and preparation
state, so they cannot establish whether proximity to the clip end, encoding,
nearby cuts or competing work caused the difference. No project edits or
resource measurements were made; tracing was turned off afterward.

In a separate earlier enabled preparation pass, 24 coarse samples of the editor,
engine, development server and their descendants observed up to 1,251 MiB summed
working set, 120% of one logical processor and one FFmpeg process. Shared
memory can be counted more than once; short-lived CPU use or processes can be
missed. There was no matched off-pass resource sample, and other applications
were running, so these numbers do not establish incremental cost or a device
budget. The owner opened the isolated copy after the automated Projects click
did not visibly navigate; no timeline edit was made.

**Working-baseline decision (2026-12-15):** the owner chose the combination of
the conservative candidate, short segments and playback-source preparation as
the current development baseline, while acknowledging room for improvement.
The earlier report described playback through cuts after initial loading with
the conservative-plus-segments combination; it does not isolate a benefit
from the additional playback-source player. The three-option combination remains
development-only and default-off. Seeking can still load, and representative
picture/audio, resource and production acceptance remain open. See the
[candidate summary and release considerations](./05-preview-and-export.md#current-playback-candidate-and-evidence).

Earlier, the owner reported the experiment looked better but an adjacent cut still
paused. In one diagnostic run, incoming preloading was ready ahead of the cut,
but the outgoing prepared frame was not used and its fallback seek waited about
440 ms. A focused StrictMode reproduction found that experimental player ref
cleanup removed its source without restoring it on reattachment. The local
prototype now restores preparation, with a focused regression; a follow-up
run selected the ready outgoing frame before that cut. At that stage owner
acceptance and audio synchronization were pending; the later single-cut
comparison is recorded above. See the
[preview acceptance notes](./13-run-and-manual-testing.md#playback-buffering-across-a-gap).

The owner approved an additional development-only experiment for repeated
transition review: prepare while paused and retain one outgoing layer within
five seconds of timeline distance, with the existing buffering fallback.
Focused mocked-media tests cover nearby rewinds, retention bounds and
invalidation. At that stage a limited read-only transport check crossed the
owner's adjacent cut twice but did not establish transition smoothness or
audio synchronization; see the later single-cut comparison above.

The owner next supplied a dense-cut test timeline and approved an experiment
with a bounded preparation window. The development-only prototype now prepares
two upcoming discontinuous groups and their nearby final frames, with up to six
speculative video elements beyond active layers. This limit is temporary;
measured device costs, transition smoothness and audio synchronization must
be evaluated before designing a user-configurable per-device limit.

See [Preview and Export: fast time-to-edit](./05-preview-and-export.md#approved-next-priority-fast-time-to-edit) for implementation boundaries, proposed latency targets, acceptance coverage and interruption risks. These remain targets, not verified long-video performance claims. The owner permitted read-only inspection of the supplied long video and testing in the currently open test project; no automatic encoding or source modification was approved.

### Properties before M4 (owner-approved)

- The preview now has a separately scrollable viewport with session-local
  view-only zoom and Fit preview; aspect, editing controls and source status
  remain outside the viewport. Existing saved clip zoom, Fit to canvas and
  export behavior are unchanged. Inline text drafts remain open when the view
  controls are used. Manual desktop acceptance, including small panes and
  editing interactions at magnification, remains pending.
- Implemented first slice: resizable Properties immediately right of Preview, with the hideable Assistant farther right; selection-driven clip info, source trim, static zoom/center/opacity and reset. Visual changes apply to video/images in preview and original-source export, autosave, support Undo/Redo and respect track locks. Older layouts receive a default properties width; existing assistant visibility is preserved. When space is tight, side panes share the available width while preserving saved preferred sizes and a usable Preview; hiding Assistant restores that room. Manual acceptance remains separate from focused local checks.
- Implemented next slice: saved forward 0.25x..4x speed on video/audio clips, pitch preservation, duration/source mapping, speed-aware trim/split, all-later same-track ripple, autosave and exact Undo/Redo. Other tracks remain fixed; still images remain 1x. Whole-frame rounding has explicit split rejection when no source boundary preserves both halves. Focused local tests include synthetic real FFmpeg frame/color/pitch checks; manual long-video acceptance remains pending. The transport speed control remains preview-only and is not exported.
- Owner-approved priority before animations: [error catalog and recovery usability](./18-error-catalog-and-recovery.md). Initial edit/save slice implemented: context-aware messages, explained safe actions, explicit not-applied rejection responses, and a bounded temporary unknown-only inbox with persistent local development tasks. Focused API/storage/recovery checks pass; manual desktop acceptance requires relaunch. Investigate/catalog/test each unknown during subsequent development; remove matching records only after verified resolution. Existing diagnostic logs remain separate. Extend the pattern to import/preview/export afterward.
- After recovery usability, design and implement entrance/exit animations, including durations and preview/export consistency (implemented; see below). Between-neighbor transitions such as crossfades were later deferred by the owner (2026-11-05); animations stay per clip. No nonfunctional animation controls are exposed.
- Implemented import recovery adoption: operation-specific catalog notices, per-file partial results, explained receipt/review controls, unknown-only durable follow-ups and specific duplicate/path/access codes. Recovery retains duplicate guards and explicit review; generic import failure envelopes still create investigation tasks. Desktop acceptance requires relaunch. Preview/export recovery adoption remains next.
- Implemented preview recovery adoption: distinct offline/permission/format/decode/network/readiness guidance, preparation/cancellation/status catalog contexts, collapsed raw details and unknown-only development follow-ups, including off-timeline optimization failures. Unconfirmed preview job requests remain gated until a successful status refresh without locking timeline editing. Guidance is outside the frame to avoid obscuring it. Owner reports the preview test walkthrough passed after relaunch (2026-11-03); the later viewport layout still needs acceptance and this is not broad codec certification.
- Implemented export recovery adoption: rejected starts, uncertain start/status/cancellation, known cleanup/duration failures and unknown background failures use contextual catalog notices and sanitized local follow-ups. Immediate replies, polling and cancellation must identify the same export attempt before adoption; lost cancellation replies prevent repeated cancellation until status is confirmed. Busy-export inspection is explicit. Help/manual guidance updated; desktop export acceptance remains pending after relaunch.
- Owner reports the export recovery walkthrough looks good (2026-11-03); this is not exhaustive failure-path or codec certification. The subsequent [export settings slice](./05-preview-and-export.md#export-settings-implemented) is implemented locally: MP4/H.264, project or selectable output fps including 60/fractional rates, aspect-preserving project/720p/1080p/4K resolution and three quality presets. Output conversion preserves project timing; resolved settings follow the attempt through recovery, and ffprobe verifies codec/size/rate/duration before publication. Focused automation is separate from pending desktop settings acceptance after relaunch. Other codecs and custom dimensions remain deferred.
- Implemented supporting [offline Help](./19-in-app-help.md) on Projects and the editor: About/version, task guides, available/limited/planned features and searchable live edit/save, import, preview and export error definitions. Development follow-up records remain separate.
- Owner reports a 1080p / 60 fps export looks good (2026-11-03). This accepts that tested output combination, not every preset, default export, cancellation or failure/recovery path.
- Owner priority update (2026-11-03): defer the dedicated unknown-error inbox review and plan animations/transitions next. Keep existing records and automatic recording intact; do not clear unresolved tasks. Investigate errors that block the active work, but do not make a broad inbox review a prerequisite for animation planning.
- Resume M4 after these owner-prioritized editing slices; demand-driven preview segments and tuning remain evidence-driven, not automatic prerequisites.

### Animation catalog - approved starter scope

**Status: implemented locally; desktop acceptance pending after relaunch (2026-11-05).** Five entrance
and five exit presets for video/still-image clips. None is a separate choice,
not one of the five. Each end has an independently selected preset and duration.

| Entrance | Stable catalog ID | Exit | Stable catalog ID |
|---|---|---|---|
| Fade in | `entrance.fade` | Fade out | `exit.fade` |
| Zoom in | `entrance.zoom` | Zoom out | `exit.zoom` |
| Slide from left | `entrance.slide-left` | Slide to left | `exit.slide-left` |
| Slide from right | `entrance.slide-right` | Slide to right | `exit.slide-right` |
| Rise from below | `entrance.rise` | Drop downward | `exit.drop` |

Use one shared animation catalog for selection, readable descriptions, defaults,
supported parameters and preset behavior/version. Persist stable IDs and versions,
not display names or UI list indexes. Preview and export must consume the same
timing/evaluation contract, rather than separately authored look-alike effects.
New presets can extend the catalog over time; existing saved presets must retain
their meaning. This animation catalog is distinct from the error catalog.

Entrance effects settle at the clip's normal appearance; exits begin there and
leave it. Preserve saved static appearance and clip speed, compose animation with
those properties, and keep effects inside the clip's timeline duration without
silently moving neighbors or changing source trims. The implemented
[timing contract](./05-preview-and-export.md#entranceexit-animation-catalog) defines
percentage-of-clip lengths (default about 0.5 seconds), smoothstep easing,
80%-to-normal zoom, off-canvas slide endpoints and non-overlapping windows.

Owner feedback (2026-11-05): percentage animation lengths on one shared two-handle
bar, appearance/speed sliders with − / + are implemented locally; Properties Trim
was removed as a duplicate of timeline edge trimming. Desktop acceptance pending.

Delivered scope and remaining boundary:

1. Shared catalog, saved schema/commands, preset/timing contract and short-clip
   duration validation are implemented.
2. Properties selection, removal/None, autosave and exact Undo/Redo are wired with
   track locks and existing recovery safeguards. Handle trim, split and speed
   edits consistently; reject or explain invalid durations rather than silently
   dropping effects.
3. Matching preview/original-source export, focused synthetic frame checks,
   Help/catalog content, rejection guidance and manual steps are implemented.
   Desktop owner acceptance is still pending.
4. Multi-zoom ranges, easing and source-relative focus picking are implemented
   locally; the owner reports basic acceptance, with detailed edge cases still
   unconfirmed. Ranges are clip-local, non-overlapping and
   scale-continuous. Timeline bars/markers select and drag ranges; Preview focus
   picking uses uncropped source coordinates. Focus panning preserves the saved
   Appearance position as its anchor. Preview and export share the same scale/focus
   evaluation; trim, speed and split preserve range motion. Version-6 single zooms
   migrate in memory to one centered Smoothstep range. See the [future-feature
   record](./10-future-features.md#multiple-zooms-per-clip-implemented-locally) and
   [manual acceptance steps](./13-run-and-manual-testing.md#zoom-range-acceptance).
5. Crossfades deferred (owner decision 2026-11-05): animations stay strictly per
   clip; a clip's exit plays, then the next clip's own entrance (or none). Neighboring
   crossfades are a much-later optional idea in [future features](./10-future-features.md#crossfades-deferred).
6. Split audio and Escape to deselect (owner-approved 2026-11-05) are implemented
   locally; desktop acceptance pending. The video clip is muted, its sound moves to a
   free or new audio track as an independent clip, in one Undo step.
7. Timeline-as-truth audio (owner decision 2026-11-05) is implemented locally;
   desktop acceptance pending. Every stacked visual clip's own sound plays in
   preview and is summed in export (previously export kept only the top clip's
   sound). Video/overlay tracks gained Mute, which silences sound but keeps the picture.
   Audio-track clips are also summed at full level (2026-11-19 fix: the final mix had
   divided every input by the clip count, making exports with many audio clips very quiet).
   Audio clips that end at the end of their file no longer replay trimmed-away audio in
   export (2026-11-19 fix: only clips running past their file loop; real-FFmpeg regression).
8. Canvas editing (owner-approved 2026-11-05) is implemented locally; the owner
   tried it on the desktop on 2026-11-05 and reported it works (general acceptance,
   not a step-by-step checklist pass). Preview placement is verified against export by a
   real-FFmpeg pixel check. Click selects the top-most picture; drag moves it;
   corner handles resize proportionally; snapping guides align to canvas edges,
   center and other pictures (Alt or the Snap toggle to bypass). Canvas edits pause
   playback first. Right-click layer order moves the clip between visual tracks
   (inserting one when needed) as one Undo step. Free resize and crop are backlog
   in [future features](./10-future-features.md#canvas-free-resize-and-crop-backlog).

9. Frame stepping (owner-approved 2026-11-09) is implemented locally; desktop
   acceptance pending. Previous/Next frame buttons and unmodified Left/Right arrows
   pause and move one project frame, bounded to the first/last included frame.
   Form controls, splitter keys and Help/Export dialogs retain keyboard behavior.
   This is navigation only, not a saved edit. The crop plan is in
      [future features](./10-future-features.md#crop-plan-2026-11-10).
      Crop interaction choices were approved on 2026-11-10: button toggle and
      right-click Crop section, Free-form or project-aspect-locked modes, Properties
      fields and canvas handles. Data/commands, rendering and controls are now
      implemented locally; desktop crop acceptance is pending. Auto-captions follow crop
      (see [Captions Concept](./15-captions-concept.md)). Free resize and multiple
      zooms remain deferred.

10. Canvas aspect controls (owner-approved 2026-11-10) are implemented locally:
       Preview offers 16:9, 9:16, 1:1 and 4:3, changing the project canvas and export
       together through `SetProjectCanvas`, with autosave and Undo/Redo. Existing clip
       edits stay unchanged and media refits. All four MP4 dimensions and fitted
       letterboxing are verified with real FFmpeg; desktop acceptance remains pending.
       Crop rendering and controls are implemented locally (items 11 and 13).

11. Saved crop rendering (2026-11-10, local) now runs before fit/transform/motion
    in both Preview and FFmpeg. Canvas bounds, hit-testing and resize snapping
    use the retained source aspect. Source-pixel rounding and asymmetric odd-pixel
    image/video crops are covered by geometry and real-export pixel tests, including
    zoom/fade and portrait/landscape canvases. Controls are described in item 13.

12. Fit to canvas (owner-approved 2026-11-10, implemented locally) is available
    beside Preview and in the picture's right-click menu. It centers the selected
    visible picture and resets base scale to 100%, preserving opacity, crop and
    effects, through the existing appearance command and history. The owner
    confirmed Fit works. The owner reported a short export looks good after the handle
    fix; this is general acceptance, not full effect/export certification.

13. Crop controls (owner-approved, implemented locally): Preview toggle and a
    right-click Crop section share Free-form/Project aspect locked modes with
    Properties. Four edges/four corners preview drafts and commit one command on
    release; Escape/cancellation discards the gesture. Properties has source-percent
    fields, Apply/Reset/Cancel draft. Lock uses source pixels and the project ratio
    on the next crop edit. Existing transforms, effects, timing and audio survive.
    Focused automation is passing; desktop and short-export crop acceptance remain
    pending. Captions infrastructure is the next planned feature after acceptance.

14. Crop interaction/menu correction (owner-requested): crop now trims edges in
    place, keeping the original source footprint/anchor in Preview and export
    instead of refitting the crop. Active Crop excludes move/resize/Appearance/Fit
    and cancels any pending transform gesture. The canvas right-click menu is a
    viewport-clamped body portal, no longer clipped by the Preview. This supersedes
    the initial crop refitting contract; saved insets are unchanged. Desktop
    acceptance of the correction remains pending.

15. Caption foundation (owner-approved, implemented locally): one plain-text
    `captionCues` lane outside media tracks, safe integer start/exclusive-end
    project frames, nonblank text up to 2000 characters and no overlap. Add/set/remove
    commands autosave with exact inverses and atomic-batch validation. Manual cues
    stay timeline-fixed through media edits; FPS adoption/change is blocked when
    cues exist. New projects/saves use schema v2; v1 loads migrate in memory with
    an explicit notice and existing backup-safe saves. Unsupported versions are
    rejected without falling back to an older backup. The owner accepted crop
    controls before starting this slice.
16. Manual caption workspace and Preview (implemented locally; owner testing
    deferred until UI availability): collapsed cue-density strip below the media
    timeline, shared zoom/scroll/playhead, chronological text list and frame-exact
    selected-cue editor. Add/apply/delete, drag move/retime, split and merge use
    confirmed autosave/Undo/Redo without changing media selection or clips.
    Preview draws saved plain multiline text with fixed styling. Editor playback
    includes later cue ends. At this slice exports remained media-only; item 17
    supersedes that limitation. Styling controls and auto-generation stay planned.
17. SRT interchange and optional burned-in captions (implemented locally; native
    acceptance pending): validated UTF-8 import, confirmed replacement as one
    Undo/Redo batch, separate saved-cue SRT download, and an off-by-default video
    export checkbox. Burn-in preserves project-frame cue timing before final
    output-rate conversion, extends trailing cues over black/silence, and cleans
    per-attempt subtitle files before publication. No AI/style controls or
    project-format migration are included.

The Animation creator prototype previews preset layouts and per-region entrance/exit
effects on a selected video or image still, or a built-in sample. The clip is shown
alone over black at the playhead, or its start if the playhead is outside it; other
layers and audio are excluded. Named layouts and regional choices can be saved,
reopened, renamed and deleted in an engine-local library; no media is stored in it.
The creator itself does not edit projects or export project media. Properties can now apply a
saved design as a project snapshot, with moving layered preview and export;
broader desktop acceptance remains pending. Arbitrary custom keyframes remain future work. Keep the catalog
data-driven and behavior versioned; do not assume a plugin framework, arbitrary
scripting or a general keyframe editor. Focused creator, modal, Help and Properties
tests passed (148), as did schema, engine and client typechecks, affected-file lint and
the client build (existing large-chunk advisory). Isolated synthetic browser checks
covered still-frame rendering and saving, reopening, renaming and deleting a design,
including an engine restart. The owner confirmed saving, reopening, renaming and
deleting a design in the desktop app; the remaining desktop and accessibility checks are pending. See
[custom animation editor](./10-future-features.md#custom-animation-editor).
The owner confirmed editing and exporting an applied design, the shared timing
bar, Undo/Redo, trimming and splitting work as expected.
Focused checks cover snapshot migration, Undo/Redo, clipboard, split, preview
integration, and synthetic FFmpeg transparency, crop, zoom, motion, segment cuts
and audio. They do not replace desktop acceptance or broad codec testing.
The subsequent safety pass confirms layout changes before clearing effects and
reconciles unconfirmed saves while preserving the draft; externally changed designs
require explicit comparison before replacement. New-format abandoned library locks
can be recovered when SQLite coordination is available and the owner is confirmed
gone. Older or unreadable locks still require support, and runtimes without SQLite
cannot reclaim locks automatically. The latest 23 focused creator/library tests
passed, including cross-process lock exclusion; the production build also passed
(with the existing large-chunk advisory). The source desktop app was
relaunched and its window and client verified responsive. The owner confirmed
that saving and reopening a design, changing its layout and animations, saving
the changes and reloading worked as expected. The owner also confirmed that
keeping the current layout preserves its choices and confirming the layout
change clears them. Desktop acceptance of conflict recovery remains pending.
An opt-in, source-development-only transparency experiment previews canvas-based
regions over a checkerboard without changing projects or saved designs. It uses a
still, not real lower tracks or moving video. The owner tried the experiment and
reported that it looks good, including animating one region while leaving another
unchanged; broader desktop and compositing checks remain open.
A separate temporary source-development preview can show one saved design on a
clip over real tracks, without changing projects or export. It uses one-sixth of
the clip per entrance/exit, a reduced-resolution canvas and no other playback
experiments. Synthetic layered-video checks passed. The owner reported that
transparency over an image background worked in the desktop app. The owner also
confirmed the moving-video, play/pause/seek, crop or zoom, clear-preview and
save/reopen reset checks. Broader desktop acceptance of persistent application
and export remains pending.
An opt-in source-development complementary-effects experiment adds temporary
per-region shake and red tint to the creator's synthetic sample. The effects
use percentages of independent entrance/exit phases and can be combined. A
separate FFmpeg path downloads only the synthetic sample; it does not change or
export a project or save effects in the animation library. The owner reported
the experiment and shared timing controls looked good, and liked the revised
perpendicular slide shake. A review fixed two-frame shakes that previously
evaluated to zero; synthetic FFmpeg and focused UI checks cover the change.
The owner subsequently reported that the shake fix and slide export tested good.
This does not complete the broader manual checklist or establish acceptance of
every short duration. Real-media preview, real-project export and gradients
remain future work.
The 2026-12-15 full JavaScript run passed 1,088 of 1,089 tests; one project API
test used a stale schema-version fixture. The corrected test file passes all
21 cases, and the full-suite rerun passed all 65 files and 1,089 tests.
Unknown-error inbox review (2026-11-05): the desktop engine data directory has no
inbox file, so no unknown error has ever been recorded (a missing file reads as an
empty list; any record or resolution would create it). Nothing to investigate;
automatic recording stays enabled for future unknowns.

**Done when:** the invariants hold under a command test suite and the editing flows feel reliable.

## M4 - Conversational assistant
- Ollama streaming chat through the engine.
- System prompt for editing guidance, a conversational-only toggle.
- Component readiness display for Ollama.

**Done when:** chat works and the assistant cannot modify the project.

## M5 - Action proposals
- Versioned action schema and engine validation.
- Action card UI with confirmation.
- Command execution path from the card, AI label in undo history.
- Prompt evaluation set for valid, ambiguous and invalid requests.

**Done when:** a valid request produces a correct action card, and invalid ones produce clear errors without side effects. Execution can be tested against a stubbed analysis.

## M6 - Jump-cut candidates
- Python vision service with CLIP scoring.
- Analysis job with progress and cancel, score caching.
- Window building, edit list candidate, preview rendering.
- Candidate review UI with sensitivity control, then `InsertSequence`.
- Labelled evaluation clips for tuning.

**Done when:** the keycap example produces a reviewable candidate that can be inserted into the timeline with one undo step.
