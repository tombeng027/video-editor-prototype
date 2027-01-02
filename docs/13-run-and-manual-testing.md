# 13. Running and Manual Testing

## Diagnostic Recorder acceptance

1. Open a disposable project in a source development build. Enable Show
   developer tools in Settings. Open Developer tools and use arrow keys
   to reach Recorder. Capture must start off.
2. Start recording. Close the dock, seek to two known frames and use Add
   marker at each. Check elapsed time and Stop at narrow and desktop sizes.
   Stop and reopen Recorder. Verify marker order and frames in the summary.
3. Compare Copy summary with the visible text using synthetic data. Deny
   clipboard access and verify manual selection remains possible.
4. Cancel clearing, then confirm clearing. Start again, hide developer
   tools in Help, then re-enable them. Check the report froze without
   resuming. Choose Projects and stay, then discard and leave. Reopen a
   different project and confirm there is no previous report.
5. Start a fresh session. Select a cropped video, apply a diagonal Slide,
   scrub to a known frame, play past the exit, pause and stop capture.
   Check the selection, animation and matching outcome, one seek per
   completed scrub and the transport events. A normal run need not stall.
   If a timeout occurs, retry before stopping. Check the player, frames,
   bookmark and order of events. Verify no filenames or design names appear.
6. Repeat the same playback and drag sequence with recording off and on,
   with the dock closed and open. Record frame progress, audible differences,
   input response and any resource concerns. Compare project edits and output.
7. In the production client confirm only Follow-ups is offered. Desktop
   package verification remains separate.

## Help acceptance

- Search for Crop, Ctrl+Y and Clip volume. Compare the suggested controls
  with a visual clip containing audio. Check the Bounce controls, Zoom in
  starting scale and Zoom out ending scale against Properties.
- Compare Burn into MP4 and Include in SRT independently using a colored
  subtitle and visible title. Verify color on the burned MP4, a plain SRT,
  and no subtitle in the MP4 with burn-in off. Check the older single lane
  separately if available.

- Open Help without a project. In How to use, follow Your first video.
  Search for SRT from Timeline, expand a match, try an unmatched query
  and clear it. Confirm the previous category returns.
- In a narrow window use the category selector. In both themes use Tab
  and Enter or Space to open and close topics. Check that steps wrap
  and the split illustration stays readable.
- In Animation catalog, play an entrance, switch to an exit, stop it,
  then leave the tab during playback. Only one example should move.
  Reopening starts idle. Confirm the project and playhead stay unchanged.
- Find PREVIEW_READY_TIMEOUT in Errors & troubleshooting. Verify recovery
  instructions remain visible. Check report draft protection with a
  synthetic unsaved report before closing.

## Export Manager acceptance

Use a disposable project containing video, a visible Text title and two
subtitle tracks. Keep a previous export for comparison.

1. Open Export. Check project dimensions, frame rate, duration, destination
   and one planned MP4. Turn on Burn in captions and clear both per-track
   burn choices. Confirm zero subtitle cues and a visible title in the MP4.
2. Select both tracks for burn-in and separate SRT. Verify one MP4 plus
   one combined SRT, then one MP4 plus two track files. Include only the
   two subtitle tracks in SRT. Compare timestamps and the burned picture.
3. Clear Include MP4. Confirm subtitle-only output with no video duration.
   Export, then re-enable MP4. Check Last attempt remains subtitle-only
   while Next export changes. Reveal the files and verify previous
   outputs are untouched.
4. At a compact width, tab through all options, review warnings and
   reach the actions. Cancel a longer job, wait for cleanup and retry
   once. Check Close restores focus. Do not simulate faults on real work.

Automated companion checks cover stale reviews, a lost start response,
a recovered job without delivery choices and cancellation. The isolated
desktop smoke uses synthetic files and injects a worker failure. Run
`node apps/desktop/scripts/dialogue/smoke.mjs --delivery` from the repo root.

## Motion controls acceptance

Save and close the app. Run `powershell -ExecutionPolicy Bypass -File scripts\start-app.ps1`
from the repository root. Use a disposable project with a six-second cropped,
resized and off-center visual clip over a contrasting background.

Start a few frames before the animated clip and play past its end. Repeat
with Zoom, Fade and diagonal Slide. Confirm the playhead advances past
five seconds without needing Retry. Keep Pop and Bounce as controls.

If playback times out, use Copy error details before Retry. Leave tracing
off for the baseline. Record the active direction, duration and distance.
For Slide compare no motion, entrance only, exit only and both from the
same start point. Note any intermittent stall even if retry succeeds.

1. Set Pop entrance overshoot to 20% and exit to 0%. Only the entrance
   overshoots. Try Zoom at 0% and 80%. The crop center stays fixed.
2. Slide from top right at 100% then 50%. The first starts completely
   outside the canvas, the second halfway there. Slide out to the left.
   Compare Linear and Ease out. Timing endpoints stay fixed.
3. Set clip opacity to 60%. Fade out to 50%. The last visible frame
   should be at 30% opacity. Try Bounce in with Pop out and check the
   landing against the edited position. Undo and redo.
4. In Motion Lab use two regions with different directions. Drag a
   distance slider, undo once and redo. Save as new, export .ubeanim,
   review and import under a distinct name. Apply to the edited clip.
   Change length and check that both regions retain their settings.
5. Reopen the project and compare preview with a short MP4, including
   the first and last frames. If available, open an older design and
   check that untouched settings still play as before.

Record any discrepancy with the phase, values and frame where it appears.

### Theme review

