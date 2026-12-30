# 26. Motion Lab

[Documentation index](README.md) · [Current handoff](09-milestones.md#current-handoff)

## Shared motion controls

December 30, 2026. This section supersedes earlier implementation limits
below. Properties and Motion Lab share MotionControls. Slide has eight
directions and 0–100% travel relative to the edited clip or region. Fade
uses 0–100% of edited opacity. Zoom, Pop, Slide and Fade support Linear,
Ease in, Ease out and Ease in-out. Bounce retains its landing curve.
A slider drag is one design history entry.

Keep existing phase IDs and versions on unchanged designs. Change only
duration fields during retiming. Portable presets use v1 for legacy content
and v2 for configurable phases. Older readers may reject new controls.
Use the same engine and client build. Project snapshots are independent
of the library. See [combined acceptance](13-run-and-manual-testing.md#motion-controls-acceptance).

## Scope and starting point

December 29, 2026. Planning baseline on `fix/animation-design-guidance`.
Desktop export, import review and confirmed add-only imports are available.

Today [Motion Lab](../apps/client/src/components/AnimationCreator.tsx) previews a
built-in sample for three seconds with half-second effects. The [local library](../apps/client/src/components/AnimationLibrary.tsx)
saves named layouts and effects. [Properties](../apps/client/src/components/ClipProperties.tsx)
loads designs on entry and return, keeps draft timing and applies a copy to
one visual clip after confirmation. Applied timing uses percentages. At
one-sixth, a 12-second clip has a two-second entrance even though the sample
shows half a second. Library edits and deletions leave applied copies intact.

Keep three operations distinct in every surface, including Help.

| Action | Result |
| --- | --- |
| Save or import a design | A reusable entry in the local library |
| Apply animations | An undoable project edit on the selected eligible clip |
| Export preset | A portable editable design file. Video export remains in the editor. |

## Delivery order

| Slice | Work and exit criteria | Risk |
| --- | --- | --- |
| ML-A1 · B approved | Compare the improved dialog and a dedicated workspace in the isolated prototype. Review before changing the live shell. | Low |
| ML-A2 · Foundation | Characterize design conversion, timing and recovery. Compare Properties with the shared conversion below. Preserve project output and invalid-input behavior before consolidating. | Medium |
| ML-B · Local review | Start with scrub, step, loop and preview speed. Then add local design Undo/Redo, copy, reset and apply to all regions. Test playback and history separately. | Low to medium |
| ML-C · Partial | Implement the reviewed layout and library browser. Start with search, sorting and duplicate. Add favorites and selected-item previews once preference ownership and cost are clear. | Medium |
| ML-D · Portability | Native preset import and export implemented. Retain the manual round-trip check. | Medium |
| ML-E · Application | Resolve geometry first. Match preview and export before simplifying authoring. | High |
| ML-F · Configurable motion | Extend the registry progressively. Decide timing, short clips and easing separately. | High |
| ML-G · Future | Assess during-clip motion, keyframes and external preset conversion with real examples. | High |

Follow the [session checklist](20-development-session-checklist.md)
before changing formats, time math, playback coordination, export architecture
or dependencies. No implicit change to existing projects, library storage,
developer-only experiments, keyboard mappings or release scope.

## Workspace review

Use the same design and selected picture for each comparison. Show a dirty
draft, a different library selection, the import review and a recoverable
error. Compare Dark and Light at 1440 × 900, 900 × 680 and 600 × 740,
including a portrait source. The existing narrow dialog can put playback
below the visible preview. Measure scroll and clicks for the same tasks.

- Desktop candidate: draft name and save state at the top, library on the
  left, preview and transport in the center, selected region settings on
  the right. Show the timing strip directly below the preview.
- Compact and portrait: prioritize preview and transport. Reuse workspace
  panel and Peek behavior where appropriate. Keep one side panel open at
  a time. Keep the active draft mounted through resizes.
- Show **Editing** and **Selected in library** separately. Save changes
  targets the loaded design. Export and delete name their library target.
  Browsing must never replace the draft. Keep discard confirmation.
- Pass when a user can inspect a frame, edit a region, replay and save
  without scrolling the picture away, losing changes or guessing the
  target. Verify keyboard access, focus return, visible labels, reduced
  motion and non-color state cues. Compare the cost of a separate workspace
  against improving the dialog before selecting the implementation.

## Layout comparison

Open `Ube Studio - Design Review/Motion-Lab-Review.html` in the parent
workspace. This standalone artifact lives outside the editor repository.
Switch A/B with the same draft. The default edits Daybreak while Split
reveal is selected for library actions. Import scenarios simulate valid,
duplicate, damaged, newer and unconfirmed files. All writes are in memory.

Measured CSS pixels before review scaling, with drawers closed.

| Window | A dialog, landscape | B workspace, landscape | A portrait source | B portrait source |
| --- | --- | --- | --- | --- |
| 1440 × 900 | 791 × 445 | 869 × 489 | 254 × 451 | 325 × 577 |
| 900 × 680 | 535 × 301 | 593 × 334 | 169 × 301 | 201 × 357 |
| 600 × 740 | 530 × 298 | 568 × 320 | 212 × 376 | 246 × 437 |

At desktop width B keeps the library visible. Opening another preset
from a clean draft takes two button clicks (select, Open), versus three
in A (Library, select, Open). Both add confirmation for dirty drafts.
At compact and portrait sizes both use a library drawer. The main
picture and transport fit without workspace scrolling in all 24 combinations
of layout, window, theme and source framing. Drawers can scroll internally.
The portrait Properties overlay originally obscured transport. It now
ends above the strip. Checked Space press/release for Peek, local history,
frame stepping, discard cancellation and simulated import recovery.

Prefer B for space and library access if draft retention, focus and
return to the editor can reuse the existing modal lifecycle. A keeps
the underlying editor visible and carries less navigation risk. This
comparison uses a cropped still for portrait, illustrative effects and
scripted outcomes. It does not establish real media timing, file safety
or full accessibility. The owner selected B.

## Live workspace handoff

Loading a design with an entrance pauses on the first Hold frame so
fades and slides leave the reference scene visible. First Play starts
at zero unless the editor steps or scrubs first. Designs without an
entrance open at zero. This changes only the local preview cursor.

The existing dialog owns close and discard behavior. At widths up to
1050 px Library becomes a drawer. At 780 px and below Properties does too.
The preview rail stays available. Search narrows the local design list.
Loading starts a fresh design history. Undo and Redo cover layout and
region effects, including Copy to all and Reset region. Names, saves,
deletions and project edits stay outside that history. Preview speed,
loop, guides and scrubbing affect only the three-second sample.

Properties now uses the shared `tryRegionalAnimation` conversion for library
designs and applied snapshots. The preview wrapper still throws on invalid
input. Properties keeps its inline timing errors. The conversion tests cover
all layouts, serialization, missing phases and invalid totals. When adding
effects, carry them through this conversion and keep only the matching
phase on each side of a split. Test undo and library independence. Sorting, explicit
duplication and favorites remain planned.

## Complementary effects review

In Motion Lab, choose an entrance or exit and use **+ Add effect**. Shake
and Tint can run together. Duration is relative to that phase. The menu
offers 25%, 50%, 75% and 100%. Removing a phase clears its effects in the
same undo step. Copy, reset, save and reload include effects. Applying
through Properties stores a separate snapshot. Splitting retains entrance
on the left and exit on the right. Trimming and speed changes retain the
percentages. A phase shorter than two frames cannot display its effects.
Properties reports this condition without changing the clip.

The shared schema accepts an optional region `effects` object containing
`entrance` and `exit` objects with optional integer `shake` and `tint`
percentages from 1 to 100. A configured effect requires its base phase.
Existing effect-free data uses the same shape as before. Format version
numbers are unchanged. Older strict readers can reject files or a shared
library with these fields. Keep backups when switching builds.

The developer sample remains separate. Its temporary controls never
persist and cannot overwrite a saved design containing effects.

### Isolated frame contract

[prepareRegionEffects](../packages/schema/src/regionEffects.ts) computes
the transform and tint at a clip-local frame. Motion Lab and timeline
preview use it. [FFmpeg expressions](../apps/engine/src/effectExpressions.ts)
share phase windows and axis choice. Include the clip offset after every
segment cut. The source is cropped before movement. Preserve canvas
boundaries, region order and alpha. Shake reaches 2% of canvas width.
Tint mixes up to 35% red. A zero- or one-frame phase remains inactive.

Focused evidence covers library reopen, project parsing, retiming, splits,
Undo and invalid values. Electron checked timeline tint and transparent
edges at the initial frame. FFmpeg tests compare red levels and motion
edges at 12 frames across two cuts on a 40-frame landscape video. These
checks do not certify every layout, aspect ratio or playback speed.

## Ownership and safeguards

- Motion Lab owns its draft and local history. One drag or multi-region
  change is one undo step. Track the saved baseline across undo and redo.
  Selection, playback, browsing, file operations and panel state stay out
  of history. Switching designs starts a new history only after confirmation.
  Project Undo must never receive a Motion Lab draft edit.
- Preview owns a local playhead. Scrub while paused, step within bounds,
  loop without accumulating drift, stop callbacks on close. Maintain one
  active preview, including keyboard-initiated library previews. No player
  per thumbnail. Check repeated opens and the 200-design limit before
  adding caching or background work.
- [Shared schema](../packages/schema/src/animationLibrary.ts) owns layout,
  effect compatibility and timing validation. The shared conversion serves
  Properties and [regional preview](../apps/client/src/components/RegionalClipPreview.tsx).
  Cover every layout, absent phases, one-frame clips, exactly 100%,
  overlong totals, split, trim, speed change and save/reopen. Preserve
  validation feedback when converting an invalid draft.
- Keep the sample explicitly labeled. Show the applied duration alongside
  percentages when clip context is available. Do not silently switch timing
  models. ML-E needs preview/export parity and an explicit policy for clips
  shorter than the requested effects.
- Preset interchange owns decoding, validation, review and serialization.
  The [engine store](../apps/engine/src/animationLibrary.ts) remains the only
  library writer. Properties remains the only route here to applying a
  design. Import never selects, replaces, unlocks or modifies a clip.

## Motion application decisions

December 29. The owner approved hybrid geometry (C) and configurable presets
with room for future keyframes (C+). Motion Lab designs reusable behavior.
Assets owns artwork and animated media. Properties targets a clip. Shared
motion calculations describe the pose at a requested frame for preview and
export. A design never captures the target's media, crop or position.

### ML-E1 · Reproduction and geometry contract

A synthetic saved design bypassed import. Fit a matching source at half
scale centered at (0.75, 0.5), crop the left quarter, set opacity to 80%
and fade only the left half of a vertical split over blue.

- Preview draw calls at 640 × 360 placed the picture at x = 400–640
  but split at 320. The object midpoint is 520.
- Real FFmpeg export at 64 × 64 placed the picture at x = 40–64.
  The red channel at x = 44 and 58 was 201 and 203 on both frames 0 and 30.
  At frame 0 expect below 25 at 44 and above 170 at 58. At frame 30 both
  should exceed 170. The split belongs at 52. Check outside at x = 34 too.
- [Geometry tests](../packages/schema/src/canvas.test.ts) verify the new
  mapping in isolation. These measurements describe the pre-fix baseline.

### ML-E2 · Coordinated renderer change

Resolve fit, crop, placement and zoom at each frame. Map normalized regions
through [regionCanvasRect](../packages/schema/src/canvas.ts) before viewport
clipping. Use the geometric crop rectangle, without scanning transparent
pixels. Pivot each region around its center. Multiply existing opacity.
Use canvas bounds explicitly for offscreen travel and final clipping.
Round adjacent edges consistently and skip empty raster regions.

Implemented locally. Preview samples regions directly from the media.
The render plan provides source dimensions when known. FFmpeg partitions
the source before placement, preserving content that moves back onscreen.
Both paths calculate the resting region edges at the current zoom and
use the canvas for slide endpoints. Unknown dimensions use a fitted
canvas fallback in export. Check media with missing metadata separately.

The [preview tests](../apps/client/src/components/preview.test.tsx) inspect
draw calls. [Real export tests](../apps/engine/src/export.test.ts) inspect
decoded pixels during fade, across cuts and during an imported slide that
settles offscreen. Existing regional snapshots use the corrected geometry
on reopen. Cropped, repositioned or resized designs may look different.
No project or preset migration, timing change or library rewrite.

Owner accepted the improvement on the original problem clip. For regression checks compare the clip in the
timeline and a short export. Confirm the split follows the retained picture,
the resting frame matches the edit, and the other tracks remain intact.
Also check a non-square source with zoom and a partial offscreen position.

### ML-E3 and later

Motion Lab uses a built-in reference without loading selected media.
The selected still remains available only in source builds with developer
tools enabled for the transparency experiment. Motion Lab and preset review
share [sample playback](../apps/client/src/components/useMotionSample.ts)
at 30 fps with independent frame, stepping, loop and speed state.

Properties previews a validated custom design at the current draft percentages.
Preview entrance or Preview exit pauses and seeks to the phase start. Use
timeline Play or scrub. End preview removes only the temporary snapshot,
leaving the draft and current playhead available. Timing changes, closing
Animations, switching clips or applying clear the preview. A phase shorter
than two frames cannot be previewed. The editor supplies a preview-only
project copy, so history, exports and the library retain the saved state.
The developer fixed-duration preview is separate and mutually exclusive.

### ML-F1 preset catalog

[Animation definitions](../packages/schema/src/animations.ts) own the allowed
entrance and exit IDs. Preset decoding and motion evaluation look up the
same phase, ID and version. Tests exercise both phases and unknown versions
for every registered preset. The catalog still contains five entrances
and five exits. Timing, easing and saved formats remain unchanged.

### ML-F2 reusable motion operations

The ten existing definitions now share opacity, scale and travel operations.
[Motion deltas](../packages/schema/src/animations.ts) resolve an endpoint
against the resting transform. Position offsets add normalized displacement.
An explicit edge target instead uses the canvas boundary and half the
clearance scale. Scale and opacity deltas multiply the edited value by
one plus the weighted delta. Omitted channels stay unchanged.

[Regional export](../apps/engine/src/animationExpressions.ts) resolves only
explicit edge targets against the current region position and zoom. The
sign of a displacement alone must never imply offscreen travel. Existing
smoothstep timing and phase lengths are unchanged. The operations are
internal. Projects and presets continue to store versioned IDs.

### ML-F3 Pop prototype

In a source development build enable Developer tools in Settings, then
choose Experiments → Open Pop sample. No clip is required. The three-second
reference scene uses the shared sample clock. Its resting bounds occupy
75% of the stage on each axis, leaving space to inspect overshoot.

[The sample](../packages/schema/src/popSample.ts) starts at 70% of resting
size on frame 0, reaches 108% on frame 8 and settles at 100% on frame 14.
Frames 75–89 reverse the entrance for comparison. Each stage uses smoothstep.
Overshoot ranges from 0% to 20%. Adjusting it pauses at the peak and Play
restarts the entrance unless you explicitly seek. Closing discards the setting.

The [filter test](../apps/engine/src/popSample.test.ts) independently renders
the sample points through FFmpeg across a cut. It does not enable project
export. No new preset ID, library operation, file format, clip timing rule
or production export behavior. The owner accepted the Pop sample motion.
Persistence and clip application remain separate decisions.

### ML-F4 Bounce prototype

In a source build open Developer tools → Experiments → Open Bounce sample.
[Pop and Bounce share a dialog](../apps/client/src/components/MotionSampleDialog.tsx)
and the Motion Lab sample clock. Bounce uses a smaller picture so the full
0–40% Drop height range fits above the resting position. Changing height
pauses at frame zero. Changing Bounciness pauses at the first rebound peak or the landing if there is no rebound.
Play restarts the fall unless you explicitly seek. Reopening restores the
20% drop and 50% bounciness defaults.

Bounciness leaves the first eight frames of travel and initial landing
unchanged. Zero stops at landing. The midpoint preserves the original
motion. At 100%, rebounds reach 80% and 60% of the initial drop, with
peaks on frames 15 and 27. Additional rebounds halve the preceding
height until the next would fall below 6% of the initial drop. At 100%
the remaining peaks occur on frames 36, 43 and 48. The picture rests
from frame 50. With a nonzero drop, strengths of 0, 25, 50, 60, 75 and
100% give zero through five rebounds respectively. The dialog displays
the actual count. A zero drop always stays stationary.

[The entrance](../packages/schema/src/bounceSample.ts) at default bounciness falls for eight
frames, then rebounds to 30% and 10% of the starting distance. At default
height the picture starts 20% above rest, lands at frame 8, rises to 6%
at frame 12, lands at frame 16, rises to 2% at frame 18 and settles at
frame 20. Use retained height after crop and resize before clipping to
the viewport. The motion leaves horizontal placement, scale and opacity
unchanged. The remaining sample holds still. No exit or saved preset.

The isolated FFmpeg comparison checks both corners for 90 frames across
a cut at frame 10 at all six reference settings. Desktop checks measure the rendered picture. Geometry
tests cover cropped and resized bounds. Review motion before committing
to clip integration, saved settings or an exit. Neither sample changes
the production export graph.

Separate sampling at a requested time from how values
are authored. Future keyframes could feed the same evaluator. Prove with
bounce and pop before rotation or spiral. No keyframe UI or new wire format
approved here. Fixed versus proportional timing, short-clip policy and
stacking remain separate decisions.

### Selected clip motion review

December 30. Owner accepted the isolated Bounce controls including the
variable rebound count. Select a visible video or image at least two
seconds long, preferably cropped, smaller and off center. In Developer
tools → Experiments open Pop or Bounce, adjust the sample and choose
**Try on selected clip**. This pauses and seeks to the start. Press Play
or scrub. The regional preview path disables conflicting playback
experiments. Clear regional preview or change selection to end the trial.

- Bounce at 20% should start one fifth of the cropped picture height above
  its resting position. Compare 50% and 100% bounciness. Both should land
  at the edited position and stay there without repeating.
- Pop should scale around the visible crop center and reverse at the end.
  Check opacity and crop boundaries throughout. Clear to restore prior motion.
- Trial only. Sample the nearest 30 fps reference frame from clip-local
  time. Disable trials too short to finish. Temporarily replace existing
  animation while retaining crop, transform and zoom. No project, library,
  undo or export writes. Decide production timing and stacking separately.
- Focused tests cover cropped canvas draws, clearing, no writes, short clips
  and frame rates. Owner accepted the selected-clip preview on December 30.
  Saved animation and export parity remain unverified.

Approved integration sequence. Start with Pop in each existing
entrance or exit slot independently, then Bounce as an entrance. Default
to the reviewed duration in seconds, independent of clip length. Keep the
opposite phase intact. If there is too little room, explain the minimum
duration before applying. Verify save, reopen, undo and exported frames
against preview before promoting each effect.

Regular animation support is checked against the [engine catalog](24-product-polish.md#editor-and-engine-compatibility).
The engine still validates every command. Health updates preserve unsent drafts.

### Regular preset geometry

December 30. Regular motion uses the current clip-local zoom and focus
before applying an entrance or exit. Slide, Rise and Drop take the
retained picture to the canvas edge using its fitted size and crop.
Zoom in and out now share the cropped-center pivot with Pop.
The controller for regional designs keeps its separate clearance rule.

Before correction a 1920×1080 fixture with off-center zoom left about
920 horizontal pixels or 518 vertical pixels visible at exit. Later
zoom peaks delayed an earlier entrance. A left-quarter crop drifted
48 pixels at the start of Zoom in. All seven original reproductions
failed before the change. Coverage includes a resized portrait source,
decoded FFmpeg frames across cuts, and existing canvas edit checks.
Old regular animations use the corrected paths on reopen. The project
format, phase lengths, zoom ranges and audio are unchanged.

### Configurable Zoom

Regular Properties → Animations offers one Zoom in and one Zoom out.
Starting scale and Ending scale each use a 0–100% slider and numeric
field. These values multiply the edited size after crop and current
clip zoom. They leave timing, aspect ratio and opacity independent.
New effects start or finish at 0%. At 100% the size stays constant.
Use Apply animations to commit the draft or Cancel to restore the clip.

Regular entrance.zoom and exit.zoom v2 store scalePercent and the
phase duration. Each needs two frames. A saved v1 entrance.zoom or
exit.zoom opens at 80%, and exit.shrink opens at 0%. Preserve untouched
phases, including fixed frame durations. Changing just the scale keeps
the duration. The engine advertises both old and new versions. Relaunch
after updating. Older engines may reject v2. No bulk rewrite occurs.
Portable designs and regional snapshots now preserve configured phases.

At zero scale the canvas ignores the collapsed object. Export skips
the overlay on the collapsed endpoint so the minimum FFmpeg raster
cannot cover the background. Tests check decoded frames across cuts
at 0%, 35% and 100%, including the underlying layer at both ends.
Manual review should combine a 0% entrance and partial exit, then
reopen a project and check both values.

### Regular Pop

December 30. Properties → Animations → Regular animations offers Pop in
and Pop out independently. Each defaults to about half a second within
available space, then follows regular percentage timing on trim and speed
changes. Three frames minimum represent the start, peak and finish.
The entrance grows from 70% to the chosen peak and settles at the edited
size. Pop out reverses that pattern. Each phase has an independent
overshoot slider and numeric field from 0% to 20%, default 8%. A setting
of 20% gives a peak of 120% around the edited crop center. Zero keeps
the same timing and removes the extra growth.

Regular entrance.pop and exit.pop v2 store overshootPercent. Unchanged
v1 phases keep their original 8% behavior. Changing only overshoot keeps
the duration, including fixed frame lengths. Both versions are advertised
by the engine. Restart after updating. Motion Lab library and portable
preset vocabularies stay unchanged. Verify a cropped clip with Pop and a
different opposite phase, undo, reopen and compare export. Automated
coverage includes a 40-frame FFmpeg crop check across unrelated cuts.

### Regular Bounce

Properties → Animations → Regular animations → Entrance → Bounce.
Drop height is 0–40% of the edited picture height. Bounciness is 0–100%
and controls rebound height and count. Automatic length follows the
sample at the project frame rate within available space. Each peak and
contact needs a distinct frame. If they cannot fit, increase the length
or lower bounciness. A manually edited duration stays put. Use automatic
length restores the suggested duration.

The project stores entrance.bounce v1 with heightPercent and bounciness
alongside the regular duration. Reopening treats the saved length as
manual so subsequent edits preserve it. No extra automatic mode field.
The developer sample and saved motion use one curve. FFmpeg and preview
share the timed arcs. Verify 0, 50 and 100% at a fixed drop height on a
cropped clip alongside Pop out. Apply, undo, redo and reopen.

ML-G may convert supported third-party motion instructions into validated
native behavior. Explain unsupported differences before confirmation.
Never execute imported expressions. Animated media stays in Assets.

## Portable preset proposal

**ML-D stage 1, December 29. V1 approved and tested in memory.** The
[shared codec](../packages/schema/src/animationPreset.ts) converts validated
saved designs to bytes and returns ID-free candidates when decoding.
Its [tests](../packages/schema/src/animationPreset.test.ts) cover all
layouts and catalog animations, combined effects, invalid data, duplicate
keys and input bounds.

**Stage 2.** The desktop [export writer](../apps/desktop/src/presetExport.ts)
validates the selected design before opening the native Save dialog.
The renderer supplies no destination path. For a chosen .ubeanim path,
the native dialog owns overwrite consent. The writer flushes a temporary
sibling before renaming it. If it must append the extension, it uses
an exclusive hard link to avoid replacing an unseen file. On drives without
hard links, enter the full filename instead. The synthetic sample and
browser-only sessions have no native export action.

**Stage 3.** The desktop [reader](../apps/desktop/src/presetRead.ts)
opens one regular file and bounds actual reads as well as declared size.
Only the validated ID-free settings cross into the [review](../apps/client/src/components/PresetReview.tsx).
Opening review pauses Motion Lab playback and preserves its cursor.
Closing before submission discards the candidate and proposed name. A late result cannot
reopen the review. Play or scrub the sample without editing the draft.
Name and capacity checks use the library snapshot at review time.

**Stage 4.** Add to library uses the [import helper](../apps/client/src/presetImport.ts)
and existing revision-checked writer. Reload and review after a conflict.
The running renderer retains an uncertain operation across Motion Lab closes.
Check pending import resumes that review. Only an unchanged library allows
explicit retry of the same request. Restarting the app loses this pending
state. Inspect the saved library before starting a fresh import.

Choose Import preset in the Motion Lab library or Export preset beside the
selected saved design. Use one local `.ubeanim` file per design. Keep
media import and video export separate. A preset transfers editable
instructions between Ube Studio installations. Other editors would need
an adapter or a rendered asset.

### V1 file

```json
{
  "format": "ubeanim",
  "version": 1,
  "name": "Warm arrival",
  "layout": "vertical",
  "regions": [
    {
      "entrance": { "id": "entrance.zoom", "version": 1 },
      "effects": { "entrance": { "shake": 50, "tint": 75 }, "exit": {} }
    },
    { "exit": { "id": "exit.fade", "version": 1 } }
  ]
}
```

- Require exactly the five root keys above. Use a trimmed name of 1–80
  UTF-16 code units and the library's existing lowercase uniqueness rule.
  Keep the display name separate from the suggested filename.
- Use the shared layout order. Whole has one region, vertical has left
  then right, horizontal has top then bottom, and quarters use row order.
  Each region allows only optional `entrance`, `exit` and `effects`.
  Preserve empty regions. Each present animation requires a supported
  phase-specific catalog ID and version. Reject unsupported versions.
- Reuse the shared effects validator. Require both phase objects when
  `effects` is present. Only integer `shake` and `tint` values from 1 to
  100 are allowed, each relative to an existing phase. Omit inactive
  controls and normalize an empty effects object away. Reconstruct
  15-frame sample phases on import. The destination clip owns timing.
- Exclude clip timing, source media, paths, executable content, experimental
  data, library IDs, operation IDs and revisions. Never resolve references.
- Accept one UTF-8 JSON object, optionally prefixed by one UTF-8 BOM.
  Export without a BOM. Cap input at **16,384 bytes** including whitespace
  and BOM. A four-region example with both effects on every phase and
  an 80-character CJK name measured 1,782 bytes with two-space indentation.
  Enforce five container levels including the root and regions array.
  Reject duplicate keys after escape decoding before ordinary JSON parsing
  can discard them. Test exact boundaries, malformed UTF-8 and trailing data.

### File and transaction ownership

Use the desktop's existing trusted-sender check for dedicated native open
and save dialogs. Keep file handles in the desktop process. Accept no
arbitrary renderer-supplied path. Read at most the byte limit plus one
from one opened regular file. The shared codec validates the candidate
before preview and validates output before writing. Never change the
project schema or the library storage format for interchange.

Keep the import candidate separate from the library panel's loaded design,
dirty baseline, pending save and history. Reuse engine revision checks and
the existing library writer. Serialize library mutations while a write is
unresolved. An import success must not run the normal save callback that
adopts the saved design. Use the returned library on success. Reconcile
only when needed. Keep a successful import closed until Open design is chosen.

### User workflow

**Export preset** identifies the selected saved version by name. If it is
the loaded design and has unsaved changes, offer Save first, Export saved
version or Cancel. If a different design is selected, export only that
saved entry and leave the open draft alone. A failed or
uncertain save stops Save first. Validate before writing, sanitize the
suggested filename, require explicit overwrite consent and preserve any
existing destination on failure. Use a temporary sibling and safe replacement
where supported. Report only what the platform can confirm.

**Import preset** follows the [reviewed SRT pattern](15-captions-concept.md#reviewed-import-transaction).

1. Read once within bounds. Treat the filename as a hint. Decode strictly,
   reject malformed or ambiguous input, inspect format and version, then
   validate exact fields, name, region count and effect semantics. Never
   evaluate input or silently drop unsupported effects.
2. Preview the validated in-memory candidate on a sample. Show the name,
   layout, effects, timing assumptions and impact: one new local design,
   no project edits. Provide a static summary if preview rendering fails.
   Require a successful preview for v1 confirmation. A new file invalidates
   prior responses. Do not reread a changed path at confirmation.
3. Check capacity and case-insensitive names against a known library
   revision. On collision suggest an editable suffix such as ` (2)`,
   shortening the base name to stay within the limit. Recheck after edits.
   No overwrite or
   automatic eviction in v1. Keep the current draft and selection.
4. After confirmation, allocate a fresh design ID and operation ID.
   Submit once with the expected revision. Disable duplicate submission.
   Cancel is available before submission. After submission show pending
   status until a result or reconciliation. Never imply cancellation rolled
   back a write. Preserve the candidate and identifiers while unresolved.
5. On confirmed success refresh the library once, announce the imported
   name and offer Open design. Opening still respects dirty-draft prompts.
   Reconcile uncertain imports without adopting the imported entry as
   the design being edited.

### Implementation order

1. Complete. The in-memory codec has no file access, library writer or UI.
2. Desktop export implemented. [File tests](../apps/desktop/src/presetExport.test.ts)
   cover cancellation, preservation on replacement failure and decoding
   the resulting file. Native dialog appearance and overwrite consent
   remain manual checks.
3. Read-only review implemented. Tests cover cancellation, delayed responses,
   malformed input, duplicate names, full libraries and draft retention.
4. Confirmed writes implemented. Automated checks cover conflicts, double
   submit, capacity, lost replies and re-export between isolated stores.
   Native two-profile acceptance remains manual.

## Failure handling and test gates

Use the [error catalog and recovery contract](18-error-catalog-and-recovery.md).
The cases below are requirements, not new runtime codes. At implementation,
map stage, operation, outcome and available actions through the
[shared catalog](../packages/schema/src/errorCatalog.ts) and its tests.
Keep local validation inline. Reserve blocking prompts for destructive or
uncertain actions. Give the cause, impact and next safe action. Announce
errors accessibly and keep focus near recovery. No raw preset contents,
private paths or stack traces in user messages or diagnostic reports.

| Condition to inject | Required behavior and evidence |
| --- | --- |
| Cancel picker or review, or switch files mid-read | No error on cancel, no write, no stale preview or focus jump. |
| Unreadable, missing, empty, oversized or excessively nested file | Stop before preview. Explain the access or limit issue and offer another file. |
| Truncated JSON, invalid UTF-8, duplicate keys or invalid region structure | Explain why the file cannot be read. Suggest a fresh export. No partial import or attempted repair. |
| Other format, newer version, unknown effect or experimental field | Identify the unsupported feature or version. Suggest a compatible export or supported build. Never call a newer valid file corrupt. |
| Preview failure | Keep the candidate and draft. Offer retry or cancel. No confirmation while preview is unavailable. |
| Duplicate name, 200 entries or unavailable library | Offer rename, manage library or reload as appropriate. Never reset a damaged library to empty. |
| Engine rejects the library request before writing | Keep the draft editable. An effect-bearing request can fail against a source engine started before the schema change. Record unsaved choices before restarting the entire app. Reloading the library only reads data. |
| Revision conflict or busy writer | Use existing conflict and busy outcomes. Reload, recheck names and capacity, then require renewed confirmation. |
| Legacy lock or unavailable lock recovery | Respect the engine's lock decision. Explain recovery or support options. Never delete a lock from the UI. |
| Timeout or lost response after submission | Report **Save unconfirmed**. Reload and compare the candidate ID and normalized content, using operation evidence where available. An exact match resolves success once. A mismatch or unavailable read stays unresolved. Never auto-retry or duplicate. |
| Export canceled, disk full, permission denied or replacement fails | Preserve the original file and library. Offer another location or retry after recovery. No false success. |
| Unexpected fault | Use the existing local unknown-error workflow with a precise fingerprint. Do not hide it behind a generic corruption message. |

Suggested copy for an unsupported version: “This preset uses a newer
format. Nothing was imported. Choose a compatible version.”

Suggested copy after a lost response: “We couldn't confirm whether the
design was saved. Reload the library to check before trying again.”

For every rejection before confirmation, assert zero library writes and
unchanged draft, project, selection and undo stacks. Test a delayed read,
double confirm, a completed write with a lost reply, an intervening library
change and a failed export over a known good file. Round-trip every layout
between independent profiles. Compare normalized design content, verify
fresh IDs, then apply, undo, reopen and check preview and rendered output.
Update Help, manual checks and the catalog index with the implementation.
Keep fixture tests separate from real media and file-system acceptance.