Save your work and close the editor. From the repository root run

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-app.ps1
```

This launches the regular development app with its usual profile and
projects. Edits and autosave are live. Theme preferences are profile-local.

- [ ] In Settings → Appearance select Light and a different accent. Check
  Home and New Project, then cancel. Reopen normally to check
  the loading screen, title bar and restored colors.
- [ ] Open real footage. Switch between Light and Dark at desktop, compact
  and portrait sizes. Check the picture, selected clip, Text & Subtitles,
  drawers over light and dark footage, the Application menu and Help.
- [ ] Check Follow system against Windows. Reset theme and accent should
  restore Dark and Purple while retaining the startup window preference.

No switch is required. The existing profile retains colors chosen during
review. A new profile starts with Ube Dark and Purple.

### Adaptive workspace

- [ ] On Windows launch from the usual script. On Home and Editor drag
  empty header space, double-click to maximize and restore, try Windows
  snapping and check window buttons at 100% and 125% display scaling.
  Tap Alt to open the native menu, dismiss with Escape and try Alt+Tab.
- [ ] Resize with a long project name. Verify save state, Undo, Redo and
  Export remain reachable without horizontal header scrolling. Open the
  Application menu with Enter, navigate with arrows and return with Escape.
  Verify Settings, Help, diagnostics and return to Projects with a draft.
- [ ] In compact mode switch Assets and Properties above the right dock.
  Collapse it and reopen either from the right of Preview.

- [ ] Resize a landscape project from a wide desktop through 960×720 to
  600×900, then back. Verify panel controls, timeline access, selection,
  draft values, saved widths and normal editing during repeated switches.
- [ ] Open Assets on the left and Properties on the right, one at a time.
  Adjust opacity over bright and dark footage. Check readable inputs,
  no click-through, drag from Assets to the timeline and stable Preview size.
- [ ] Hold Peek with mouse or keyboard, release outside or switch windows.
  Verify restoration. Reopen the editor to check each opacity, then Reset
  layout for 95% Assets and 85% Properties. Verify export is unaffected.

### Crop selection

Place a centered title across a smaller picture and overlap a second
picture. Select the smaller picture on the timeline and enter Crop.
Click inside the picture over the title. Selection must stay put without
creating an Undo step. Right-click inside to check the crop constraint.
Drag a handle under the title, then press Escape. Repeat and release to
commit, then Undo once. Check that clicking the title outside the crop,
selecting a timeline clip and returning to normal canvas selection after
exiting Crop all work. Repeat with the overlapping track locked.

### Subtitle foreground color

Import Harbor as Subtitles in a disposable project. Seek to 5 seconds
where two speakers overlap. Select one saved line and open Typography in
Properties. Choose green. The other line should stay white. Reset color,
Undo and Redo should affect only the selected cue. Lock the track and
check that the color control is disabled. Reopen after saving a color.
For automated output verification run
`node apps/desktop/scripts/dialogue/smoke.mjs --delivery` from the editor
root. It checks decoded MP4 colors and compares SRT bytes before and after.

### Timed text gestures and removal

With two unlocked subtitle rows, select a cue in the second row and open
Text & Subtitles. Verify the destination follows selection. Click + Subtitle on
the first row. Confirm the new line appears there and the existing cue
stays intact. Rename and lock the second row from its header. Check that
only its editing actions are blocked. Expand Timing in Properties to edit
frames. Verify the three-dot menu targets just that row.

1. Import Harbor as Subtitles. Drag a cue across another, then trim each
   edge. Expect only the selected cue to change. Zoom in for handles on
   clips narrower than 24 px. Escape or lost capture must cancel the edit.
2. Open a populated Text or Subtitle track menu. Check name, count and
   initial Cancel focus. Cancel and verify all items remain. Locked rows
   must reject removal. Confirm and Undo once to restore the complete row.
3. Check a second row and the SRT asset remain unchanged. Visual and audio
   tracks with clips still require individual clip removal.

### Reusable SRT assets

1. In a disposable 30 fps project choose Assets → Add SRT and select
   [Harbor.srt](samples/Harbor.srt). Expect one card and no new clips.
2. Right-click → Add to timeline and cancel. Drag to the ruler near the
   end. Review should still use original times. Confirm eight clips across
   three new Text tracks (6, 1, 1). Undo should leave the asset available.
3. Drop on an unlocked Text row containing one manual clip at frame zero.
   Check the proposed existing row and overlap notice. Confirm nine clips
   on one track. Undo keeps the manual clip. Redo and reopen preserve all
   nine. Locked and media rows must reject placement.
4. Remove the asset after placement. Check clips remain editable. Undo,
   close and reopen the project. The card and clips should return together.
   Keep the subtitles directory when moving the project.

Try [Harbor.srt](samples/Harbor.srt) with a 30 fps project and a video of
at least 19 seconds. The lines are synthetic, independent of the audio.
Use Assets > SRT options > Import once without saving a copy > Text > New tracks as needed. Review eight
clips in Harbor 1, 2 and 3 (6, 1 and 1). At 5.5 seconds three cues are
active. At 6 seconds only Leo remains. Check the two-line cue at 10 seconds.
Text may coincide in Preview until repositioned. Undo once to remove all
three rows. Cancel a second review to check that nothing is added.

[Back to index](./README.md)

How to launch the prototype on a Windows PC and walk through the manual test checklist. Update the checklist as each slice lands.

## Unified Text and Dialogue

Use disposable data. Local checks on 2026-12-22 used Electron at 1152 × 720
with synthetic media. Owner acceptance and packaged desktop testing are open.

1. Verify only Visual, Audio and Text appear in Add track. In Properties
   open Text & Subtitles, select a text clip, edit it, then select a subtitle on the
   timeline. Verify a single save and one active editor. Delete the subtitle
   from the toolbar and Undo. Verify a locked subtitle cannot be deleted.
2. Import a UTF-8 SRT with overlapping lines and existing edits. Check timing,
   track names and preserved counts. Cancel leaves the list intact. Repeat with
   grouping, confirm, Undo, Redo and reopen. Verify the original entries remain.
3. Try importing into a locked track or an occupied interval. Choose a fresh
   track to preserve both. For Text choose New tracks as needed with
   [1,4), [3,6), [5,8), [9,12) seconds in any order. Check two numbered
   rows with 3 and 1 clips. Cancel, then confirm a fresh review. Match
   timeline order to review, Undo once, Redo and reopen. Existing text
   stays intact. A single explicit target must reject overlapping cues.
4. Choose MP4, Burn in captions and Combined SRT. Review overlap warnings
   and inspect both files. Disable MP4 for subtitles alone. Choose per-track
   files and compare numbered suffixes with the review order.
5. Run `node apps/desktop/scripts/dialogue/smoke.mjs --delivery` for a
   disposable desktop/FFmpeg check of cancellation, forced window loss,
   cleanup, successful retry, decoded caption boundaries and SRT delivery.
   One failure diagnostic is expected from the forced loss.

The development UI run passed Title input, switching, track and cue creation,
Undo, import cancellation, speaker grouping, Undo/Redo, reopen and combined
delivery. Separate live engine requests on the disposable media project took
3/6/8 ms for review/save/Undo with 100 cues and 13/12/14 ms with 1,000.
These are single local observations excluding list rendering. Two in-memory
cycles of eight 500-cue imports each used 15,380 KiB of Node heap after GC
with history present and 14,674 then 14,720 KiB after Undo and disposal.
These small synthetic samples do not establish a maximum project size.

### Isolated Dialogue measurement

From the repository root run `node apps/desktop/scripts/dialogue/smoke.mjs`
with the workspace dependencies, Electron and FFmpeg with libx264 on PATH.
It builds disposable bundles and a temporary profile. It needs no project
or running editor.
Expect success, cancellation, worker loss, stale reply, image transfer loss
and successful composition. Each case must settle in the engine child and
leave no open worker window.

Run `node apps/desktop/scripts/dialogue/smoke.mjs --conversion` for the
isolated advanced frame-rate checks. Expect eight decoded sequences
(`1` means visible, `0` absent) and “Dialogue conversion passed”.
Each case checks the output frame count, cue visibility and warning
against the selected rate. Add `--stream` to also run stream comparisons.
The fixture expects the Windows default Arial Bold metrics. The disposable
preload also checks six portrait layouts, actual text and shadow pixels,
transparent guard edges, an empty row, stale dimensions and canvas release.
The dedicated child writes two raw images, encodes a synthetic MP4 and
checks all seven decoded frames. The launcher removes its temporary folder
on exit. It never opens a real project or enables live export.

For the separate [bounded composition experiment](15-captions-concept.md#c45h-bounded-composition-experiment),
run `node apps/desktop/scripts/dialogue/smoke.mjs --stream`. It builds the
two-input reference and compares the per-frame and [boundary-only streams](15-captions-concept.md#c45i-boundary-only-streaming).
Use FFmpeg with `-/filter_complex` support. Expect eight metric records,
two cancellation checks and “Dialogue stream passed”. The `selected` field
should be `per-frame` for the two dense cases and `boundary` for the other six.
`bytes` is the reusable strip size, `peak` counts retained active RGBA
payloads and `pipeBytes` counts all image bytes written. Compare with the
nested `sparse` values. `graphBytes` counts the filter description.
These exclude process overhead. Both streams must match timestamps and
frame hashes. Only the portrait case also compares decoded MP4 luma.

### Editing hints

- [ ] Hover for one second on entrance and exit handles. Verify passing over them briefly shows no hint. Check that right lengthens the entrance and left lengthens the exit. Start a drag before and after a hint appears. It should disappear without blocking the drag.
- [ ] Check timeline trim, canvas resize and crop, and Motion Lab controls. Focus a slider with Tab, dismiss the hint with Escape and adjust with the arrows.
- [ ] Turn off Show tooltips under Settings → Appearance. Check both Split and the handles, then reopen the app. Restore the preference. Errors and control labels should remain available throughout.

### Motion Lab

- [ ] Source build only. In Developer tools → Experiments → Open Bounce sample, play at 1× and 0.25×. Keep Drop height at 20%. At 0% Bounciness the picture lands without rebounding. At 50% check 6% and 2% rebounds and rest from frame 20. At 100% check five rebounds (16%, 12%, 6%, 3%, 1.5%) and rest from frame 50. Check the count reads one rebound at 25% and zero when Drop height is zero. Changing Bounciness should show the first peak. Set Drop height to 0% for no movement and 40% to check framing. Reopen to confirm the 20% and 50% defaults. Pop should retain its 8% default.

- [ ] Source build only. Enable Settings → Developer → Show developer tools. In the editor open Developer tools → Experiments → Open Pop sample. Play at normal speed and 0.25×. Adjust Overshoot from 0% to 20%. Check the peak stays centered and Play restarts after the adjustment. Exit should jump to the return motion. Close and reopen to verify the 8% default returns without changing the project or library.

- [ ] In Properties → Animations select Custom animations and a design with both phases on a cropped video. Set entrance to 30% and exit to 20%. Preview entrance should pause at clip start. Preview exit should pause 80% through the clip, rounded to frames. Play or scrub to check other layers and the crop. End preview should restore the original look without a save or Undo entry.
- [ ] Change timing while previewing, collapse Animations or switch clips. Verify no stale preview. Check that locked tracks and sub-two-frame phases cannot start a preview.
- [ ] In Import preset review step forward, change speed, toggle Loop and scrub. Close the review. The Motion Lab sample position and settings should remain unchanged.

- [ ] With an unsaved design open, choose Library → Import preset. Cancel once, then select a previously exported .ubeanim. Play and scrub, check each region and verify the proposed name is unique. Close review and check the draft, selected region, playhead, Undo and library contents are unchanged.
- [ ] Review again and choose Add to library once. Verify one new entry and the original unsaved draft. Choose Open design and cancel the discard prompt. Check that the draft remains. Save your work before switching designs.
- [ ] Reopen Motion Lab and verify the saved entry persists. Re-export it into a separate folder and import into a second test profile. Check the layout, timing and effects. Review the same file again and verify a unique suggested name without overwriting the original.
- [ ] Choose a truncated copy of a preset. Check the recovery message, close review, and reopen the intact file. Never modify the original to test a failure.

- [ ] In the desktop Library select a saved design and choose Export preset. Check the filename, cancel and confirm no file appeared. Export to a disposable .ubeanim file and choose it again. Decline the native overwrite prompt and verify the original remains intact. Repeat and accept replacement.
- [ ] Edit a loaded design. Export saved version must leave your draft unchanged. Save first must save the edits before opening the file picker. Canceling that picker leaves the library save intact. Exporting another selected design must leave the current draft alone.

- [ ] Open Motion Lab with and without a clip selected. Load a saved Fade or Slide entrance. The built-in scene should remain visible. Play should include the entrance. Load again, scrub to Hold and confirm Play starts at the chosen frame.

- [ ] Choose quarters and Zoom in on region 2 of the built-in scene. Add entrance Tint and Shake. Step one frame, vary duration and compare during the first half-second. Check Copy to all, Reset region and Undo. Save and reopen to confirm both effects and durations persist.
- [ ] Apply to a copy of a project. Compare the entrance and exit in playback and export, including across another track’s cut. Split the clip, verify the matching effects on each side and Undo. Reopen the project after changing the library design and verify the applied copy remains intact.

- [ ] Resize the same draft through 1440 × 900, 900 × 680 and 600 × 740. Open Library and Properties where collapsed. Release Hold to peek and close the drawer with Escape. Check draft retention and focus.
- [ ] Play at half and double speed. Scrub while playing and verify playback pauses. Step to both ends and test Loop. Confirm the project playhead stays put.
- [ ] Copy effects to all regions, reset one and change layout. Undo each step and redo. Search saved designs, cancel a dirty load and verify the draft survives. Confirm loading another design clears local history.

- [ ] Open Motion Lab from the editor. Choose whole, vertical halves, horizontal halves and four quarters; select each region and assign different entrance and exit effects.
- [ ] With Properties → Animations → Custom animations open, save a new design in Motion Lab. Close it and verify the new option appears without manual refresh. Check the existing selection and timing before choosing Apply animations. Confirm Undo restores the previous clip animation.
- [ ] Play the three-second sample and verify regions move independently across the frame. Pause, resume and restart. Changing layouts with assigned effects requires confirmation before resetting them; cancel preserves the current choices.
- [ ] In a source build with developer tools enabled, select an image or video clip and position the playhead inside it before opening the creator. Confirm the still shows the clip's saved crop, placement, opacity, zoom and existing animation at that frame over black, without other tracks or audio. A playhead outside the clip uses its start and reports that fallback.
- [ ] In a source development build, enable Show developer tools and reopen the creator with a visual clip selected. Turn on Preview transparent regions: the checkerboard represents transparent canvas areas, including around a small or partially transparent clip. Divide the canvas, play regional effects and confirm they move over the checkerboard; the selected clip remains a still and no real lower tracks are shown. Turn the experiment off to restore black, or close and reopen the creator to confirm it resets. It must not change the project or saved design. The experiment is unavailable in production builds.
- [ ] With Show developer tools enabled in a source development build, verify normal Motion Lab has no complementary checkbox. Close it and choose Developer tools → Experiments → Open Shake and Tint sample. The geometric synthetic picture has transparent areas over a dark background. Assign base entrance and exit effects to different regions; use the shared Shake and Tint bars to independently set each phase to 0, 50 and 100 percent, including both effects together. The left handle measures the entrance and the right handle the exit, each within its own phase; verify dragging, arrow keys and both handles at the midpoint. Only phases with base animations have handles. Entrance effects start at the phase's outer edge and exit effects end at its outer edge; nonzero durations round to at least two frames. Play, pause and restart. Download Export synthetic sample and compare the MP4 against the preview at both ends, including moving transparent edges and unchanged regions. The sample is synthetic, silent, three seconds at 30 fps; it does not export project media or real tracks. Save a design and verify only its base animations persist. Relaunch the sample or load a design and verify complementary choices reset. Reopen regular Motion Lab and check the selected clip is restored. Hide developer tools while active: controls disappear without disabling the effect; re-enable them to restore controls. The experiment is unavailable in production builds and is not included in real project preview or export.
  The source desktop launcher enables the synthetic export route; when launching the engine separately, set `$env:VE_EXPERIMENTAL_COMPLEMENTARY='1'` before `pnpm dev:engine`.
  For left/right slides, shake should move vertically in preview and export; for rise/drop, fade and zoom it remains horizontal. Very short, edge-anchored effects may occur while the picture is offscreen or be difficult to see.
- [ ] In a source development build and a disposable project, add visual clips on two tracks. Select the upper clip, pause, open Developer tools > Experiments, load saved designs and choose one for Preview on selected clip. Play or seek: independently animated canvas regions should reveal the lower track while untouched regions retain the upper clip; test moving video as well as stills. The temporary preview replaces any regular animation visually and each entrance or exit lasts one-sixth of the clip. Crop, placement, opacity and zoom are rendered before canvas division. Clear the preview to restore the normal picture and verify save/reopen and export remain unchanged. Other playback experiments are switched off while this preview is active. The experiment resets on reload, uses a reduced-resolution canvas, may be slower or less frame-accurate, and is unavailable in production builds.
- [ ] Try a portrait project, each division and the built-in sample. Confirm changing regions preserves the picture and effects move independently. For unavailable media, verify the error and retry/sample choices; a failed optimized video may also be retried using the original.
- [ ] Enter a name, save a regional design, close and reopen the creator, and load it. Verify every region's choices; rename using Save changes and confirm deletion leaves the open draft intact. Closing or loading another design with unsaved edits opens a centered warning; Keep editing/Keep draft and Escape preserve the draft, while the red discard button proceeds. Check this while scrolled down as well.
- [ ] Confirm saved library designs are local to the engine data and remain after an app restart. Closing the creator alone must not change the selected clip, project, undo history or export.
- [ ] If a library update is unconfirmed, reload without closing the creator; the draft remains open. If the saved version changed elsewhere, compare both versions before explicitly replacing it, or save the draft under a new name.
- [ ] Check small-window layout, region-button keyboard focus and modal close/focus restoration.
- [ ] Use a **disposable project copy and media**. Apply a saved design in Properties > Animations > Custom animations, with different entrance and exit percentages. Check the shared timing bar by dragging and using the keyboard when the handles meet; a design with only one phase shows only that handle. Switching modes alone must not edit the project; Apply replaces the previous animation and Undo/Redo restores each mode. Test locked tracks, removal, copy/paste, trim, speed and split. Split keeps entrances left and exits right.
- [ ] Put moving video above another visual track. Test each layout, mixed animated/unanimated regions, transparency, crop, placement, opacity and zoom. Play, pause and seek; compare exported frames and audio against preview, including when another clip starts or ends mid-animation. Preview uses reduced resolution and may differ in playback smoothness.
- [ ] Save and reopen the project, rename or delete its library design and verify the applied snapshot remains unchanged. Save writes project schema 9. Keep a separate pre-test copy for older builds.
- [ ] Open a disposable v8 project with a title and captions. Verify the migration notice and unchanged files before editing. Edit a caption, reopen and verify text, timing and title styling. Confirm the v9 file has one Dialogue row, no speakers and no top-level captionCues. Check the original is in the backup after the first save and expect rotation on the second.

### Cancel a media trim

- [ ] In a disposable project, select a media clip. Drag the right edge inward
  until the width changes. Press Escape while holding the mouse button.
  The original width and selection should remain after release, with no new
  Undo step. Repeat with the left edge and check edge scrolling stops.
- [ ] Perform a normal trim immediately afterwards. Verify it commits once,
  Undo restores the original and Escape outside a drag still deselects.
  If native capture is interrupted, check the draft clears before release.

### Timeline control descriptions

- [ ] Hover and keyboard-focus Split, Delete, Copy and Paste in an isolated project. Descriptions should remain readable near window edges, be hoverable, and close with Escape without running an editor shortcut. Moving the pointer off a control and its description closes it immediately; keyboard focus keeps it visible.
- [ ] With no clip selected, focus or hover the unavailable Delete and Copy controls. Their descriptions should explain the missing selection; disabled actions must not run.
- [ ] At a small window size and with developer tools open, check descriptions are not clipped and do not obscure unrelated controls permanently. Other buttons still use their existing labels or native hover text.

### Settings acceptance

- [ ] Focus a section button and use arrows, Home and End. Check focus, active section and scrolling.
- [ ] Under Appearance, edit a custom width. Switch to Timeline and back. The draft and unsaved warning should remain. Close without saving and reopen to confirm the original choice remains. After saving and relaunching, verify the window changed and project dimensions did not.
- [ ] From Projects and the editor, open Settings and check Media, Timeline, Appearance and Developer navigation at a small window size, Tab/Shift+Tab, Escape and focus restoration.
- [ ] In Remember last window, close normally on a secondary display and relaunch. Verify size, position and maximize/restore. Disconnect that display or change scaling and check the header stays reachable. Never reopen minimized.
- [ ] Choose Automatic, Maximized and Custom size in turn. Save custom dimensions. Verify the current workspace stays put, the next launch honors the choice and the project resolution stays unchanged.
- [ ] Choose Copy under Media, open a test project and check that Assets selects copying. Change the Assets checkbox and verify it does not change the saved default. Changing the default updates the Assets choice; an import already started retains its original choice.
- [ ] In Settings > Timeline, turn Follow playhead by default off. The open timeline keeps its current choice; reopen a test project and confirm follow starts off. Enable the timeline button and confirm playback follows without changing the saved default.
- [ ] Toggle Show developer tools in Settings and confirm the same value appears in Help and controls the editor status-bar button. Hiding it does not disable experiments or error recording.
- [ ] Reopen the app in the same profile to check persistence; development and production profiles are independent. Use a disposable profile for storage-error checks, not a real profile.

### Modal interaction acceptance

With an isolated test project, verify Create and Export keep Tab/Shift+Tab inside the dialog and block background pointer/keyboard edits. Cancel/Escape should close an idle dialog and restore its opener focus. During creation, all fields and Cancel stay disabled and Creating explains the non-cancellable request; a failure permits retry and a successful response opens exactly the committed project. During export start preflight and running export, Escape/Close must not dismiss it; Cancel export remains available while running. Picker failure should show `FOLDER_PICK_FAILED` and unlock retry. Do not use user projects to inject failures. General network deadlines, export polling/cancel errors and real picker acceptance remain separate backlog checks.

**Latest manual report (2026-12-01):** the owner reports that Tab stays inside
an idle Export dialog and Escape closes it. This supersedes the earlier failure
for those checks only. Create, Shift+Tab, focus restoration, background input and
running-export behavior still need their own acceptance; component tests are not
proof of every native focus path.

### Project format notice acceptance

- [ ] Open a copy of a version-1 project. Project format information should
  name the opened project and explain the in-memory migration without looking
  like a failed edit.
- [ ] Dismiss migration notice. Only that notice disappears; other warnings
  remain, no save is triggered and the timeline is unchanged.
- [ ] Close and open a different project: the old notice must not appear.
  Reopen a still-version-1 project: its notice should appear again. Do not use
  an older app to open a project already saved as version 6.

### Editable Text track acceptance

- [ ] In Text Properties, focus the first formatting button. Shift+Tab into
  Text content and check for a complete blue outline. Tab back out and verify
  the outline clears without changing formatting or Preview. Lock the track
  and check the field stays read-only. Unlock and edit on the canvas to
  confirm the Properties outline does not appear there.

Use an isolated project and a build containing the schema-6 Text backgrounds.
The schema-6 production app has been relaunched and the production smoke passed.
An isolated project confirmed that applied background settings survive
navigating away and reopening. Owner desktop/font/layout acceptance remains
pending; automated checks are not a substitute for that review.
The owner's basic rich-text report was "this looks awesome"; individual
save/reopen/export and edge-case checks below still need explicit acceptance.

**Isolated production smoke (2026-12-02):** enabled a background on the default
text clip, set color to RGB 32/64/96, opacity to 0.4 and padding to 14 px, then
applied the edit. After navigating to Projects and reopening the temporary test
project, the clip retained all three values and the enabled background. The
production app remains open on this isolated project; the ZIP was not rebuilt.

- [ ] Check the three-dot menus on visual, audio and title rows. Verify visual and
  title move boundaries, disabled removal on locked or occupied rows,
  Escape returning focus, and no playhead jump. Reorder a visual row and undo. Check that
  + Text, visibility, lock and mute fit without clipping and that a blank
  title track name shows validation without covering the next row.
- [ ] At 960 and 1123 px wide, verify the entire Add track label and arrow
  fit between Split audio and Speed. Create Visual, Audio and Text tracks
  in turn and undo each creation.
- [ ] On a project with saved subtitle rows, open the three dots on a row,
  lock it, unlock it and remove an empty row. Confirm no timeline resizing.
  Open Text & Subtitles, select a text clip and verify its content stays in
  Properties while toggling all six groups and closing the list.
- [ ] Open Add track. Check arrow navigation, Escape and focus return.
- [ ] Choose Add track > Text, move the playhead and choose + Text. A three-second text
  object appears there; select it and edit multiline text, font, size, color,
  bold/italic and alignment. Verify typing and formatting preview together.
  Leave the editor and its toolbar or press Ctrl+Enter to save one Undo step.
  Escape cancels unfinished typing. Tabbing through unchanged controls adds
  no history. Font, alignment, final color and toggles save directly.
- [ ] Switch clips while typing, then return and check the saved words. Click
  Export while typing and confirm the exported title includes the final edit.
  Try 401 for font size. Verify Change not applied, preserved input and blocked
  export and clip switching. Correct to 78 and leave the field or press Enter.
  Check Undo/Redo. Edit start and duration together, then change only the
  destination track. Check that a rejected overlap retains input for correction.
- [ ] Drag text in Preview, then drag its corner handle horizontally to resize.
  Check normalized position/scale in Properties. Cancel an unfinished drag with
  Escape; verify nothing saves. Check portrait and landscape canvas shapes.
- [ ] Check the dashed selection border/rounded handle at different Preview
  widths and text scales. Lower text opacity to zero: selection controls should
  remain visible. Lock the row: the outline becomes muted/dashed and the handle
  disappears. Bold/Italic should sit side by side as toggle buttons with clear
  pressed/mixed/focus states and disabled styling while locked.
- [ ] Double-click the Preview textbox: verify a blinking caret, native word
  selection, multiline typing and plain-text paste. Enter inserts a newline;
  Ctrl+Enter or an outside click saves exactly one Undo step; Undo/Redo restores
  the exact content. Escape cancels. Space, S, Delete, arrow keys and clipboard/
  native text Undo must not trigger timeline actions. While typing, dragging
  selects words rather than moving the object; Properties edits are disabled.
  Blank/control-character content shows guidance without saving. Locked rows
  cannot enter inline editing; seeking outside the clip cancels an inline draft.
  Check wrapping, caret and selection at multiple Preview widths/text scales,
  including trailing newlines and transparent text.
- [ ] In both the canvas and Properties editor, highlight only a middle word
  and toggle Bold/Italic using the local toolbar and Ctrl+B/Ctrl+I. Only that
  range should change; mixed selections show a dashed button state, and
  applying a mixed format should make the selected range uniformly formatted.
  At a collapsed caret, toggles affect the next typed characters instead.
  Select all to format the complete object. Check text-local Undo/Redo before
  committing, then project Undo/Redo after committing. Opening/closing an
  unchanged editor must not add an edit, including formatted multiline text.
- [ ] Paste formatted words: bold/italic survive, unsupported fonts/colors/
  underline do not. Check blank paragraphs, trailing newlines and soft breaks.
  Properties editing, changing font/size/color, clip copy/paste/split,
  save/reopen and a short export must retain the formatted word ranges.
- [ ] Enable Outline; change color/width. Enable Shadow; change color/opacity/
  blur and try positive, negative and fractional offsets. Preview changes while
  typing. Enter or leaving the field saves one Undo step and Undo/Redo
  restores exact settings. Disabling removes the effect; re-enabling uses defaults.
  Effects apply to all words without changing existing Bold/Italic ranges.
  Check scaled/transparent text, disabled controls while locked/typing and clean
  inline toolbar borders (no inherited text effects). Invalid bounds cannot save.
  Copy/paste, split, save/reopen and short exports should preserve effects.
  Stack Text rows and enable SRT burn-in to check effects stay on their own layer.
  Font/edge/blur rendering may differ slightly between Preview and export.
- [ ] Enable Background. Change color, opacity and padding; verify the box fits
  each line's content instead of filling the configured Text-box width. Use
  multiline and wrapped text, left/center/right alignment, mixed bold/italic,
  scale and opacity. Check the box doesn't obscure its text or toolbar.
  Undo/Redo, copy/paste, split, save/reopen and short export should
  preserve it; compare Preview and export and note font/wrapping differences.
- [ ] Move/trim text on the shared timeline; move between Text rows. Exact
  frame fields should agree. Overlap rejects without moving any neighbors.
  Split at an interior frame, delete a half and Undo/Redo each operation.
- [ ] Copy saved text, seek to a gap and paste. Check every saved style and
  position. Pasting over an occupied interval offers Cancel/new Text row;
  cancellation changes nothing and new-row paste undoes in one step.
- [ ] Rename/reorder/show/hide/lock Text rows. Text ordering never crosses media;
  locks prevent clip edits and empty-row removal, but permit visibility/unlock.
  Remove an empty row and Undo it.
- [ ] Export a text-only project with Burn in captions off. Text must appear
  over black with silence. Add video/images and multiple Text layers: all Text
  stays above media. Enable SRT burn-in: subtitles stay above Text. Hidden Text
  does not draw; its duration remains. Review font fallback/wrapping.
- [ ] Close/reopen to verify saved text/style/timing. Open copies of v1 and v2
  projects, plus v3/v4/v5 projects containing Text: migration leaves files unchanged
  until a normal save, which writes v9 for these fixtures without managed SRT
  sources and retains the old validated main as backup.
  Never test backward opening
  against the only copy of an important project.

### Narrow media clips (EDIT-01)

Use an isolated project. At 30 fps place adjacent 1, 1, 3, 6, 15 and 30 frame
clips. Check the default zoom and one step closer. Use a clip with extra source
material and free space on both sides for trim checks.

- [ ] Select each short clip and drag its body into a gap. Only the intended
  clip moves. Undo returns it to the same frame. Zoom in if targets are tiny.
- [ ] Below 26 CSS px, check the zoom hint. Dragging with Shift or Alt must
  not trim. At maximum zoom verify both small handles and a movable center
  even for a one-frame clip. Check Undo/Redo and locked clips.
- [ ] Zoom until both edge handles return. Trim either edge normally. Check a
  separate audio clip too. Confirm the adjacent clips retain their boundaries.

### Single-clip copy/paste acceptance

Use an isolated test project after loading a build containing this feature:

- [ ] Select a clip with saved trim/speed/volume/appearance/crop/animation/zoom
  settings. Copy with Ctrl+C, seek to a free gap or the timeline end and paste
  with Ctrl+V. The new selected clip starts exactly at the unchanged playhead,
  shares the media and preserves saved settings; the original stays unchanged.
- [ ] Copy/paste using the toolbar and timeline right-click menu. Right-click
  selects the targeted clip without seeking; Paste uses the selected compatible row at the playhead,
  falling back to the source only without a selection. Check Escape and menu arrow navigation.
- [ ] Paste into an occupied interval. Cancel (or Escape) leaves all clips/tracks
  unchanged. Try again and choose Paste on a new track: only one compatible track
  and one clip are added, with no shifts/overwrite. Check visual coverage/audio
  summation and inherited destination mute or Text visibility. One Undo removes both; one Redo restores both.
- [ ] Try audio, still-image and split-video clips. A split-video copy remains
  silent; copy its separate audio independently if needed. Copy from a locked source
  to a free compatible row. Lock the destination and check refusal with guidance.
  Try an incompatible row and verify no fallback or edit. Repeat with Text.
- [ ] Copy/paste text inside a text field normally. Close/reopen the project and
  confirm the internal clip clipboard is empty. Do not inject failures or kill
  processes to test pending-edit recovery on a real project.

**Owner report (2026-12-01):** after the production-stage rebuild/relaunch,
copy/paste works as expected. Basic desktop flow is accepted; individual checklist
items above were not separately confirmed. Automated edge-case coverage is not
blanket native acceptance. Production staging now includes the feature; the
previously tested ZIP remains unchanged.

## Prerequisites (source setup)

| Tool | Needed for | Check |
|---|---|---|
| Node 22+ (24 tested) and pnpm 12.9.1 | Everything | `node -v`, `pnpm.cmd -v` |
| FFmpeg and ffprobe on PATH | Import, proxies, export | `ffmpeg -version`, `ffprobe -version` |
| Python 3.11-3.12 and `uv` | Vision service (stub for now) | `python -m uv --version` |
| Ollama with `qwen3:8b` | AI assistant (from M4; not used yet) | `ollama list` |

Install FFmpeg with `winget install Gyan.FFmpeg`, then **open a new terminal**. A terminal opened before the install will not see it (known issue K1).

First time only, from a short, writable source path ([Windows ZIP guide](../README.md#run-the-github-source-zip-on-windows)):

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd --filter @ve/desktop setup:electron
```

Electron 44 exposes an explicit binary installer rather than an automatic package-install hook. Run `setup:electron` after the first dependency install or an Electron upgrade; it checks the installed version and reuses a matching binary. A successful `pnpm install` alone does not prove desktop readiness. Installer failures are nonzero and must be resolved before launching; startup does not download dependencies.

## Production-launch proof (not a downloadable release)

From the repository root, after source setup:

```powershell
pnpm build:production
pnpm --filter @ve/desktop test:production
pnpm start:production
```

The build stages `apps\desktop\dist` with `out\main.cjs`, `out\preload.cjs`,
`client\` built assets, `engine\main.mjs` and a runtime package manifest.
Close any production-proof window before rebuilding its staged resources.
This does not change `pnpm dev:desktop` or the daily development launcher.
Production launch is selected by `--ve-production` (supplied by the start command)
or Electron's packaged-app state. It ignores `VE_CLIENT_URL` and loads the stable
`ve-app://editor/` origin without Vite. Its compiled engine uses Electron's own
executable in Node mode, not `tsx` or the engine source.

| Data/resources | Production mode |
|---|---|
| Static client/engine code | Staged app directory; never the default save location |
| Settings and manual reports | Origin-bound Chromium storage under `%APPDATA%\VideoEditorAlpha` |
| Recent projects, automatic follow-ups and engine diagnostics | `engine\` under that alpha profile |
| Default new-project location | Windows Documents directory (including Windows redirection), then `Ube Studio\Projects` |

The alpha profile is independent of the extracted/staged folder and app version.
Moving/updating the app does not intentionally reset it; deleting the app folder
alone does not remove its data. It starts separately from development: no automatic
copy/migration or synchronization of reports, follow-ups, recent projects or
preferences. Existing project/media folders are not moved or deleted and can be
opened explicitly; project-format compatibility warnings still apply. Use copies
when testing newer builds.

Production mode deliberately sets its own `ENGINE_DATA_DIR` and `PROJECTS_DIR`
instead of inheriting development values. Contributors can use an **absolute**
`VE_ALPHA_PROFILE_DIR` to isolate a production-proof profile; do not point it at
development data or a real user's profile. That override changes profile/engine
data, not the default Documents project location; choose Location in New project
for a different project destination.

The Windows-focused smoke command copies the staged app to a fresh temporary
directory outside the checkout, uses a temporary profile/Documents location and
synthetic FFmpeg video, opens/closes two test windows, and removes its fixtures.
It checks built HTML/JS/CSS, secure-context report IDs, authenticated cross-origin
API calls and token rejection, create/import/media decode/playback, save/reopen,
manual-report creation through Help and stable report ID/preference storage
across launches after moving the staged app directory, plus actual Chromium
profile location and owned engine shutdown. Picker dialogs are stubbed to cancel:
this verifies the real preload/IPC round trip, **not** actual native picker UI.
It does not stop the daily development editor.

Latest local result (2026-12-01): the isolated two-launch/relocation smoke passed
with different ephemeral engine ports. Desktop launch/origin/path regressions
passed **13 tests**; including the affected Help suite, **4 files / 25 tests** pass.
This is not a clean-machine test, export/cancellation acceptance or codec matrix.
The installed Electron binary and configured/PATH FFmpeg/ffprobe are still used;
no Electron distribution, media binaries, installer or ZIP is assembled here.
Ollama/Python/vision are not prerequisites for this manual-editing proof.
This initial source proof is separate from the subsequently implemented Forge
ZIP workflow below. Supported Windows versions, signing and public distribution/
license gates remain open.
See the [release plan](./21-public-test-release-plan.md).

## Local Windows x64 ZIP (not approved for distribution)

The owner selected Electron Forge, bundled media tools and manual updates.
After installing the current lockfile dependencies, run from the repository root
on Windows x64 (Node 24 tested; Forge requires Node 22.13 or newer):

```powershell
pnpm make:zip
pnpm --filter @ve/desktop test:zip
```

`make:zip` builds the production stage, verifies application notice evidence,
then uses Forge 8.0.1 to package
Electron and create an unsigned archive under
`apps\desktop\out\forge\make\zip\win32\x64\` named
`VideoEditorAlpha-<version>-local-preview-win32-x64.zip`, plus a SHA-256 sidecar.
It does not publish/upload or choose a public prerelease version. The current
`0.1.0` metadata is not an assigned alpha release tag.

The Forge configuration deliberately disables ASAR so the compiled engine has a
real working directory. It preserves `/out/` inside the compiled-only stage,
uses no runtime dependency crawl/hoisted pnpm layout, and retains Electron's
default RunAsNode support. Development dependencies and Forge configuration are
stripped from the runtime manifest. Electron's license and Chromium notices,
the original-code Apache license, FFmpeg vendor license/README/provenance and
`READ-ME-FIRST.txt` are retained. This is **not** the complete R3 notice/source
inventory; the full source-compliance review remains a release blocker.
Production builds now generate `THIRD-PARTY-NOTICES.txt` and
`APPLICATION-INPUTS.json` in the stage, including client/desktop/engine input
evidence and original upstream legal texts. The source-side packaging check
rejects missing license texts, changed application outputs or changed notices
before media-tool preparation/Forge. The owner-approved, version-scoped
[author-linked snapshot](../apps/desktop/notices/abstract-logging-2.0.1.json) now
supplies abstract-logging's MIT text without changing its dependency or guessing
a historical copyright year. Attribution review and other R3 gates remain open;
the collector passing does not approve distribution. Retain the
[maintainer-confirmation reminder](./22-third-party-inventory.md#maintainer-confirmation-follow-up).
The historical tested ZIP has not been rebuilt and does not contain these new files.
See the [application-notices follow-up](./22-third-party-inventory.md#application-notices-follow-up---2026-12-01).

For isolated notice analysis, build the client into a new absolute directory
using `pnpm --filter @ve/client exec vite build --outDir <absolute-client-dir>`,
then run `node apps\desktop\scripts\build-production.mjs --output-dir
<new-absolute-stage-dir> --client-dir <absolute-client-dir>`.
The isolated stage must not already exist and is never deleted by this mode.
Normal production builds still replace only the usual generated desktop stage.
These commands compile source; they do not launch the editor or build a ZIP.

The build downloads the versioned Gyan 9.0.2 essentials ZIP, never a floating
`latest` URL, on first use and verifies its pinned provider SHA-256:
`60f467265b1e312373dbcd92200c2618a74850f98d3d078e94296bb3fa2047ba`.
The archive/extraction cache is local under `apps\desktop\out\media-cache`.
A mismatched cached archive fails explicitly; remove only the named archive and
retry. Only `ffmpeg.exe` and `ffprobe.exe` are included, not ffplay. Their hashes,
version/configuration output, vendor GPLv3 designation and upstream source commit
`946fcce07b` are recorded under `resources\media-tools`. A same-provider checksum
detects changed bytes; it is not an independent security audit or legal clearance.

Packaged startup requires both included executables and overrides system
`FFMPEG_PATH`/`FFPROBE_PATH`; it does not silently fall back to PATH. Source
development and the unpackaged production proof retain their existing tool
configuration. The packaged app does not download tools at first launch.

For **local owner testing only**, extract the entire archive and run
`VideoEditorAlpha.exe`, keeping its adjacent files and resources. No Node/pnpm
or separate FFmpeg install is intended at runtime; Python/Ollama are unnecessary
for manual editing. Unsigned Windows warnings/reputation are not resolved by
these checks. Read the included status notice and test on project/media copies.
For manual updates, close the app fully and extract a newer compatible build to
a separate folder. Its stable alpha profile and existing project folders remain
separate; do not overwrite a running app or assume older builds read newer saves.

`test:zip` verifies the archive checksum, extracts to a temporary directory,
checks included notices/tool hashes and stripped build configuration, and runs
the **packaged executable** twice using a temporary profile. The app process has
system tool paths removed, deliberately invalid FFmpeg environment overrides and
unreachable optional-service endpoints. It verifies authenticated API/CORS,
missing-token rejection, real Help manual-report creation, synthetic import,
video decoding/playback, API-driven timeline edits, H.264/AAC export with ffprobe
size/duration checks, saved-project/report persistence after relocating the whole
app, and owned direct-child exit/idle engine-port closure. Temporary debugging
is loopback-only for this smoke invocation, not a normal launch option we enable.
Windows transient file locks are retried briefly after owned children exit.
Fixtures/profiles are removed; the running development editor is untouched.

Latest local evidence (2026-12-01): Windows x64 ZIP assembly and extracted-runtime
smoke passed; **4 files / 25 focused desktop/Help tests**, desktop/client typechecks,
affected lint and whitespace checks passed. The ZIP is approximately 236 MB.
The existing client chunk advisory remains. This is not a clean Windows
VM, native-picker/accessibility matrix, long-media/codec certification,
active-export shutdown test or release approval. Full JavaScript/CI gates were
not run. The complete corresponding source/build materials, dependency notices,
license/patent/distribution review (R3), release hardening/configuration review,
supported OS versions and other public-release gates remain open. **Do not upload
or distribute this local preview, including as a public alpha.**

### Owner manual acceptance - 2026-12-01

The owner reports all five requested checks "seem to be fine" for the local ZIP:

1. Native Create/Open/Import pickers, including cancellation.
2. A short video/audio edit, trim/split/volume and independent export comparison.
3. Normal close/relaunch and reopening saved edits/media references.
4. Export cancellation and its confirmed status.
5. Saving a manual report and retaining its ID after restart.

This is owner-reported acceptance of those basic checks, not independently
observed exhaustive failure/accessibility/codec/long-media testing. It supersedes
pending basic acceptance for these cases only, not the broader release matrix.
The locally inspected package-validation host is Windows 11 Pro x64, OS version
10.0.26300, build 26300. No separate clean-machine or Windows 10 result was
provided; do not broaden supported-environment claims from this report.

The owner selected
[GitHub Issues](https://github.com/tombeng027/video-editor-prototype/issues) for
ordinary feedback and volunteer/best-effort support without guaranteed response/
fix times or implementation promises. Include app version/build (or say unknown),
Windows version, reproduction steps and expected/actual behavior; review/redact
any local Help report before manually submitting it. Sensitive/security reports
must not be posted publicly; use the [contribution guidance](../CONTRIBUTING.md#reports-and-sponsorship).

The canonical packaged instructions now live in
[LOCAL-PREVIEW.txt](../apps/desktop/LOCAL-PREVIEW.txt); ZIP assembly copies this
file rather than maintaining a second inline version. The
[third-party inventory](./22-third-party-inventory.md) records the exact reviewed
ZIP and R3 blockers. Documentation/Help updates in this pass have **not** been
rebuilt into that ZIP; its bytes/checksum and previous runtime evidence remain
unchanged. No repeated packaged-app or manual test is requested for this pass.

**Observed local development smoke (2026-12-02):** separately from the packaged-app report above, the local Electron build opened with Engine, FFmpeg and Ollama green; Vision was unavailable as expected before its milestone. In a disposable `sample-projects\Smoke review 2026-12-02` project, imported `demo-media\demo-1-counter.mp4` by reference (1920x1080, 30 fps, 15 seconds), added it to the timeline and confirmed Preview playback advanced with the expected color-bar frames. A standard MP4/H.264 export with caption burn-in off completed and the unique output appeared in the project's `exports` folder. This is a focused smoke, not packaged-app acceptance or independent playback verification of the export.

The developer-tools preference was already enabled. Loading the local inbox succeeded and showed one pending grouped `EXPORT_FAILED` job/export follow-up (ID `6056c631-0670-409c-99ad-7b86eb3f3579`, five occurrences recorded 2026-11-19 00:51:38–01:04:44 UTC). The view exposed no occurrence details (0 of 5) and no exact source build; the group ID is not a diagnosis. No raw logs were opened, the cause was not investigated, and the task was not resolved or submitted. The follow-up predates this smoke test. **Owner decision (2026-12-02):** defer investigation, preserve the pending record and treat it as non-blocking; revisit only if it recurs with sufficient hard evidence. The successful smoke export does not resolve the historical occurrences.

## Quick start (daily use)

One command from the `video-editor` folder starts everything and opens the app:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-app.ps1
```

- Add `-Ollama` to also start Ollama (only needed from M4, when the assistant is built).
- Save open drafts and close the main window normally. Electron stops its engine. A hidden PowerShell helper waits for desktop exit, then stops the matching launcher-owned Vite client and releases port 5173. The helper exits after cleanup. This applies to sessions started with the updated quick-start script.
- To restart, run the same start command. If the previous desktop has exited but its client remains, the launcher finishes cleanup before starting a new session. Wait for the window to finish closing if you see `ALREADY_RUNNING`.
- For a stuck session, run `powershell -ExecutionPolicy Bypass -File scripts\stop-app.ps1`. Save work first. The script requests window closure and can force remaining launcher-owned processes to stop. Manually launched development servers remain separate.
- Add `-Ollama` to stop an Ollama server **started by this launcher**. An existing Ollama service, unrelated Electron apps, manually launched engines/vision services, and other dev servers are left alone.
- Logs and process identities go to `%LOCALAPPDATA%\VideoEditorPrototype\launcher\<project-key>`. Process IDs are checked against their creation times before stopping them.
- Descendant identities are recorded before termination, so a retry can stop a surviving child even if its parent has exited. An incomplete shutdown returns a nonzero exit code, not a success message.
- Duplicate launches and an occupied port 5173 are refused with an error. Client readiness requires an HTTP response from the owned server; desktop startup requires the app window. Startup failures clean up processes started by that attempt.
- The scripts check Node, pnpm, FFmpeg, ffprobe and local dependencies, and build the desktop before starting. They preserve the current PATH and append refreshed system/user paths.
- `FFMPEG_PATH` and `FFPROBE_PATH` are honored; ffprobe is inferred beside a custom FFmpeg binary when omitted. With `-Ollama`, a custom `OLLAMA_URL` must already be reachable; the launcher only auto-starts the default local endpoint. Custom `OLLAMA_HOST` setups must be started manually.
- "App launched" means the client responds and the window is open, not that all component diagnostics are green.
- If process-state JSON is corrupt, the scripts refuse to guess ownership. Close this app's processes manually, rename the reported `processes.json`, then retry. Never delete state while its owned processes are running.
- Quick start uses `http://127.0.0.1:5173`. If you set `VE_CLIENT_URL` to a different address, use the manual launch instructions instead.
- Current source defaults to Documents → Ube Studio → Projects. Settings → Storage changes the default for future projects. Published alpha.1 used `sample-projects\` inside the app. Demo clips live in `demo-media\`. Storage preferences are kept in engine data separately for each default root, including explicit PROJECTS_DIR overrides.
- What each part is: **FFmpeg** is a command-line tool, not a service, and the engine calls it when needed, so there is nothing to start or stop (it only has to be on PATH). **Engine** is started and stopped by the desktop app. **Vision** stays red until the AI milestones. **Ollama** is only needed from M4.

If the window opens but FFmpeg is red, FFmpeg is not on that terminal's PATH. Open a new terminal (or use the script, which refreshes PATH) and check `ffmpeg -version`.

The manual steps below do the same thing in separate terminals, and are useful for seeing logs.

### Launcher regression checks

With the app and any launcher-owned Ollama stopped, and port 5173 free (port 11434 may be free or serve an existing healthy Ollama):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\test-launcher.ps1
```

This opens test windows and checks startup, duplicate refusal, port conflicts, process identity checks, ordinary window closure, port release, rapid restart, manual shutdown and preservation of an existing Ollama-compatible service. It creates synthetic test servers when needed, does not run AI models, and never stops an existing Ollama. Do not run while using the app.

The rapid restart check verifies that Windows accepts the close request and
that the process exits within 15 seconds. A separate local fixture holds a
script request after the window title appears, closes the desktop during
navigation and rejects unexpected startup dialogs. Its second case drops
the client connection and requires a genuine startup error. To run just
these two cases after rebuilding the development desktop, use
`node apps/desktop/scripts/check-startup-close.mjs` from the repository root.
The fixture creates its own profiles and uses temporary loopback ports.

It also checks missing dependency recovery instructions, readiness timeout, early process exit, and rollback after failed desktop startup. An unexpected child exit includes the last stdout/stderr lines in the test failure. A separate suite lock prevents simultaneous test runs. The Windows CI job explicitly installs the Electron binary before these checks; desktop availability on the hosted runner is verified by the test itself.

To run only the launcher `errors.jsonl` privacy regression without launching the app:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\test-launcher-error-privacy.ps1
```

It uses an isolated temporary launcher-data directory, verifies stable error/warning codes and warning severity remain, confirms raw exception messages/paths are omitted, and checks fatal locations retain only the script filename and line number. Interactive stderr output is outside this assertion.

To additionally test real launcher-owned Ollama startup/shutdown, install Ollama, leave port 11434 free, unset `OLLAMA_URL`/`OLLAMA_HOST`, and run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\test-launcher.ps1 -OwnedOllama
```

This optional test does not run or download a model. It refuses to stop an existing service.

### Error codes and recovery

Launcher failures print `[CODE]`, a brief explanation, the log directory, and this guide's path. Unexpected failures use `LAUNCHER_FAILED`; they are not hidden or treated as successful startup.

| Code | Meaning | Workaround / next action |
|---|---|---|
| `ALREADY_RUNNING` | A recorded app process or child is still running | Close your project and run the stop script before restarting |
| `CLIENT_PORT_BUSY` | Port 5173 belongs to another server | Identify its owner; stop it yourself if appropriate, or use manual launch with a different client configuration |
| `TESTS_RUNNING` | Regression tests own this project's launcher | Wait for the suite to finish; do not launch the app during tests |
| `LAUNCHER_BUSY` | Another start/stop operation owns the lock | Wait for it to finish and retry |
| `STATE_INVALID` | Process-state JSON has invalid structure or identities | Close this app's processes manually; rename the reported state file, then retry; do not guess ownership or delete active state |
| `CONFIG_INVALID` | Unsupported quick-start URL or relative executable path | Use absolute executable paths or PATH command names; use the manual launch flow for a custom client URL |
| `TOOL_MISSING` | A required executable cannot be found | Verify PATH, `FFMPEG_PATH`, and `FFPROBE_PATH`; open a new terminal after installation |
| `DEPENDENCIES_MISSING` | The required Vite entry or Electron executable is missing; the message names the path | Run `pnpm.cmd install --frozen-lockfile` in the app folder. For Electron also run `pnpm.cmd --filter @ve/desktop setup:electron`, then retry |
| `BUILD_FAILED` | Desktop compilation failed before startup | Read the terminal build errors; fix them before retrying |
| `OLLAMA_UNREACHABLE` | Configured existing Ollama endpoint did not respond | Start the configured service manually, check its URL, or omit `-Ollama` for manual editing |
| `STARTUP_EXITED` | A launched process exited before readiness | Read the corresponding client/desktop/Ollama logs; verify configuration |
| `STARTUP_TIMEOUT` | Expected readiness did not arrive in time | Read the logs; check tool availability and any desktop error dialog; stop before retrying |
| `PROCESS_INSPECTION_FAILED` | Process identity or descendant enumeration could not be verified | Unknown processes are not killed; inspect this app's processes manually and retry with the same user account |
| `PROCESS_STOP_FAILED` | A recorded process could not be terminated | Retry shutdown; inspect the named PID and permissions if it persists |
| `STOP_INCOMPLETE` | Cleanup failed or recorded processes remain | Identities are retained for retry; inspect warnings, retry, and verify remaining processes |
| `LAUNCHER_FAILED` | An unexpected launcher error occurred | Read the error message and diagnostic record; report the code, timestamp and reproduction steps |
| `PROJECT_LOCATION_UNAVAILABLE` | The default project directory cannot be created | Choose an accessible directory in Location or set absolute `PROJECTS_DIR`; this appears in the New project UI |
| `LOG_CONFIG_INVALID` | Retention settings are invalid or unreadable; deletion is skipped | Fix the reported JSON file using the defaults below; startup/shutdown can still proceed |
| `LOG_CLEANUP_SKIPPED` | Logs have unknown metadata, links or inaccessible paths | Inspect the named path; do not remove active logs or process state; unmeasurable usage is reported as a lower bound |
| `LOG_CLEANUP_INCOMPLETE` | A selected closed session could not be fully removed | Close viewers using its logs, check permissions and retry cleanup |
| `LOG_STORAGE_LIMIT_EXCEEDED` | Log usage remains above the soft target | Preview cleanup, review protected/legacy logs, or increase the configured target |
| `DISK_SPACE_LOW` | Free space on the log-storage drive is below the threshold | Free space on that drive; log cleanup may not be enough |

Each launcher invocation creates `sessions\<timestamp-id>\` under the log directory. Its `errors.jsonl` contains UTC timestamp, stable code, generic message, and (for fatal errors) the script filename and line number when available, without the absolute path. The record omits raw exception text; interactive launcher error output remains detailed. Cleanup warnings are logged too. Component stdout/stderr goes to `client.log/.err`, `desktop.log/.err`, and `ollama.log/.err` in that session when started by the launcher; this capture is not redacted. The Electron client-resource handler logs only an allowlisted error class and I/O code, but other component output may contain local details. Logs remain local; they are not uploaded automatically. Review/redact them before sharing.

The shared client API helper gives editor API calls a 15-second deadline, aborts the client request at that deadline, validates success/error response shapes, and returns explicit coded failures. This does not cancel or roll back an engine mutation. Create/open, import, commands and export-start use operation-specific recovery where a response can be ambiguous. Recent/default-folder, close, media/proxy status, and other read calls must show failure rather than treating it as empty or current state. K24 remains partial because API-wrapper/UI error behavior and additional media-refresh edges still need systematic acceptance; operation records are bounded and in-memory.

### Export and close recovery acceptance

Use synthetic projects/media, not user work; network fault injection is a test technique rather than a normal workflow.

- Disconnect/intercept export status after start: expect a coded error and Retry status check, with no overlapping polling or dismissible running dialog. Restore the endpoint and retry: expect authoritative progress/terminal state.
- Delay cancel: repeated clicks must send only one request. A running acknowledgement must show cleanup pending, not success; stale pre-cancel polls must not regress state. Reject cancel: expect its code and continued status checking.
- Missing unused, fully hidden or audio-track-only assets must not block an otherwise valid export. Missing visible/render-used originals must still block; engine preflight checks actual files.
- Delay close: Projects navigation stays blocked. Reject/timeout close: expect its code, no landing transition and Check project status before Retry close. Failed status checking must not unlock a blind retry.
- If the engine reports no project after a failed close, retry must confirm cleanup before navigation. If it reports a different project, Use active project must adopt that project without closing it. A stale expected ID/folder must return `PROJECT_CHANGED` and preserve the current project.
- Check actual native focus/Tab/Escape/input isolation. Component tests alone do not certify native pickers or screen readers.

`REQUEST_TIMEOUT` means the client deadline expired, not that an engine mutation was cancelled or rolled back. Use each operation's status/reconciliation path; never infer rollback from timeout alone.

### Ambiguous command recovery (K24 slice)

- Lose or stall a command response beyond 15 seconds. The editor must keep further edits, export and Projects navigation locked; it must not automatically resubmit the batch.
- Check status with the same attempt UUID. Pending stays locked; done adopts the active project's current state; failed unlocks with the engine error; transient status-read failures keep the edit unresolved and allow another status check.
- Fail a status check with `UNREACHABLE`, then return a matching completed attempt on retry. The editor must retain the error and lock after the failed check, query the same UUID, adopt the completion, and never send a second command batch.
- Unknown, evicted or restarted attempts require an authoritative project refresh. A mismatched project must not be adopted; for the same project, the user explicitly confirms inspection before edits/navigation unlock.
- Engine tests verify completed/failed status, duplicate attempt rejection without a second apply, and status invalidation after project-generation changes. Operation records are in-memory and bounded; no durable idempotency or multi-client guarantee is implied.

### Proxy SSE and lookup recovery (K24 slice)

- Emit malformed JSON and schema-invalid proxy events. The editor must retain last-known proxy state, show a reconciliation error if the authoritative snapshot also fails, and recover after an explicit successful refresh.
- Disconnect SSE while a proxy snapshot fails, then reconnect. The client must preserve last-known state and clear the error only after a successful authoritative snapshot; stale snapshots from an old engine configuration must not overwrite newer state.
- During media-status filesystem checks, close/switch/reopen the project or mutate its assets. The engine must return `PROJECT_CHANGED` rather than a stale snapshot; successful snapshots identify their project, and the editor must not apply another project's offline asset IDs.
- Stall `GET /projects/recent` and `GET /projects/default-folder`. Both requests must return `REQUEST_TIMEOUT` at 15 seconds and abort fetch; recent projects and default location must offer explicit retry (manual folder entry remains available).

### Ambiguous export-start acceptance (K24 slice)

- Use an isolated engine/project or synthetic API fixture. Lose the start response after reservation, or stall fetch/body parsing beyond 15 seconds. Start must become explicitly unconfirmed, with no Export again/Close; Escape/native cancel must not dismiss it.
- Check export status: failed reads preserve the lock and show codes. Idle, a missing attempt ID or an earlier attempt's terminal state must not unlock this attempt. A matching running attempt returns to progress/cancellation; matching done/failed/cancelled allows close/retry.
- Ensure repeated clicks produce one start/check at a time; status reconciliation sends only GET, never a second POST. Explicit known start rejection (e.g. OFFLINE_MEDIA) permits retry/close without pretending the export succeeded.
- Engine tests verify UUID validation, progress/terminal correlation, busy rejection preserving the original ID, and reset clearing it. Bodyless starts remain supported.
- If the old engine stopped/reset or the request never arrived, there may be no matching status: keep the conservative lock, or reload only after verifying the old engine stopped. Attempt IDs are not persisted or an idempotent-retry contract. No multi-client lifecycle guarantee is implied.

### Create/open recovery acceptance (K24 slice)

- With synthetic responses/isolated projects, lose or stall create/open response beyond 15 seconds, including body parsing. New project controls/Cancel and Landing navigation must remain locked; Escape/native cancel must not dismiss recovery. Check project operation sends only GET for the same attempt UUID.
- Failed checks, pending, unknown IDs and wrong/changed project status must not adopt a project or submit another create/open. Matching done adopts the current authoritative project with backup/preparation/recent warnings; matching failed unlocks for explicit retry/cancel. Explicit retry uses a new ID.
- Inject a background preparation failure after create/open commits: API must return the saved/open project with `PROJECT_PREPARATION_FAILED`, not imply creation failed or recreate/delete its files. Verify saved identity and the warning in Editor.
- Engine acceptance covers repeated retained IDs, overlapping create/open, authentication/UUID validation, current edits rather than opening snapshots, generation changes and bounded-record eviction. This is not a power-loss, multi-client transaction or durable idempotency guarantee.
- If the attempt is unknown after restart/eviction or never arrived, preserve uncertainty; reload only after verifying the old engine stopped. Broader media-refresh edge cases and selective K26 diagnostics remain separate work.

### Media-picker recovery acceptance (K24 slice)

- Use an isolated/synthetic desktop bridge. Reject `pickMedia`: show `MEDIA_PICK_FAILED`, unlock Import media, send no import and allow explicit retry. Cancel with an empty selection: send no import and clear the previous picker error.
- Defer picker completion: repeated clicks invoke one picker, choosing status is visible and copy/reference choice is disabled. Successful selection submits exactly once using the mode captured when picking began; import status explicitly distinguishes sent engine work from unsent selection.
- Owner permits Projects navigation while choosing. Initiate close but keep close response pending, then resolve/reject the old picker: no import is sent, even though Editor remains mounted behind close recovery. Repeat with unmount/project change; an old result must not clear a newer picker state.
- Defer a sent import, then leave: ignore its stale UI response without claiming its engine work was cancelled. Existing engine lifecycle tests govern project-change/cleanup behavior; ambiguous outcomes use the correlated status/reconciliation flow in [Commands and Persistence](./04-commands-and-persistence.md).
- After an import times out, fail the first status read (for example `UNREACHABLE`) and then return a matching completed attempt. The UI must keep the path locked and outcome unconfirmed after the failed check, retry status with the same UUID, adopt the project only on confirmed completion, and never send a second import.
- In browser-only path input, suppress repeated form submissions, lock input/mode during import, show batch/per-file codes, retain the path on failures and clear it only after full success. Native OS-dialog acceptance is distinct from synthetic bridge/browser and component tests.

### Import catalog and recovery acceptance

- Relaunch after engine changes. Import a valid file alongside missing/unreadable files
  and a duplicate. Verify the added/failed counts, filename-only notices and distinct
  causes. Successful files stay in Assets; guidance says to retry only failed files.
- Technical codes, raw in-memory messages and diagnostic IDs belong in collapsed
  Error details, not the primary explanation. File failures must not claim the
  entire selection failed.
- After a timeout, use **Check import result**; a pending receipt shows neutral
  progress, not a red error. A missing receipt offers **Load Assets for review**,
  explains why review is needed, and does not resend the import.
- Failed or wrong-project/folder review loads must not unlock imports. While loading,
  another status check/review cannot race it. Only **I reviewed Assets - continue
  importing** releases the gate after a matching load; this does not retry anything.
- Inject a new unknown file/batch code in an isolated test. Confirm a persistent
  pending development task with code/stage/outcome/import operation only, never raw
  messages or paths. Repeats group; catalogued failures add no task. Recording
  failure is visible without unlocking an uncertain import.
- In Help, search import codes such as `ALREADY_IMPORTED` and `IMPORT_RECEIPT_MISSING`.
  Confirm applicability shows the import operation and relevant stage/outcome.

### Preview boundary acceptance (K32)

#### Playback buffering across a gap

Use the approved test project and existing media; do not edit the source file.

**Owner report (2026-12-03):** In the open test project using the November 4
recording, the gap transition felt better and editing felt more accurate. The
owner also reported the exported output looked good. Reducing the remaining
loading delay was identified for improvement. The owner subsequently confirmed that
an overlapping audio track pauses and remains synchronized across the loading
transition. The owner also reported pause and seek working and loading pauses
at the correct times while testing cuts. In a separate unchanged-split test,
the owner reported no pause or reload across the join or after Undo; restoring
source continuity after moving or trimming also avoided reloading. A gap or
an adjacent cut that skips source material still caused reloading. Frame-exact
behavior remains unverified.

After the preload change, the owner reported that loading still appeared at a
gap even when playback started more than five seconds beforehand. The delay
was not measured and the preload's readiness was not observed.

In a subsequent local diagnostic run on that project, the next video reached
ready state about 164 ms after preparation began and was still ready at the
gap entry about 4.6 seconds later. Separately, the outgoing video's forced
last-frame seek held playback for about 204 ms before that gap. A second run
showed a similar outgoing seek taking about 140 ms, with the video clock about
11 ms short of the target just beforehand. These are local observations, not
proof of decoded-frame accuracy or a general latency guarantee.

One further local run sampled the browser's most recently submitted frame at
three outgoing holds. Its reported media time differed from the intended
target by approximately -17 ms, +17 ms and 0 ms; the project used 30 fps and
the source reported 60 fps. `currentTime` alone therefore does not establish
which source frame was submitted. The browser callback is not proof of what
was actually displayed, and skipping the seek based on a time tolerance alone
would not establish the existing last-frame guarantee.

An isolated browser experiment used a short synthetic 60 fps H.264 file and
three video elements: outgoing, prepared final frame, and prepared next clip.
The canvas-sampled prepared final frame and next clip had the expected colors;
60 outgoing frame callbacks reported no removed-range timestamps before the
switch. Preparation took 27 ms, the switch to a visible prepared element
reached two animation frames in 6 ms, and a separate forced-seek fallback took
1 ms in that run. Those different timings are not directly comparable or a
demonstrated improvement: this was a tiny, warm synthetic file, not the editor
transport or a real-media benchmark. Actual compositor output, audio sync,
stale-target/incomplete-preparation handling and resource cost remain untested.

The subsequent development-only editor prototype is default-off. In a separate
synthetic 60 fps color-video run through the actual Preview and clock, sampled
visible frames included the expected outgoing and incoming colors and no
removed-range color; 59 outgoing frame callbacks reported no removed-range
timestamps. An artificially unavailable prepared player exercised the normal
seek fallback, also without a sampled removed-range color. These checks do not
prove compositor output, audiovisual synchronization or real-media latency.
Mocked-media regressions cover preparation readiness, failure, stale mapping,
source replacement, pause cleanup, crop and the single-player bound.
A brief read-only run in the owner's project advanced across a gap with the
experiment enabled, but did not measure the transition or establish audio sync.
The development reload returned the app to Projects and reset in-memory Undo;
the saved project was reopened without editing it.

The owner subsequently reported an unwanted pause at an adjacent cut even with
the experiment enabled. In one local diagnostic run across an existing adjacent
cut, the incoming player was ready about 4.6 seconds before the outgoing hold.
The outgoing prepared-frame path was not used, and the normal final-frame seek
waited about 440 ms. The later boundary guard and playback-start sequence took
about 10 ms in that observation. Why the prepared outgoing frame was unavailable
was investigated in one further run: its target was selected, but by the hold
the player had no preparation state. A focused React StrictMode reproduction
confirmed that the experimental player's source is removed during ref cleanup
and not restored when that ref is reattached. The temporary diagnostic test
failed as expected and was removed; the earlier synthetic fixture did not use
StrictMode. These timings are a single instrumented observation, not a general
benchmark or proof of displayed-frame or audio accuracy.

The local prototype now restores preparation on ref reattachment and waits for
the requested seek to finish. A StrictMode regression covers the lifecycle.
In one follow-up run at the same adjacent cut, the outgoing frame reported
ready about 4.1 seconds ahead and was selected for the final hold; no outgoing
seek wait was recorded there. The boundary guard and playback-start sequence
still took about 13 ms in that observation, even though the next clip was
prepared. Owner assessment of transition smoothness and audio sync remains
pending; these event timings do not certify rendered frames or audible output.

The development experiment now prepares the next video and outgoing final frame
while paused near a discontinuity and retains one outgoing layer for nearby
rewinds. Focused mocked-media regressions include StrictMode, five-second
timeline bounds, repeated reuse, invalidation and an incomplete-preparation
fallback. A read-only transport check in the open project crossed the adjacent
cut, paused, rewound and crossed it again; it did not measure the transition,
inspect player identity or verify displayed frames or audio. The project was
left paused without timeline edits.

For the dense-cut follow-up, the opt-in prototype now prepares two upcoming
video groups and their nearby final frames, with a temporary budget of six
speculative video elements beyond active layers. In a read-only transport
check, the saved project advanced from about 23 seconds past its dense-cut
sequence and was paused and returned to that area. This did not measure
buffering, resource usage, rendered frames or audio synchronization. A
development reload returned the app to Projects and cleared in-memory Undo;
the saved project was reopened without timeline edits.

- [ ] With the experiment enabled, play through the dense cuts from about
  23 seconds, then pause and replay them from nearby positions. Compare with
  the experiment disabled; check picture continuity and audio synchronization.
  Record any pauses or resource pressure, and test gaps and contiguous splits.
  The experimental limit is not yet a user setting.

On 2026-12-03, the owner reported that playback and nearby replay looked
acceptable, but seeking back after players were released still required loading.
A separate local proxy feasibility check encoded ten seconds of the same HEVC
source to the existing 540p H.264 format in 1.52 seconds (2.32 MiB). For six
corresponding positions, separate FFmpeg software-decode processes took
228-493 ms per original frame and 58-64 ms per proxy frame, including process
startup; caches and media lengths differed. This is directional decoder
evidence, not a measurement of editor transitions or full-file preparation.
The integrated browser could not decode the original HEVC, so its proxy seek
results are not an original-versus-proxy comparison. Audio synchronization,
picture accuracy, resource usage and real editor behavior with the proxy remain
unmeasured. An isolated copy of that project was subsequently prepared through
the existing proxy job: the full recording took 25 minutes 31 seconds and
produced a 978 MiB proxy on this machine. The original project was not modified.
Owner approval was given to switch the editor to the copy, which clears
session-local Undo/Redo. The owner reported a great improvement and seamless
transitions in that playback test. The experiment-toggle state, audio sync and
frame-exact output were not separately confirmed.

On 2026-12-07, a focused FFmpeg regression checked two 1.5-second synthetic
segments at nonzero source offsets, including invalid-range rejection, frame
luminance and audio pulse timing. A separate muted browser test played those
segments sequentially and sampled distinct frames. It was not the editor and
did not establish a seamless join, audio synchronization or real-media
behavior. A later synthetic browser run used the actual development editor and
three adjacent one-second source-jumping clips: ready segment blobs played to
the end with unmuted video elements and no media errors. This did not measure
the visible join, audible sync or real-media accuracy.

For a reusable audiovisual reference, run
`.\scripts\generate-preview-reference.ps1` from the repository root with FFmpeg
on PATH. It creates `demo-media\preview-av-reference.mp4`; it refuses to
overwrite an existing file. `demo-media` is local-only and ignored by Git, so
regenerate the file on another machine. The Windows script requires Arial,
FFmpeg's `drawtext`, `testsrc2`, `aevalsrc`, `libx264` and AAC support.

The 20-second, 1280x720, 30 fps H.264 video contains animated test imagery and
zero-based frame numbers 0-599. A white box appears for the first two frames of
each second and a 1 kHz audio beep starts at each whole second. For example,
abut source frames 0-149 and 300-449: the intended cut goes from frame 149 to
frame 300, with the next flash and beep beginning at that boundary. Use an
isolated project; do not assume deleting a clip automatically closes the gap.
This lossy AAC/H.264 reference is useful for comparisons, not sample-accurate
or displayed-frame certification; codec timing, audio output and capture
latency need independent measurement. Recorded footage, other frame rates and
variable-frame-rate cases remain necessary.

- [ ] In a freshly started development desktop, open an isolated project copy.
  Enable **Show developer tools** in Help > Errors & troubleshooting and close
  Help. Open **Developer tools** in the status bar and select **Experiments**.
  While paused, enable
  **Experimental short-segment preview**. The checkbox
  resets on reload and is disabled while playing. Wait until nearby preparation
  finishes; play across adjacent short cuts, then pause and replay them from
  within five timeline seconds. Compare with the experiment off; check visible
  frames, linked and independent audio, pause, seeks and gaps. If a segment is
  unavailable, playback uses the existing original/full-proxy source and may
  buffer. Do not treat this as frame-accuracy certification.
- [ ] In a long source-contiguous group in the isolated copy, enable the same
  experiment while paused. Allow the current window to prepare and look for
  **Paused segment source** in the developer **Console**, then seek within it,
  then seek across a five-source-second window boundary. While a new window is
  unavailable, the original/full proxy must be used rather than a frozen
  segment-end frame. Press Play near the boundary and verify playback switches
  back to that fallback source, buffers if needed and keeps picture and audio
  coordinated. This long-window path is paused-only; it does not yet provide
  seamless playback across windows. Compare pictures and responsiveness with
  the experiment off; real-media and frame-accuracy acceptance remain pending.
- [ ] Test close/reopen and a short export in the isolated copy. Export must
  still use originals. Report preparation delays, any pauses or audio/picture
  discrepancies and machine resource concerns. Up to six segments are prepared
  with one writer; each downloaded segment has a temporary 32 MiB limit, not a
  total resource budget. The first owner desktop/real-media acceptance is pending.

The development desktop enables the experimental engine routes; browser-only
manual launches must set `$env:VE_EXPERIMENTAL_SEGMENTS='1'` before
`pnpm dev:engine`. Production desktop explicitly disables the routes. Restarting
the development app is required for engine changes and clears in-memory Undo;
do not relaunch the owner's app without permission.

- [ ] With the experiment enabled, pause within five timeline seconds before an
  adjacent discontinuous cut, allow preparation, then play through it. Pause
  within five timeline seconds afterward, seek back shortly before the cut and
  replay several times. Check picture continuity and audio synchronization;
  compare with the experiment disabled. Repeat around a gap and an unchanged
  source-contiguous split. A slow or incomplete preparation may still invoke
  normal buffering; moving farther away or editing the transition may require
  preparation again.

- [ ] In the development app, select **Experiments** in the developer dock and enable
  **Experimental final-frame preparation**,
  start playback before an existing gap, and compare the loading delay with it
  disabled. Check picture continuity, audio synchronization, pause and seek,
  and a source-contiguous split. If preparation is incomplete, normal buffering
  should still hold playback. This checkbox is experimental and resets on reload.
- [ ] With only **Conservative final-frame candidate** enabled, seek just before
  a noisy cut. Compare immediate Play and replay after a second of preparation.
  Listen for changes in speech or music across the cut. Check that Pause during
  startup stays paused and seeking elsewhere abandons the old wait. Record
  the timecode and whether the visual clips also have audible sound.
- [ ] To compare the **Conservative final-frame candidate**, first turn off both
  other experiments, then play the same real cut from the same starting point
  with the candidate off and on. Listen for audio pauses or sync changes and
  watch for picture pauses; also check a gap, pause/seek and a contiguous split.
  Also pause just before the cut and allow preparation before Play; the candidate
  prepares one upcoming player at most. With segments off, expect one
  final-frame player for the nearest ending or two when active clips share
  that ending. Check both pictures at the last frame over continuous audio.
  Add a third simultaneous ending and verify normal seek fallback for it.
  While paused, prepared players stay hidden and muted. Seek away and confirm
  it stays paused. Preparation may be incomplete, in which case normal buffering
  still applies. Compare resource samples only under similar
  conditions and do not infer a device budget from one run. The candidate is
  unavailable while expanded final-frame preparation is enabled.
- [ ] With the conservative candidate enabled, also enable **Experimental
  short-segment preview**. Pause near a cut in a long clip and allow the
  segment to prepare; seek within it, then play through the cut and nearby cuts.
  Check for loading, picture pauses and audio changes. A new segment may take
  time to prepare, and switching to the playback source may buffer. This
  combination keeps at most one upcoming and one final-frame player; it does not
  retain outgoing players. It remains development-only and requires real-media
  and resource validation.
- [ ] With both of those experiments enabled, optionally enable **Experimental
  playback-source preparation**. Pause on a prepared long-clip segment, allow
  preparation, then press Play and observe the initial load and subsequent
  cuts. Seek elsewhere and repeat only as needed; an unready or outdated
  player must fall back to normal buffering. This adds at most one muted
  speculative player, may consume more resources and does not guarantee faster
  initial seeking. Disable it or either prerequisite to release it.
- [ ] For acceptance of the current three-option development baseline, use
  the checks above on representative long clips and dense cuts as well as a
  gap and a contiguous split. Check paused starts, seeks, picture and linked
  and independent audio, including the fallback when preparation is incomplete.
  Record visible loading and any sync or frame concerns separately from trace
  timings. Compare resource use under similar conditions before proposing
  budgets. The baseline is not a production feature or a seamless guarantee;
  the extra player's separate real-media benefit remains unverified.
- [ ] With an experiment enabled, turn **Show developer tools** off in Help:
  the dock and status-bar button should disappear, but the experiment stays
  active. Turn it back on, open the dock and confirm the checkbox remains enabled.
  Close and reopen the dock and switch tabs; enabled experiments and trace
  history must remain active, and diagnostics must not overlay the Preview.
  Check keyboard tab navigation, scrolling, and the workspace at a small window
  size. Reload and confirm all experiment switches reset off; the visibility
  preference remains saved. Release builds must not show the Experiments or
  Console tabs; Follow-ups remains available behind the visibility preference.
  The first version has no Network tab or separate-window mode.

For a bounded seek investigation, enable **Preview timing trace** before moving
the playhead, then select **Console** in the developer dock. Keep the experiment
mode unchanged, make one paused seek within the same video, wait for Loading
to clear, then press Play once. Record the
video/audio `seek`, `readiness` and `start` labels, including pending/cancelled
outcomes; do not share screenshots containing private footage. These phases
can overlap and do not measure end-to-end seek or isolated decode time. Disable
the trace afterward to clear its in-memory values. If a player is replaced,
its per-player values disappear; `not sampled` is not a zero-millisecond result.
For a cut investigation, enable the trace, play once across the target cut,
pause, and inspect the separate boundary history (newest first). Record the
guarded frame, boundary hold, clock buffering/starting, and video/audio phase
events near that frame, including outcomes. The history retains up to 100 events
across player replacement and can be scrolled; disabling the trace clears it.
Events may overlap, may be missed, and do not measure displayed-frame or
audible-output timing. Do not share screenshots containing private footage.

Read-only inspection of the previously saved test project found one adjacent video join
at 17.3 seconds, but its source ranges skip 204 frames. The other video joins
had timeline gaps. That inspection preceded the owner's unchanged-split test.

- [ ] With the new preload change, play from before a gap into the following
  video and repeat the transition; note any loading delay and compare it with
  the prior behavior. If Loading appears, the playhead must wait until playback
  starts. Also check a cut that skips source frames and an unchanged split.
- [x] Pause while Loading and wait for readiness. Playback must remain paused.
  Seek away while Loading and verify that the old media cannot restart playback.
- [x] With an unmuted independent audio row active, verify audio pauses during
  video buffering and resumes with playback. Compare approximate sync without
  claiming frame accuracy.
- [x] Check a contiguous split for an unnecessary stop.
- [ ] Record app build, source and results. This manual acceptance does not
  certify every codec, browser scheduling condition or multiple-layer timing.

#### Dedicated audio short-cut acceptance

Use an isolated project and a voice recording whose source timing is easy to
recognize. Keep the original media unchanged.

- [ ] Put the recording on an audio row (or use Split audio), split it, and
  trim about 0.1 seconds from the start of the second adjacent clip. Close the
  timeline gap by moving that clip against the first. Play across the join:
  the removed sound must be skipped, not played as tolerated drift.
- [ ] Repeat with the second clip starting about 0.1 seconds before the first
  clip's source end. Playback must repeat the intended source range.
- [ ] Undo the source trims/moves and play across an unchanged contiguous split:
  there should be no added pause or repeated section.
- [ ] Mute the audio row, then unmute it; delete a clip and Undo. Only the
  current timeline's unmuted clips should be heard. Reopen the saved project
  and export a short MP4; compare the joins in an independent player.

Component checks verify seeks and continuous-split behavior, not native audio
quality. Record the commit/build, test media and listening/export result; these
manual audio checks were reported as working by the owner on 2026-12-01 for the
local correction. This is scoped workflow acceptance, not sample-accurate or
all-format playback certification.

#### Preview error catalog adoption

- After engine relaunch, use a disposable project and short copied test media.
  Supported originals must still play with optimization queued/running/failed,
  and normal progress/cancellation must not create error tasks.
- If an original becomes offline, expect Relink/reconnect guidance, the affected
  asset names, no source playback requests and **Refresh preview status**.
  Reconnect or relink and refresh; verify playback can recover.
- Player errors distinguish blocked permission, unsupported source, network,
  decode and interrupted loads. Codes/raw details stay collapsed. Unknown media
  or play rejections use a safe template and sanitized pending task, not a guessed
  cause. Audio/images must not receive video-optimization controls.
- Media readiness and playback-start deadlines are five seconds and do not automatically
  start conversion. **Retry preview** or **Retry audio** is explicit; press Play
  afterward. Timeline positions, edits and export sources remain unchanged.
- Test job timeouts using isolated mocks, not deliberate crashes on user work:
  no second prepare/cancel is allowed while the confirmation and subsequent
  snapshot refresh fail. Successful refresh releases only the preview-job gate.
  Timeline edit controls remain governed by their own existing guards.
- Failed optimization must show useful general checks (source/disk/permissions),
  optional-original playback guidance and collapsed diagnostic details. An
  off-timeline failed asset still records a local development follow-up. Neither
  polling/rerender nor showing the same failure in Preview should duplicate it.
- Verify new guidance and retry controls remain reachable using **View preview
  problem** and scrolling the viewport; error text must not overlap the frame
  or fixed source/job controls.
- Help search for `PREVIEW_READY_TIMEOUT` explains five seconds, explicit retry
  and optional original-video optimization. Preview availability must not say
  a timeline edit was rejected or promise that export will work.
- Enable Show developer tools in Help > Errors & troubleshooting, then open
  **Developer tools** in the status bar and select **Follow-ups**. Loading
  must succeed before treating an inbox as empty. Do not remove pending tasks
  merely because new definitions exist; investigate/test exact fingerprints first.

- Use owned/synthetic footage with distinct frame colours before/inside/after the removed range. Decode or sample the actual displayed video frames, not only `currentTime` or helper outputs.
- Trim to a range whose exclusive out-frame has a different colour: paused end and natural playback end must hold the inclusive final frame, including when the original/proxy continues past the trim.
- Join two same-source clips around a short removed range (under 0.25 s): playback must force a cut seek, not use ordinary drift tolerance. Check both forward skips and repeated/backward source ranges.
- Contiguous splits must not force a midpoint seek/pause. Gaps must show No clip here and re-entry must seek to the following clip. Shorter proxies must remain clamped.
- Rational/mixed native/project FPS, mapping edits and trailing audio-track gaps have component coverage. Repeat real-media acceptance on representative codecs/hardware before stronger playback claims; this is still an approximate HTML-video preview.
- Reject `video.play()` and dispatch a media error: verify the preview shows a useful error, does not repeatedly call play on clock ticks and recovers only after explicit Retry preview. Test with both an autoplay-policy rejection and a media decode/load error; successful retry in a synthetic component test does not certify browser codec or permission behavior.

### Export recovery catalog acceptance

- Relaunch after engine/schema changes. Use a disposable project with copied
  media and a short timeline. Start export, confirm progress, and verify a matching
  finished result can reveal its output. Check actual video/audio separately.
- Cancel a long-enough synthetic export. Acknowledgement may leave it running
  while cleanup finishes; Close stays unavailable until a matching terminal
  result. A completed export can win the race with cancellation.
- In isolated API/component fixtures, reject start with `OFFLINE_MEDIA`,
  `EMPTY_TIMELINE` or `TOO_MANY_CUTS`. Expect specific cause/action, unchanged project
  edits and no receipt lookup for a definitively rejected request.
- A busy rejection offers **Check active export**. Inspecting it must not start
  another render; failed inspection stays retryable.
- Inject a lost start reply, then idle/wrong/missing attempt status. Keep Start,
  Export again and Close unavailable; **Check export status** retries only the
  read. Only a matching receipt may show progress or a terminal result.
- During running export, fail a status read. Keep last-confirmed progress, explain
  that it may be stale, stop repeated polls and offer **Retry status check**.
  A wrong/absent attempt must not display an earlier completion or unlock Close.
- Lose a cancellation reply. Repeated cancellation stays disabled until matching
  status is received; status retry never resends cancellation or start. An older
  pre-cancel poll cannot overwrite the cancellation result.
- Known duration mismatch and cleanup failures show specific guidance, with raw
  diagnostic details collapsed. Leftover files must not be presented as verified
  output. A generic FFmpeg failure uses the failed-render fallback and creates a
  sanitized pending task, not a guessed codec/disk diagnosis.
- Force inbox recording failure only in a fixture. The failure must be visible
  without unlocking an uncertain export or retrying any mutation.
- At a small window size, scroll the export modal to reach the buttons and
  expanded details. Escape/focus containment must still respect running and
  uncertain-result locks. In Help, search `EXPORT_CLEANUP_FAILED` and
  `EXPORT_DURATION_MISMATCH`; applicability must describe failed rendering,
  not rejected timeline edits.
- Owner reported the previous preview walkthrough passes after relaunch
  (2026-11-03). This does not certify every codec or replace these export checks.

### Export settings acceptance

- Owner reports a 1080p / 60 fps export looks good (2026-11-03). Other presets,
  default-output and cancellation checks remain separate; this is not exhaustive
  codec, timing or failure-path certification.
- Relaunch after engine/schema updates. Use copied media and a disposable short
  project, not important ongoing work.
- Open Export. Expect MP4/H.264 + AAC, Project rate, Project size and Standard
  quality. The summary shows actual even-pixel dimensions and fps.
- Choose 60 fps, 720p or 1080p and High quality. Verify the summary before starting.
  At a small window size, scroll to reach all selectors and Start/Close. Options
  collapse while running; expanding them must not permit changes. Progress and
  the attempt's summary remain available.
- Play the finished file and inspect its video properties: H.264, selected fps
  and dimensions, expected timeline duration and audio sync. Higher output fps
  is frame duplication/drop, not motion interpolation; upscaling adds no detail.
- Repeat with a portrait or square project. Presets retain its shape, never
  stretch it into landscape; 720p/1080p/4K names use 1280/1920/3840 longest edge.
- After completion, change the next-export form. The completed attempt's summary
  must retain its actual settings. Export again uses the new choices; reopening
  Export resets the form to defaults. Saved project rate/canvas/clips stay unchanged.
- Cancel a long-enough export and wait for cleanup. Keep the existing uncertainty,
  busy inspection and matching-attempt checks in the recovery section above;
  fault injection belongs only in isolated fixtures.
- In Help, check the export guide and search `INVALID_EXPORT_SETTINGS` and
  `EXPORT_SETTINGS_MISMATCH`. Rejection and failed verification have different
  guidance; neither means saved timeline edits failed.

### Entrance/exit animation acceptance

- Relaunch for the saved-schema/engine changes. Use a disposable project with
  copied media, a video/image clip at least two seconds long and another visual
  layer if available.
- Select the clip, expand Properties > Animations. Expect None plus five choices
  for each end. Choose Fade in / Fade out; one bar appears with an entrance handle
  on the left and an exit handle on the right, each at about 0.5 seconds (shown as
  % of clip, seconds and frames). Apply.
  Draft changes alone must not save. Wait for Autosaved.
- Drag the entrance handle right and the exit handle left: they stop where they
  meet, so both together never exceed 100%. − / + change by 1%. A very short
  result shows "Too short to show". With only one end chosen, only its handle shows.
- Scrub to the first included frame, end of the entrance, middle and last included
  frame. Expect transparent, normal, normal, transparent. Playing should follow
  the same progression; audio should not fade.
- Try Zoom in/out, left/right slides and Rise/Drop. Zoom goes from/to 80% of saved
  size; slides go fully outside the canvas. Check a static position/scale/opacity
  adjustment combines with the animation rather than being reset.
- Apply, Undo, Redo and Remove animations. Close/reopen the project and confirm
  applied effects persist. Locked tracks and unconfirmed edits disable controls.
- Try typing entrance+exit over 100%. Expect readable rejection and no saved
  change. Trim or speed up the animated clip: the effects rescale with it instead
  of being rejected. Splitting keeps entrance on the left and exit on the right at
  the same on-screen length (capped at a half's full length). Undo restores the
  original clip/effects. A project saved earlier with fixed-length animations
  still opens and plays the same.
- Export a short sample, including 60 fps / 1080p if desired, and compare timing,
  position/scale/opacity with preview. Other layers starting/ending must not restart
  the animation. There may be small pixel differences from scaling/compression.
- Help > Animation catalog lists all ten real presets with descriptions and
  default/version details. Errors includes `INVALID_ANIMATION`; applying
  arbitrary custom keyframes and neighboring crossfades are clearly future features.
- Owner desktop acceptance is pending. Automated synthetic checks are not broad
  hardware/codec, long-project performance or frame-perfect color certification.

### Remaining K24/K26 acceptance gate

Use synthetic projects, fault-injected API responses and owned test files only. Keep this gate focused; it is not a request to rerun the full suite.

**K24 — API and media failure edges**

- The focused client API regression matrix exercises all 16 wrappers with rejected fetch, non-JSON HTTP error, schema-invalid success response and stalled request; it also checks a stalled response-body parse. Expect stable `UNREACHABLE`, `HTTP_<status>`, `BAD_RESPONSE` or `REQUEST_TIMEOUT` results, and an aborted request at the 15-second deadline. Keep actual UI-consumer checks for empty-vs-failed recent lists, default-folder retry, uncertain mutation recovery, failed media refresh, proxy reconciliation and preview retry; helper-only tests do not establish UI recovery.
- For read APIs that refresh recent projects, default-folder location, media status and proxy states, begin a request and then switch/reopen the project, change asset identity/source metadata, or change engine configuration before it resolves. The old response must not overwrite newer state; a default-folder response must not replace a location the user typed or cleared; failed snapshots must preserve last-known state where available and expose a way to retry.
- Start an authoritative project refresh from the first Editor, close that project, and reopen the same project before resolving the old request. The old Editor response must not update the reopened Editor; close/reopen must preserve the newly opened project's own state.
- For create/open, import, command and export mutations, inject lost responses after submission and verify the corresponding status/reconciliation path sends no duplicate mutation. A missing, evicted or restarted-engine attempt remains explicitly uncertain; no test may treat timeout as rollback.
- Cover close, recent/default-folder, media/proxy refresh, and preview recovery through their actual UI consumer, asserting codes/messages and explicit retry/reconciliation rather than only testing the shared helper.

**K26 — expected failures, correlation and privacy**

- Build a bounded inventory of expected filesystem, validation, offline-media, cancellation and cleanup failures at the engine/API boundary. For each, assert the stable domain code and actionable user message; only failures requiring operator diagnosis should receive a diagnostic ID. A normal rejection must not be relabeled as an unexpected 500.
- The engine preview-job regression deletes a referenced source after import, then replaces it with a directory and injects `EACCES`/`EPERM`/`ENOTDIR` on the source stat. Each case must return HTTP 422 `PROBE_FAILED` with an actionable message, no private path or diagnostic ID, and no proxy encoding; permission/path failures must use synthetic fault injection rather than changing real ACLs.
- A malformed preview-job action must return HTTP 400 `INVALID_REQUEST` with the stable validation message, exclude submitted paths and invalid values, and leave proxy encoding idle.
- A stale expected-project identity must return HTTP 409 `PROJECT_CHANGED` with refresh guidance, exclude its submitted folder path, and leave proxy encoding idle.
- A video with no usable frame-rate information returns HTTP 422 `UNSUPPORTED` with guidance that optimized preview is unavailable; it must not be described as a non-video asset or start proxy encoding.
- Inject private paths, tokens, request values and exception messages into representative expected and unexpected failures. Assert the intended response fields remain useful while structured engine records contain only the documented allowlist; test stderr and persisted JSONL correlation by matching the displayed UUID.
- A synthetic unexpected preview-source `EIO` verifies that the HTTP 500 response ID matches both the structured stderr record and persisted JSONL, while the path, token and exception message stay private.
- For a relink whose post-commit media reconciliation fails, keep command status pending until the hook settles, then return a successful committed result with one `PROJECT_PREPARATION_FAILED` warning. Verify the same diagnostic ID appears in the warning and completed operation status, and private exception details appear in neither response nor structured log.
- Legacy-log boundary reviewed: Windows launcher component stdout/stderr is captured without redaction. Electron client-resource load failures now log only an allowlisted error class and I/O code; other component output remains potentially path/detail-bearing, and crash-proof capture is not established.
- Desktop error-summary tests inject private messages/paths, a custom error name and an unrecognized code, verifying only the safe class/code is retained; they do not establish redaction for other component logs.
- Inject diagnostic-sink initialization and append/write failures. Confirm the reporter returns the server-generated ID, emits its structured record to stderr, and writes one safe `ENGINE_DIAGNOSTIC_SINK_FAILED` warning containing at most an allowlisted I/O code. Assert sink error messages/paths are absent; do not claim the record was persisted.

Record the exact test files and outcomes in the review status. Keep K24/K26 partial until the matrix is covered; these checks do not imply hosted CI, native-picker, real-codec, multi-client, crash-proof persistence or universal redaction acceptance.

#### Import/export lifecycle errors

These engine/API codes complement the launcher catalog. Import and export consumers surface their relevant codes/messages and correlated IDs where implemented; consistent behavior across all editor API/UI paths remains part of the K24 acceptance gate above.

#### Common unexpected-engine diagnostics (K26 slice)

- `ENGINE_UNEXPECTED_ERROR` (500): an unexpected route failure, with a server-generated `diagnosticId`. Reconcile mutation status before retrying; no rollback is implied. `PROJECT_OPERATION_FAILED` and successful `PROJECT_PREPARATION_FAILED` warnings also carry diagnostic correlation.
- Search the local stderr capture and engine-owned diagnostics JSONL for the displayed UUID. Windows quick-start captures inherited engine stderr in the session desktop error log; manual starts also persist structured engine diagnostics under the engine data directory. No telemetry or complete crash-proof persistence is claimed.
- The new JSON record includes time, code, registered route/method and up to three allowlisted error-class/I/O causes (e.g. ENOSPC). It intentionally omits raw exception text/stacks, paths, request/query/parameter/body/header data and caller request IDs. Unknown causes may have only an Error category or no causes; this is not a complete root-cause trace.
- The engine writes these structured records to `<ENGINE_DATA_DIR>\diagnostics` (default `%USERPROFILE%\.video-editor-prototype\diagnostics`) as JSONL, independently of launcher capture. Each engine run is limited to three 1 MiB files. At startup, inactive runs older than 14 days are removed and inactive runs are pruned toward a 10 MiB soft budget; potentially active runs are preserved, so storage can exceed the target. Sink failures emit a warning to stderr and do not change the underlying operation.
- Failed proxy background jobs carry a safe `BACKGROUND_JOB_FAILED` diagnostic ID and a generic message in their status; raw runner and cleanup error text/paths are not exposed there. The preview-failure badge exposes the generic message and ID. Verify engine stderr contains the matching structured ID without the injected source path/message. This does not imply other expected or background failures have been correlated.
- Unexpected per-file import failures and generic background export failures also carry diagnostic IDs. Import responses show a safe recovery message and ID; export preserves its existing error text and adds the ID. Their structured stderr records contain allowlisted cause metadata, not raw error text or paths. Expected typed import/export failures are not relabeled as unexpected.
- Unavailable/unknown component details and recovery hints are inline in the status area, so recovery guidance does not depend on hover.
- Tests inject private strings in excluded surfaces and verify absence from structured records, preview responses and failed proxy status, matching IDs, valid UUIDs, cyclic/deep causes, malformed JSON 4xx and retained UI correlation. A cancellation cleanup failure also verifies its path stays out of status and structured logs. Existing component logs and expected-domain error messages are not universally redacted by this slice; inspect/redact them before sharing (R5).

| Code | Meaning | Workaround / next action |
|---|---|---|
| `PROJECT_CHANGED` (409) | The originating project was closed, switched or reopened before import/export validation or metadata commit | Select the intended project and retry; stale work does not transfer to the newly opened project |
| `IMPORT_FAILED` (500 for a batch commit; per-file failures also use this code) | Import preparation or project commit failed | Read the message; check source/project permissions and free space, then retry after reconciling the project |
| `IMPORT_CLEANUP_FAILED` (500) | Import failed and a newly copied media file could not be removed | Inspect the listed path after work settles; close readers/check permissions; remove only the reported uncommitted copy, never existing project assets |
| `EXPORT_BUSY` (409) | Another export is validating, rendering, verifying or settling cleanup | Wait for settlement before starting again; reset/cancel does not release a live writer early |
| `EXPORT_CANCELLED` (409 during start) | Cancel/reset invalidated asynchronous preflight before rendering began | Retry only in the intended open project |
| `EXPORT_FAILED` (job status) | Rendering, duration verification or exclusive output publication failed | Read the message; check originals, permissions/free space and hard-link filesystem support; existing output files are not overwritten |
| `EXPORT_CLEANUP_FAILED` (job status) | A failed/cancelled export could not remove its owned output/partial path | Inspect the listed paths after the writer exits; close readers/check permissions and remove only that job's files |

Project switches and engine shutdown await proxy/export writer settlement. FFmpeg's abort error alone is not proof the child exited; cleanup waits for its close event. A completed `done` export remains on disk after a later cancel. Cleanup errors from jobs invalidated by reset go to engine stderr (captured in the launcher's desktop error log), not into the next project's status. Manual-launch stderr is outside launcher retention.

#### Project persistence and recent-list recovery

| Code | Meaning | Workaround / next action |
|---|---|---|
| `CORRUPT` (422) | Neither main nor backup passes shape/relational validation, or a save attempts invalid project data | Preserve both files. Read the named invariant; restore a known-good copy. Do not fix dangling references by guessing or delete the backup |
| `STORE_IO_FAILED` (500) | Project files cannot be inspected/read for a reason other than absence | Check the reported path, permissions and storage availability. I/O failure is not automatically treated as corrupted data |
| `SAVE_FAILED` (500) | Preparing/replacing main or backup failed | Check permissions/free space and retry. The engine does not adopt the failed edit; a recovery save never promotes corrupt main data into the usable backup |
| `SAVE_CLEANUP_FAILED` (500) | Save failed and owned temporary-file cleanup failed too | Preserve main/backup. After work settles, inspect the reported UUID temporary path and remove only that failed operation's temporary file |
| `RECENT_UPDATE_FAILED` (warning on successful create/open) | The project is saved/open, but recent-list bookkeeping failed | Continue editing or open by folder next time. Read the editor warning; check index permissions/storage. Do not recreate the successfully created project |
| `RECENT_INDEX_INVALID` (500 for list) | The index is damaged or has invalid fields | Open projects by folder. Preserve/rename the reported index before rebuilding it; it is not silently discarded or overwritten |
| `RECENT_UNAVAILABLE` (500 for list) | The index or a referenced project cannot be inspected | Check the reported path/permissions and reopen the Projects screen after correcting it; a failed list is not displayed as "No recent projects" |

Backup-only valid projects remain selectable in recents. Invalid main data falls back to a validated backup and warns on open; saving that recovered state preserves the existing backup. These guarantees cover awaited filesystem failures, not power loss, fsync durability or concurrent independent engine instances.

Regression tests isolate client/Ollama/project configuration, block ordinary user start/stop operations during the suite, and clean up only recorded test identities. They test malformed state, command-name FFmpeg overrides, and retry after a simulated child termination failure.

### Log retention and storage warnings (launcher only)

The first retention slice is implemented for Windows quick-start logs. It is **not** an in-app alert system or unified engine/vision logging service. Manual launches below are outside this retention policy. There is no background timer: cleanup and threshold checks run during script startup/shutdown or a manual cleanup command.

The launcher creates `log-settings.json` in the project-key log directory with these defaults:

```json
{
  "enabled": true,
  "retentionDays": 14,
  "maxTotalMB": 250,
  "keepRecentSessions": 3,
  "minFreeDiskMB": 1024
}
```

- Edit this local JSON while no launcher operation is running. All fields are required: `enabled` is boolean, the other fields are integers. Retention days (1-36500) and total MB must be positive; recent-session count and minimum free MB can be zero. `enabled: false` disables deletion, not usage warnings.
- The age starts when cleanup first verifies that all recorded session writers have exited, not at session creation. This deliberately delays deletion after an unobserved exit. Active sessions and their recorded children, `preserved: true` sessions, the latest configured number of closed sessions, unknown/corrupt sessions and links are protected.
- Eligible closed sessions are removed oldest-first if expired **or** if usage exceeds the soft target. Budget pressure may delete an eligible session before the age limit. The target is not a hard cap: active logs are never truncated or rotated to force compliance. A file-open check also skips a session whose files are in use.
- `session.json` is internal lifecycle metadata. To retain a closed session for investigation, set its `preserved` field to `true` while no launcher operation is running. Do not edit writer identities or process state.
- Old root-level `.log`, `.err` and `.jsonl` files count toward usage but are never automatically deleted. Operational state/configuration, project data, media and exports are not cleanup targets. Review legacy logs manually only after their writers have stopped.

Preview and then apply from the app folder:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\cleanup-logs.ps1 -DryRun
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\cleanup-logs.ps1
```

The JSON result includes `status` (`completed`, `partial` or `failed`), `exitCode`, projected/actual `remainingBytes`, `protectedBytes`, `legacyBytes`, `usageComplete`, successfully selected/deleted and `failedSessions` directories, plus coded warnings. Exit code `0` means cleanup completed, `2` means it was partial or could not fully account for storage, and `1` means every attempted deletion failed or configuration/cleanup failed before a result was produced. JSON is written to stdout; warnings go to stderr and the local diagnostic log. A dry run deletes no logs and does not update closed-session metadata, but creates its own diagnostic session and may write warnings. Usage is remeasured after deletion and warning logging; it remains a snapshot and can grow while the app is running. If links or unreadable paths prevent full accounting, `usageComplete` is false and reported bytes are a lower bound.

Warnings appear in the terminal and local diagnostic log, not yet in the app. Pending: nonblocking in-app storage alerts, periodic checks, usage/configuration controls and Open logs / Preview cleanup / Retry actions.

Safety regression checks use small isolated synthetic logs, not user projects or a full disk:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\test-log-retention.ps1
```

## Launch options

### A. Desktop app (Electron), the main way

Electron starts the engine for you and stops it when the window closes.

```powershell
# terminal 1: client dev server (must run first)
pnpm dev:client

# terminal 2: desktop shell
pnpm dev:desktop
```

The shell loads `http://127.0.0.1:5173`. Set `VE_CLIENT_URL` to use another address.

### B. Browser only

Useful for quick UI checks and the browser tests. There is no native file dialog, so the Assets pane shows a text box for a full file path.

```powershell
# terminal 1: engine
pnpm dev:engine

# terminal 2: client
pnpm dev:client
```

Open `http://127.0.0.1:5173`. The engine uses the dev token `dev-token` on port 7878 unless you set `ENGINE_TOKEN` and `ENGINE_PORT`.

### Vision service (optional until M4)

```powershell
cd apps\vision
python -m uv run python -m app.main   # serves on 127.0.0.1:7879
```

The engine reports it in the diagnostics. The editor works without it.

## Before you start: clean-state checklist

Stale processes cause confusing failures (K5).

```powershell
Get-NetTCPConnection -LocalPort 7878,5173 -State Listen -ErrorAction SilentlyContinue
```

If something is listening that you did not just start, find its owner with `Get-CimInstance Win32_Process -Filter "ProcessId=<pid>"` and stop it with `Stop-Process -Id <pid>`.

## Automated checks

```powershell
pnpm test        # unit and real-FFmpeg tests; prints a warning if FFmpeg is missing
pnpm typecheck
pnpm lint
cd apps\vision; python -m uv run pytest
```

Use the test runner's reported totals; the expected count changes as focused regression tests are added. Check any FFmpeg skip warning before interpreting the result.

## Test media

Keep a small kit of clips in a folder outside the repo:

- A short clip (5-10 s), 1280x720, 29.97 fps (the Slice B demo clip).
- A 1080p clip at 25 or 30 fps, 20-30 s.
- A clip with no audio, and an audio-only file.
- A still image (PNG or JPEG) to test supported image import, and a text file renamed `.mp4` (should fail cleanly).

Generate a synthetic clip with FFmpeg if needed:

```powershell
ffmpeg -f lavfi -i testsrc2=size=1280x720:rate=30000/1001 -f lavfi -i sine=frequency=440 -t 6 -c:v libx264 -pix_fmt yuv420p -c:a aac demo.mp4
```

## Manual test checklist

Mark each as Pass, Fail or N/A with the date and build (`git rev-parse --short HEAD`). Log failures as Known issues in [doc 10](./10-future-features.md).

### M1: shell
- [ ] The app opens with Assets, Preview, Properties, optional Assistant and Timeline. Resize pane dividers by dragging or keyboard arrows; hide/show Assistant and verify Properties stays immediately beside Preview. Saved widths survive reopening and Reset layout restores defaults.
- [ ] Diagnostics show the engine, FFmpeg and vision as `ok` (vision may be down).
- [ ] Closing the window stops the engine (check port 7878 is free afterward).

### M2 Slice A: projects
- [ ] Create a project: name, parent folder (native picker), frame rate, resolution. A subfolder named after the project appears with `project.json`.
- [ ] The project appears in recent projects. Close and reopen it from there.
- [ ] Open a project by choosing its folder.
- [ ] Damage `project.json` (keep the backup): the app recovers from the backup with a message.
- [ ] Force-kill Electron from Task Manager: the engine process also exits.

### M2 Slice B step 1: import
- [ ] Import the demo clip by reference. It appears with resolution, fps and duration.
- [ ] A new video can be placed and previewed from its original without starting conversion. Right-click Prepare optimized preview only when desired: the badge goes Optimization queued/Optimizing preview n% then Preview ready.
- [ ] "Match the first imported video" sets the project fps to the clip's fps.
- [ ] Importing the same file again is rejected as already imported.
- [ ] Import a PNG or JPEG alongside the fake `.mp4`: the image imports as an image asset, and the invalid file shows a per-file error without blocking the image.
- [ ] With "Copy files into the project" on, the file appears under `media/`.
- [ ] Delete a proxy in `proxies/` while the test project is closed, then reopen: its missing reference clears, the original is used, and no conversion starts. Explicit preparation can regenerate it.

### Legacy caption compatibility

- [ ] After relaunching the new build, open a **copy** of an existing v1 project.
  Check the migration notice. The project is converted in memory. Opening alone must not rewrite the main or backup files.
- [ ] Make a normal undoable media edit on that copy, close and reopen: media
  edits remain intact and there are no invented subtitles. For this media-only
  fixture the disk format is v9. Projects with stored SRT sources use v10.
  See [the writer](../apps/engine/src/projectStore.ts) and [storage conversion](../packages/schema/src/dialogueStorage.ts).
  Keep the original copy separate; do not open upgraded work in older builds.
- Caption cue add/edit/remove, malformed/overlapping timing, exact Undo/Redo,
  autosave/reopen, legacy backup recovery and unsupported-version no-overwrite
  behavior are covered by isolated automated fixtures. Do not hand-edit a real
  project for fault tests.

### Manual caption workspace and Preview

Use a project copy, keeping the pre-upgrade original out of older app builds.

- [ ] Open and close Text & Subtitles from the header or Application menu. Timeline height and width
  should stay fixed. Verify the ruler, subtitle rows and text clips scroll
  together. Resize the timeline manually and verify the height survives.
- [ ] Mix a text clip with two subtitle cues. Check chronological order
  in the list, with text first at matching starts. Select each and check
  Properties. Hidden and locked clips remain listed. Navigation alone
  leaves history unchanged. Save both edits and check Undo, Redo and reopen.
- [ ] Change a saved cue's text and end frame. Reselect it from the list and
  timeline by click and Enter. Verify the playhead seeks to its saved start
  and both fields survive. Switch to another cue with one click. Undo and
  Redo must restore the wording and timing together. Repeat by collapsing
  or leaving Captions. Check that Cancel draft makes no edit.
- [ ] Tab between start, end and text. Temporarily set start past end. Confirm
  the draft stays editable, switching and export are blocked and no edit is
  sent. Correct end, type two lines with Enter, then try Export SRT directly.
  Verify both lines and the new times. Repeat with a media clip and Export
  with Burn in captions. Verify the edited wording and exclusive end frame.
- [ ] At an empty playhead position choose New caption at playhead. Enter Unicode
  and multiline plain text and whole-frame start/end values, then Add caption.
  Before Add no project change is saved. Switching cues stays blocked until
  Add caption or Cancel draft.
- [ ] Select a cue in the lane/list: playback pauses and seeks to its start while
  the media selection remains unchanged. Save wording/timing changes, Undo/Redo,
  close and reopen; the saved text/timing and cue count agree.
- [ ] Try blank text, fractional/empty frames, end before start and overlapping
  cues on this copy: show validation and save nothing. Adjacent cues are allowed.
- [ ] With no text draft, drag a block to move it, then each edge to retime it:
  motion stops at neighbors/zero and retains at least one frame. Release makes
  one Undo step; Escape/cancellation discards the drag.
- [ ] Put the playhead inside a cue and Split caption: both halves keep the text.
  Edit their words separately. Merge with next joins chronological neighbors and
  any gap, with a newline between texts. Each operation and Delete caption undo
  atomically. Caption-focused S/Delete must not split/delete a media clip.
- [ ] Zoom, Fit timeline, horizontal-scroll and Follow playhead: captions remain
  aligned with the media ruler and both playheads. Resize the timeline and
  collapse/expand; controls remain reachable by scrolling the panel.
- [ ] Preview uses bottom-centered white text with a dark shadow and wraps long
  lines. Change canvas aspect and scrub across start, adjacent end/start, gaps
  and exclusive end; text follows without moving with clip transforms/crop.
  Literal markup stays text, not styled HTML. Test captions on media, gaps and
  after media ends; editor playback reaches the last cue.
- [ ] Finish or cancel text drafts, then use Replace from SRT in Text & Subtitles with a small UTF-8 file with
  multiline text. With existing cues, Cancel replacement: nothing changes.
  Import again and confirm replacement: only captions change. One Undo restores
  the old lane; one Redo restores the import. Reopen to check persistence.
- [ ] Try a malformed or overlapping SRT: reject the whole file, preserving
  existing captions. UTF-8 is required, the file cap is 2 MiB, times round to
  project frames, and very short collapsed cues are rejected rather than moved.
- [ ] Export SRT, check the actual downloaded file and import it into a disposable
  project with the same frame rate. Verify wording, multiline text and times.
  Literal markup stays plain text. Blank lines within one cue show export guidance.
- [ ] Select a Title, change its font size and click a saved caption.
  Confirm the title saves once before the cue opens. Edit the cue and
  select the Title again. Check that the cue saves once and its editor
  clears. Repeat with invalid values and a new caption awaiting Add or
  Cancel. Selection must stay with the unresolved draft. Confirm a locked
  Dialogue row remains readable and media selection is unaffected.
- [ ] Video Export starts with Burn in captions off. A short export should
  contain no subtitles and end at the last media clip as before.
- [ ] In a 30 fps project with one second of media, create a one-frame
  caption at frame 2 and another spanning frames 10 through 14. Enable
  burn-in and choose 24 fps. Check that only frame 2 is listed. Use
  project rate should clear the warning without starting a job. Export
  both ways on separate attempts. Verify the short cue appears at 30 fps
  and disappears at 24 fps, the longer cue survives both, and SRT times
  are unchanged. Reopen the dialog and confirm project-rate defaults.
- [ ] Enable Burn in captions and export saved cues before/on/after media:
  captions draw over the picture/gaps; the tail extends over black with silence.
  Scrub start/exclusive-end boundaries and review native font/wrapping, including
  your language and portrait/landscape canvases. Try another output frame rate.
  Unsaved drafts are not rendered. Styling controls and speech generation remain
  unavailable; these native acceptance checks are separate from synthetic tests.

### M2 Slice B step 2: timeline and preview
- [ ] "Add to timeline" places the clip at the start; adding again appends it after the last clip.
- [ ] Click or drag in the ruler or lane to scrub; the preview and timecode follow.
- [ ] Play and pause (button and Space); Speed 0.5x, 1x, 1.5x and 2x change the pace.
- [ ] Preview's Canvas aspect ratio offers 16:9, 9:16, 1:1 and 4:3. With clips present, change each ratio: playback pauses, the displayed canvas/dimensions and export summary agree, and clip timing/appearance values stay unchanged. Check Undo/Redo and reopen preserve the expected dimensions. Make a short export and check its shape. Existing custom ratios show Custom until changed; unresolved edits and closing disable the control.
- [ ] In Preview, use the separate view − / + controls, scroll the enlarged
  frame horizontally and vertically, and choose Fit preview. Repeat in portrait
  and landscape with the developer dock open and closed: the aspect selector,
  preview tools and source status stay visible, and the canvas remains clipped
  to the export frame. Check selection, dragging, crop and text editing while
  zoomed. View controls must not commit an inline text draft or change clip
  Appearance/Zoom, project data, Undo history or export. The view resets to fit
  when the editor is reloaded; this is distinct from Fit to canvas.
- [ ] Select a visual clip and toggle Crop beside Preview. Four edge and four corner handles replace resize handles. Drag each type in Free-form mode; Preview and Properties > Crop update live. Release saves one Undo step. Escape or cancellation discards the gesture; a plain click makes no history entry.
- [ ] Right-click the picture: the Crop section shares the toggle and Free-form/Project aspect locked choices with Properties. In locked mode, drag horizontal, vertical and diagonal handles; the retained picture uses the current project ratio (within source-pixel rounding), including a landscape source on a portrait canvas. Selecting the constraint alone does not crop until the next edit.
- [ ] In Properties > Crop, set left to 10% and Tab to top for 15%. Switch
  clips with one click. Return and verify one Undo restores both original
  edges and Redo restores both edits. Repeat with Enter and leaving Crop.
  Escape or Cancel crop draft discards the group. Empty or invalid input
  must block switching and export until corrected or discarded. Reset crop
  removes saved crop without saving intermediate edits or changing effects.
- [ ] Use a 640×360 clip in a 360×640 project. Turn on Crop mode and Project
  aspect locked. From an uncropped clip, type 4 then 0 in left and press
  Enter. Undo, paste 40 and click Export. Both should result in left 54.1797%
  and right 14.1797% (rounded). Compare Preview and the exported framing.
- [ ] Crop a moved/resized clip with zoom and entrance/exit effects at an interior playhead frame. Switch canvas ratio and resize the Preview pane: the outline remains on the displayed cropped picture. Export a short sample and compare removed content, fit, placement and motion. Check save/close/reopen on a test copy.
- [ ] Locked tracks, pending edits, closing and offline sources cannot crop. An extreme source/project ratio outside inset limits explains why aspect lock is unavailable; Free-form remains available. Do not modify real project files to simulate faults.
- [ ] In Free-form Crop, drag just the left edge: only that edge moves; the right edge, top/bottom and retained source landmarks stay in place without enlargement/recentering. Repeat on an already cropped clip and in portrait/landscape with zoom. Appearance/Fit and resize handles must be unavailable during Crop, and toggling Crop during a resize must cancel its transform draft. Exit Crop to move/resize again.
- [ ] Right-click near all canvas edges with a small Preview pane. The entire menu is above the editor, can extend beyond the canvas and stays inside the window (scrolls if needed). Verify all entries remain clickable and Escape/outside click/scroll dismiss it. Compare the in-place crop against a short export: a retained source landmark must occupy the same pixels before and after cropping.
- [ ] With Crop off, both right-click constraint choices and the Properties constraint selector are greyed out. Enter Crop: they enable, and the menu radio dot/Properties status identify the same selected constraint. Switch constraints, exit and re-enter Crop: the choice stays indicated without changing saved crop data.
- [ ] Select a resized/moved picture at the playhead, then use Fit to canvas below Preview and from its right-click menu. Position resets to center and base scale to 100%; proportions, opacity, crop and effects stay unchanged. Playback pauses. Check Undo/Redo and a short export; a retained zoom may still enlarge the picture. Locked tracks, pending edits and unavailable selections disable Fit.
- [ ] With zoom/slide effects present, pause partway through the effect, switch to 9:16, resize and move the clip, then switch to 16:9. The selection border and corner handles must follow the actual picture, not its unanimated bounds. Resize/move again, scrub and use Undo/Redo: the animation must remain intact without doubling the saved scale. Fully offscreen slide endpoints show guidance and no resize handles; move inside the slide to edit.
- [ ] Help > About shows the credit, thank-you note, support link(s) and open-source credits; the link opens in the default browser, not inside the editor window, and the tab still works offline.
- [ ] Follow the [manual local report walkthrough](./19-in-app-help.md#manual-local-report-creation-and-sharing)
  with synthetic text: Save report locally must say not sent, reopen must preserve
  the report ID, sharing edits must not change the saved original, and deletion
  must require confirmation. Developer tools and an engine connection are not
  required. Do not paste private app-page content or media URLs into reports.
- [ ] Previous frame / Next frame beside Play and Left / Right arrows pause playback and move one project frame. Check timecode across a second and a clip cut, including gaps and a fractional-rate project. Playback speed and clip speed must not change the step size. At the start/end, repeated steps stay within the included frames; both buttons are disabled on an empty timeline. Holding an arrow repeats steps.
- [ ] Frame-step arrows must not move the playhead while typing, adjusting a slider/dropdown, resizing a pane by keyboard, or using Help/Export dialogs. Modified arrows must not step. Selection, saved project state and Undo history remain unchanged. On short owned footage with visibly distinct frames, wait for decoding and verify the actual picture on both sides of a cut; an exact timecode/source seek alone does not certify decoded-frame accuracy.
- [ ] Play across a cut to another video, then pause; confirm the newly active preview video stops immediately and does not resume from a late playback request.
- [ ] Split (button or S) at the playhead; the two halves play back-to-back with no visible gap.
- [ ] Select a clip and Delete it; playing across the gap shows "No clip here", then resumes with the next clip.
- [ ] At the end of the timeline playback stops and holds the last frame (K6).
- [ ] Zoom in and out keeps the playhead and clips aligned.
- [ ] During playback, scroll horizontally using a trackpad/Shift+wheel or scrollbar: Follow playhead turns off, the view stays where you scroll, and playback continues. Pause/resume must not force follow back on. Enable Follow playhead to return to the playhead; vertical scrolling alone must not disable it. Keyboard-scroll the focused timeline area as well.
- [ ] With a nearly three-hour timeline, choose Fit timeline to see the full duration, and zoom out beyond the former 10 px/s limit. Hour labels must distinguish 01:00:00 from 02:00:00. Zoom in again around the visible playhead (or the viewport center when off-screen); playback, clip positions and trims must be unchanged. Fine frame edits require zooming back in.
- [ ] Close and reopen the project: the clips are still there.

### Demo-media: still images
- [ ] Import a PNG or JPEG: the asset shows image dimensions and a five-second duration at the project's frame rate, with no video proxy badge.
- [ ] Add the image to the timeline: it appears as a five-second clip and the preview displays it while the playhead is over the clip.
- [ ] Scrub within the image clip and across its end; the image remains visible for the clip and the preview shows the appropriate gap or next clip afterward.

### Fast time-to-edit acceptance

- [ ] Use owned short and long supported footage by reference, including silent video. Measure import acknowledgement, editable registration, first frame and seeks separately against the proposed targets in [Preview and Export](./05-preview-and-export.md). Record hardware, codec/resolution/FPS, storage, cache state and background work. Copy mode also waits for copying; do not report synthetic metadata tests as three-hour performance measurements.
- [ ] Play an original across video, gap and video again. The Preview frame
  and viewport heights must stay fixed. Check Assets for optimization status
  and controls, including progress, cancellation and retry. Check slow or
  unsupported playback pauses with recovery actions after five seconds.
  Retry preview must not start optimization or automatically resume.
- [ ] Prepare while playing: a finished proxy must not interrupt the original. Pause: Optimized preview is adopted at the same playhead; no unexpected resume. Compare trimmed frames/audio before and after the switch.
- [ ] Cancel both queued and running preparation. Wait for cancelled/settled status, then explicitly retry. Originals, assets, clips and timeline history remain intact; partial output is cleaned. Cancellation after publication begins may finish as Preview ready and must not remove that completed proxy.
- [ ] Reopen/relink with complete, absent and deleted caches: no implicit conversion starts. Close during preparation only after saving, and confirm reopening does not restart it. Use isolated fixtures for stale-response, decode, cleanup and API timeout injection; reconcile status rather than assuming a timed-out control succeeded.
- [ ] Export a trimmed timeline with and without a proxy and verify original-source output at project settings. Preview optimization must not lower export resolution. VFR/HDR/rotation, broad codec coverage and latency certification remain separate acceptance work.

### Selected-clip properties

- [ ] Appearance, Animations and Zoom start collapsed. Expand any heading with pointer or keyboard when needed; collapse/reopen without applying must preserve its draft and send no edit. An expanded section stays expanded after a save confirms; selecting another clip collapses the sections and shows current values. Clicking empty timeline space or a track row moves the playhead/selects the row but keeps the selected clip and its Properties. Properties has no Trim section; trim by dragging clip edges on the timeline.
- [ ] Select a timeline video/image clip. Properties shows its asset, track, start, duration and saved clip speed. No selection/deleted selection gives guidance instead of editing the wrong clip. Audio-row clips have trim/speed controls but no visual appearance controls; still images have no speed control.
- [ ] Drag a clip's left/right edge on the timeline to trim it. Out is exclusive; head trim moves the start, and extension follows existing ripple rules. Undo/Redo restores the clip and affected neighbors.
- [ ] Expand Appearance. Drag the Zoom slider: the preview follows while dragging and saves once on release (one Undo step). Click − / + several times quickly: each click moves 1% and the burst saves as one Undo step. Type 150 in the Zoom box and press Enter or Tab away to save. Then change center and opacity, and compare paused/playback preview with a short export. Center uses normalized project-frame coordinates; scale is relative to the fitted media, not source pixels. Content outside the frame is clipped; opacity does not change audio volume.
- [ ] Reset appearance, Undo and Redo, split/move the clip between visual tracks, and close/reopen. Saved appearance and inherited split appearance must remain consistent in preview/export. Test both a still and video, including a non-16:9 project.
- [ ] Change selection while values are unsubmitted: drafts must not leak to the next clip. Locked tracks, pending edits and project close disable property edits with an explanation. No per-keystroke save, duplicate Apply during a pending edit, or automatic playback resume.
- [ ] On a short video with audio, set speed with the slider (saves on release), − / + (0.05x) or by typing, at 0.25x, 0.5x, 1.33x, 2x and 4x. Start/source bounds stay fixed; timeline duration rounds to whole frames and every later same-track clip shifts by the duration change while preserving gaps. Other video/audio rows stay fixed. Preview and a short export should agree on source content, duration and preserved pitch.
- [ ] Change speed on an independent audio row, including a loop-extended clip. Confirm looping occurs in source time and compare preview/export. Undo/Redo restores all affected timing; close/reopen preserves the saved speed. Invalid speed, locked tracks and pending edits must not save changes.
- [ ] Drag both trim edges, split and move a sped-up/slowed clip. Trim deltas are speed-aware and split halves preserve source continuity and total duration. At very slow speed, an unrepresentable whole-source-frame split explains how to retry nearby instead of silently shifting timing. Ordinary moves preserve neighboring clips. Check a blocked drop cancels without a history entry. Test explicit trim extensions separately.
- [ ] Apply an entrance and exit to a visual clip and compare playback with a short export. Between-clip transitions remain planned. The timeline transport's playback speed remains a preview-only control and does not change saved clip speed/export.
### Zoom range acceptance

#### Adjacent ranges after splitting (ZOOM-01)

On a disposable 60-frame clip at 30 fps, set adjacent linear zooms from
10–50% (100–150% scale) and 50–70% (150–200% scale). Split at frame 45.
On the left clip change only the first end scale to 175%. Expect both adjacent
scale values to become 175% with no alert. Check saved values after autosave,
Undo (150%) and Redo (175%). Repeat from the original at frame 50 as a control.
Moving the first end into the second range must still be rejected.

#### Rejected property drafts (ZOOM-03)

- [ ] Repeat the two split cases above. On the left half set the first end time
  to 80%, overlapping the second range. Leave the field. Expect Change not
  applied in the header and a Zoom warning below the scrollable controls.
  The file should remain unchanged. Restore the prior time, then confirm a
  valid scale change saves and can be undone and redone.
- [ ] With a disposable video containing sound, enter speed 6 and volume 120%.
  Restore speed to its original value. Volume should still show a warning.
  Correct volume, then check Appearance opacity above 100%. Deselect the clip
  to discard the rejected draft. Verify the warning clears.

#### Export zoom timing (ZOOM-04)

- [ ] With a rebuilt engine, place a high-contrast centered marker in a
  60-frame project at 30 fps. Zoom linearly from 1× to 1.5× over frames
  6–30 and use smoothstep to 2× over frames 30–42. Export at project FPS.
  A 128 px marker should measure about 128, 192, 224 and 256 px on frames
  6, 30, 36 and 42 respectively (allow 2 px). Split at 24 and re-export.
  Check for identical framing around the cut and no jump in scale.

#### Split zoom labels and independence (ZOOM-02)

- [ ] Use the adjacent ranges above. Split at frame 45. On the right, both
  ranges should say Completed. Open Show transition timing for the first.
  Verify -260% and -100% without modifying the saved project.
- [ ] Undo the split, then split at frame 24. The first range crosses the cut
  and shows Partially visible on both halves. The second says After clip on
  the left and shows ordinary percentages on the right.
- [ ] Delete the left half, move the right, copy it to an overlay and edit
  only the copy's first end scale to 175%. Reopen and confirm the original
  remains at 150%. Check that the copy retains its own edit.

#### General zoom checks

- [ ] Multi-zoom ranges: add a range at the playhead and verify it uses an available gap without overlapping existing ranges. With Zoom open, the summary, timing and scale controls are visible while Advanced options is collapsed; expand it to reach easing and focus. Confirm the transition start/end handles change the range timing, while later ranges inherit the previous ending scale. Set transition start/end at the playhead, drag both markers and adjust scales; Preview follows drafts and one commit saves one Undo step. Selecting a timeline range opens that range's properties. Invalid/out-of-clip points and overlaps explain the problem without saving.
- [ ] Add adjacent ranges and verify scale continuity; test Linear, Ease In, Ease Out and Smoothstep. Before the first range, the clip holds that range's start scale with centered focus; between ranges it holds the prior end state; after the last range it holds that range's end state.
- [ ] Pick a focus point in Preview for each range. Confirm the selected range's source-relative target and pan update correctly, preserve the clip's saved Appearance position as anchor, and remain defined when the target lies outside an asymmetric crop. Combine with Appearance scale/position, crop and entrance/exit animation.
- [ ] Trim, change speed and split a clip with multiple ranges: every frame's scale/focus motion stays continuous at the cut and ranges remain correctly rebased. Remove a middle range and confirm the following range reconnects to the previous end scale without invalid data; remove the only range and Undo/Redo. Close/reopen and confirm saved ranges persist. Timeline bars/markers select and update live during drag. Export a short clip and compare timing and framing with Preview; audio rows and locked tracks offer no zoom edits.
- [ ] Open a copy of a version-6 project containing a two-point zoom. Confirm it loads as one centered Smoothstep range, opening does not rewrite the file, and the next save writes schema version 9. Keep the original for older builds.

### Canvas editing in Preview

- [ ] Stack two visual clips (one smaller via Appearance). Click the front picture in Preview: it gets a blue outline with white corner handles and Properties shows it; clicking where only the back picture is selects that one instead. Clicking empty canvas keeps the current selection.
- [ ] Drag the picture: Preview and the Appearance Center sliders follow; releasing saves one Undo step. A plain click (no drag) saves nothing. Drag a corner handle: the picture resizes around its center keeping proportions and the Zoom slider follows.
- [ ] Snapping: dragging near the canvas center, an edge or another picture's edge/center shows a pink guide and snaps. Hold Alt to move freely; Snap off below the Preview disables it. Resizing also snaps an edge to the guides.
- [ ] Start playback, then click or drag on the canvas: playback pauses first and the outline is hidden while playing. On an animated or zoomed clip, the outline shows the resting position.
- [ ] Right-click a picture: Bring forward/to front are disabled when nothing overlaps it in front, Send backward/to back when nothing is behind. Each choice moves the clip to another visual track at the same time (adding a track when needed), Undo restores it in one step, and the timeline shows the change.
- [ ] Lock the clip's track: the picture can still be selected but has no handles, cannot be dragged and has no enabled layer actions. Export a short clip after moving/resizing and compare its placement with Preview, including a non-16:9 project and a square image.

### Autosave and backup recovery

- [ ] Rejected edits show a readable cause, impact and next step. Technical codes
  are under Error details. After an update, an invalid-command rejection suggests
  restarting; a confirmed rejection must not require loading/reviewing the project.
- [ ] On an isolated fixture, lose an edit response and its status receipt. The
  message must not claim the edit failed or succeeded. Use Check whether edit saved;
  if unavailable, Load saved project for review. Check the last edit on the timeline,
  read the Undo/Redo reset explanation, then explicitly continue editing. No duplicate
  mutation, automatic unlock, or different-project adoption is allowed.
- [ ] An uncatalogued edit failure creates one temporary local development task.
  Repeats increase its count. Enable Show developer tools in Help, open
  Developer tools in the status bar, select Follow-ups and load
  the sanitized report; restart and verify it persists. Known errors add no tasks.
  The follow-up ID must survive reload/restart/repeats. On an isolated fixture,
  record more than five occurrences with different diagnostic references and
  verify the latest five retain their own IDs/references/engine versions while
  the total count remains. Legacy groups gain durable IDs but no invented events.
  A reference missing from a new occurrence must not be copied from an older one.
  Recording/read failures are visible and do not unlock an unconfirmed edit.
  Follow [the catalog-resolution workflow](./18-error-catalog-and-recovery.md)
  before removing matching records; never clear unrelated pending reports.

- [ ] On an isolated copy of a project, make an edit and observe Saving followed by Autosaved. A rejected edit must show its error without relabeling the previously saved project as Save failed.
- [ ] Inject a command `SAVE_FAILED` or `SAVE_CLEANUP_FAILED` before main-file replacement. Confirm the last saved timeline remains unchanged, Save failed explains the failure, and Retry edit is offered only after authoritative rejection/failed status. Restore writable storage and retry once: the same edit commits once with a new attempt ID and one Undo entry. Never use a real user's only project to test storage failures.
- [ ] Lose a command response or fail its status read: Save unconfirmed must remain distinct from Save failed, with no Retry edit. Use Check whether edit saved and, if needed, Load saved project for review; do not resubmit an ambiguous mutation.
- [ ] With the editor closed, corrupt or remove the main file in an isolated project copy with a valid backup. Open it: Backup loaded and a persistent Recovered from backup notice must explain possible missing recent edits. Opening and closing without edits leaves the files unchanged. Reopen, review, then make an edit: Autosaved and the notice confirm repair. Reopen again to verify the edited main loads normally and the usable backup was preserved.
- [ ] Import new media while recovered: Saving tracks the sent import, Save unconfirmed tracks a lost result, and confirmed completion marks the recovered project saved. Failed/duplicate-only imports must not claim to have repaired it.

### Demo-media: visual editing

- [ ] Assets show image thumbnails and muted video frames from an existing proxy or the original immediately, without inline action buttons. Thumbnail loading does not require full-file conversion and becomes unavailable after five seconds without readiness. Audio uses an icon (not a generated waveform). Offline media and thumbnail load/decode failures show explicit placeholders.
- [ ] For an online image/video whose thumbnail fails to load, right-click and choose Retry thumbnail. The preview should reload without changing the project or timeline; this does not regenerate a failed proxy.
- [ ] During a normal sent import, show Importing media without the uncertain-outcome recovery warning. After a timeout, show Check import result recovery controls instead; duplicate imports remain disabled. During an ordinary edit, show neutral Saving edit guidance and explain why asset changes/Undo/Redo are disabled; normal saving is not an error.
- [ ] While editing an original, explicitly prepare an optimized preview. Original playback remains available with separate queued/running progress; cancellation and optimization failure must not block supported original playback. Failed optimization shows its diagnostic ID and Retry optimized preview. Refresh reconciles status without starting encoding. At an offline visual/audio clip, show Relink guidance and avoid requesting that missing media.
- [ ] Select a visual or audio track, enter a Track name and choose Rename track. Confirm its label updates, spaces at either end are removed, blank/over-80-character names are rejected, and switching tracks resets the field. Undo/Redo the rename, including restoring an unnamed track's default label. Close/reopen to verify persistence.
- [ ] Select a track and choose Lock track. Confirm the label shows `[L]`, clip drag/trim is unavailable, insertion/drop/split/delete cannot alter it, and removal is disabled even for an empty locked track. Moving another clip into it must also fail. Unlock to resume editing; Undo/Redo both transitions and reopen to verify persistence. Playback/export, naming, muting, and ordering remain available while locked.
- [ ] Right-click an asset for Add to timeline, Remove asset, and (when offline) Relink. Confirm the actions target that asset, preserve offline/in-use/edit-lock restrictions, and close after selection. Test Shift+F10/the context-menu key on a focused card, arrow navigation, Escape with focus restoration, outside click, and menu placement near window edges. Dragging cards onto the timeline must still work.
- [ ] Move or rename a source file, then Refresh status. The asset becomes Offline; right-click it and choose Relink. Select the relocated original (or enter its absolute path in browser mode); confirm Offline clears, preview works, and positions/trims remain unchanged after reopening the project.
- [ ] Try relinking to a different file, missing path, or directory. Confirm a clear error, no asset/timeline changes, and no unresolved lock after a confirmed validation failure. Cancel the file picker or close the editor while picking; no late selection should modify another project.
- [ ] Relink a missing copied asset to an external original. Confirm it becomes reference media without copying/deleting files. Relink is not an Undo step; existing timeline Undo remains available. Existing video proxies are reused; missing references clear without queuing regeneration.

Relink validation uses the importer's sampled file fingerprint (size plus head/tail samples), not a full-file equality guarantee. Choose the relocated original, not a replacement encode. This initial flow does not support replacing media with different content or copying replacement files into the project.
- [ ] Select a video clip with sound and choose Split audio: the video goes silent, an audio clip with the same position and range appears on a free (or new) audio track, and one Undo restores both. Move/trim/mute the audio clip independently; Export uses the audio-track copy. The button is disabled for images, silent videos, audio clips, locked tracks and already-split clips.
- [ ] Stack two video clips with sound on separate visual tracks: Preview and Export both play both sounds. Mute the upper visual track: its picture stays, its sound stops in Preview and Export; Undo restores it.
- [ ] Click empty timeline space: the selection and Properties stay. Press Escape (outside text fields): the clip is deselected.
- [ ] Make a timeline edit, then use Undo and Redo toolbar buttons and Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, or Ctrl+Y; confirm each restores/reapplies the same project state. Buttons should be disabled when their stack is empty, and typing in a text field must not trigger shortcuts.
- [ ] Undo an explicit trim that changed a following clip, a cross-track move, a split and a delete. Confirm each compound edit restores all affected clips in one step. Make a new edit after Undo and confirm Redo is cleared.
- [ ] Drag a visual clip horizontally and confirm its trim/source range remains unchanged. A click without dragging should still scrub to the clicked time.
- [ ] Drag vertically between compatible rows into free space. Check start, source range, layer order and compositing across rows. Repeat for audio. Reject locked and cross-kind drops.
- [ ] During playback, move clip 3 across 1 and 2 into a gap. Playback pauses and only 3 moves. Drop onto another clip and verify the nearest fitting edge matches the preview. A tie prefers the earlier edge. Block both sides, then check no move occurs. Escape and lost capture also cancel a move.
- [ ] Drag a clip toward the timeline's right edge and hold it there; confirm the timeline auto-scrolls and grows so the clip can be moved beyond the previous end. Repeat with an extendable clip's right trim handle.
- [ ] Drag either edge of a visual clip near time zero, the playhead, or another visual clip edge; confirm it snaps within the small screen-space threshold and shows a guide. Move farther away and confirm snapping releases.
- [ ] Drag a video or image clip's trim handle; confirm the draft edge follows the pointer and releasing commits the new duration. Extending over part of the next clip on the same track trims its head while preserving its end; extending far enough to consume it moves it intact and ripples following clips. Scrub/play the result. The source media files are not modified.
- [ ] Click or drag in the timeline and confirm the red playhead lines up with that time; it should not be offset by the track-label column.
- [ ] Add a visual track and use its raise/lower controls; confirm track order changes which overlapping clip appears in front.
- [ ] Seek to a point in the timeline, select a compatible track using its track-name button or by clicking its row, then add an asset. Confirm it starts at the playhead on that track. An overlapping clip moves intact after the new asset, and subsequent clips shift only as needed, preserving source ranges. Repeat with the insertion point inside an existing clip, and Undo/Redo the complete insertion. Incompatible or locked tracks report why placement cannot proceed; without a selected track, placement chooses a compatible free row or creates one.
- [ ] Drag a video, image, or audio asset from Assets onto a compatible timeline row. The insertion guide should follow the pointer and the new clip should start at the drop time on that row, regardless of the playhead or previously selected track. Repeat after zooming/scrolling, including overlapping drops that ripple whole clips forward, then Undo/Redo. Incompatible or locked drops must show an error without changing clips; offline assets cannot be dragged. Dropping on an empty timeline creates a compatible row.
- [ ] Remove an empty visual/audio track and Undo. On a populated row check the name, count, affected links and initial Cancel focus. Cancel, then confirm. Surviving clips retain timing, source and settings. Undo restores the track and links together. Redo repeats deletion. Check locked and stale reviews cannot change protected clips.
- [ ] Right-click and remove an unused asset and confirm Undo restores it; confirm Remove asset is disabled while any timeline clip uses that asset.
- [ ] Delete a timeline clip without removing its asset, then add that asset back to the timeline. Remove an empty track and add a track or asset that needs a new track; confirm track-order conflicts reconcile and the edit succeeds.
- [ ] Place a still image above a video clip; confirm preview compositing while scrubbing and verify the exported MP4 shows the image over the video.

### Demo-media: audio tracks
- [ ] Import an audio-only file. Add it to the timeline and confirm it appears on a dedicated audio row at the playhead with its natural source duration.
- [ ] Add another audio asset at an overlapping playhead position; confirm it uses a separate row rather than overlapping the first row.
- [ ] Drag audio onto another clip. Check the closest fitting edge, unchanged neighbors and one-step Undo. Use a trim handle separately to verify intentional duration edits still work.
- [ ] Drag an audio clip's right trim handle past the source duration; confirm the source loops to fill the extended clip. Trim either edge and confirm preview timing follows the new range.
- [ ] With two audio rows, verify the menu offers only removal, disabled for occupied or locked rows. Mute/unmute an audio row and confirm preview output reflects the mute state and remains synchronized with the shared playhead.
- [ ] Export with audio continuing beyond the last visual clip; confirm the output duration includes the audio and the audio starts at its timeline position. Mute the row and confirm it no longer contributes sound.
- [ ] With only audio clips, export and play the MP4: expect black video and
  the unmuted audio. Mute all populated audio rows; hover or keyboard-focus
  disabled Export and check the Unmute guidance. Unmute one populated row
  and confirm Export is available again when its media is online.

### M2 Slice C: export

- [ ] In a disposable project, export 60 consecutive short clips with linked
  audio and short source paths. Check playback across cuts and the final duration.
  Repeat with caption burn-in and cancel during rendering. After each attempt
  settles, check that no new `.part`, `.ffgraph` or `.ass` files remain and
  that cancelling did not replace the completed MP4.
- [ ] Save, close, reopen: the timeline is identical.
- [ ] Export an MP4 with progress; cancel works; the duration matches the timeline.
- [ ] A missing source file blocks export with a clear list (K7): rename the source, refocus the window; the asset shows Offline, clips turn red, Export is disabled.
- [ ] Split a clip and delete the middle piece: the exported file has a black gap with silence and the right total length.
- [ ] The top bar shows Saving…, then Autosaved after each edit.
- [ ] Files appear in the project's exports/ folder; no .part file remains after cancel or failure.

## Recording a bug

Include: build hash, launch option (A or B), steps, expected and actual result, and the engine log. Engine logs print to the terminal in browser mode; in Electron start it from a terminal to see them.

### Dialogue session check

Open a disposable copy of a v9 project with two overlapping Dialogue rows.
Include two cues on one row with identical words and start time, different
assigned speakers and different ends. Check both list and selection show
the correct name, a separate `?` and both timestamps. An unassigned cue
should have no badge. Verify literal question marks survive a wording edit.
Include one 100 ms overlap, one isolated 1 ms overlap and two adjacent lines.
Only the first pair should show ⇄. Select either short-overlap cue to see
1 ms. Adjacent lines should report no overlap. Check that selecting a cue
overlapping a locked row leaves the unlocked cue editable.
With a cue selected, turn off Show subtitle overlaps under Settings > Timeline.
Markers and details should disappear immediately. Check selection, speaker
uncertainty and locks remain. Restart with the same profile, verify the
preference is still off, then enable it and check both aids return.
Check the preview warning, absent single-lane controls and disabled Export.
Expand Text, edit an unlocked line and switch to a locked one. Confirm
the first wording saves and the locked text is read only. Undo, redo and
reopen. Try blank text and confirm switching is blocked until corrected or
cancelled. Rename a media track, undo, redo and reopen. Compare the saved rows, speakers,
styles and offsets against the untouched copy. Open a normal single-lane
project and confirm caption controls return and the warning clears.
