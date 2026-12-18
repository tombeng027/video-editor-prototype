# Patch Notes (Unreleased)

This page summarizes the local source changes being prepared for review and
commit. It is not a versioned release note, a public announcement or approval to
distribute the reviewed ZIP. No release version or tag is assigned.

## Editing workflows

- Existing captions preview valid edits and save text and timing together
  when you switch cues, collapse or leave Captions. Cancel draft discards
  the edit. New captions still require Add caption.
- Crop percentages now save together when you press Enter or leave Crop.
  Tab between fields to adjust several edges in one Undo step. Typing and
  pasting the same number give consistent aspect-locked framing.
- Text Properties now saves edits without an Apply button. Finish typing by
  leaving the editor and its toolbar or pressing Ctrl+Enter. Individual
  settings can be undone separately. Invalid changes stay editable.
- Reselecting a caption keeps your text and timing edits. Save or cancel
  the draft before switching captions or starting another one.
- Text Properties now shows a blue outline when you tab into the editable text field.
- Exported zooms now follow the current project frame. This corrects a
  one-frame lead in clip and regional scaling observed on FFmpeg 9.0.2.
  Existing projects can render slightly differently during zooms.
- Split zoom ranges now show Completed, Partially visible or After clip when
  timing extends outside the clip. Expand Show transition timing to inspect or
  edit the percentages. Each clip keeps its own settings.
- Speed, Volume, Appearance and Zoom now distinguish drafts and rejected
  values from autosaved changes. Properties identifies which group needs
  correction while project save and recovery messages retain priority.
- Fixed a false overlap error when adjusting zoom after a split. Editing
  scale, focus or easing preserves the exact timing of untouched boundaries.
- Narrow media clips leave space to drag. Zoom in to expose trim handles,
  including reduced handles on very short clips at maximum zoom.
- Paste now uses the selected compatible track, falling back to the original
  when none is selected. A locked source can be copied to an unlocked row.
  Overlap-created rows inherit the destination's mute or Text visibility.
- Added multiple non-overlapping zoom ranges per visual clip, with primary
  timing/scale controls and collapsed advanced easing/focus options, selectable
  timeline markers, clarified transition timing labels and preview/export parity.
  Schema version 7 migrates a saved version-6 two-point zoom in memory to one
  centered Smoothstep range.
- Added SRT caption import/export and optional MP4 subtitle burn-in, off by
  default.
- Added separate editable Text tracks with rich formatting, positioning,
  backgrounds and default inclusion in video export.
- Kept Clip Properties sections open across confirmed edits without relying on
  delayed native toggle events.
- Preserved project-format migration and legacy project protection for the new
  caption and Text data.

References: [data model](./03-data-model.md), [commands and persistence](./04-commands-and-persistence.md),
[preview and export](./05-preview-and-export.md), [zoom range acceptance](./13-run-and-manual-testing.md#zoom-range-acceptance),
[caption guide](./15-captions-concept.md), and the focused caption/Text tests
([CaptionWorkspace](../apps/client/src/components/CaptionWorkspace.test.tsx),
[Text tracks](../apps/client/src/components/textTracks.test.tsx),
[caption rendering](../apps/engine/src/captionAss.test.ts),
[Clip Properties](../apps/client/src/components/clipProperties.test.tsx)).

## Recovery and diagnostics

- Expanded operation recovery, proxy/media status reconciliation and user-visible
  retry paths; added local manual reports and safer diagnostic handling.
- Kept unresolved historical inbox records intact; the five-occurrence
  `EXPORT_FAILED` follow-up remains deferred and non-blocking.

References: [error and recovery guide](./18-error-catalog-and-recovery.md),
[K24/K26 status](./10-future-features.md), and focused editor/engine/launcher
regressions.

## Local Windows preview workflow

- Added production-launch and local ZIP assembly workflows, retained build-input
  evidence and third-party inventory documentation.
- The reviewed ZIP remains unchanged and is not approved for distribution;
  source/notices, clean-Windows acceptance and other R3 gates remain open.

References: [public test release plan](./21-public-test-release-plan.md),
[third-party inventory](./22-third-party-inventory.md), and
[local preview instructions](../apps/desktop/LOCAL-PREVIEW.txt).

## Validation and remaining limits

- The full local JavaScript gate passed on 2026-12-02: 58 test files / 909
  tests, workspace typecheck, workspace lint and `git diff --check`.
- Two later focused K24 media-status regressions passed separately. The local
  development-app smoke is recorded in the [manual test guide](./13-run-and-manual-testing.md).
- The multi-zoom-focused regression set passed 255 tests across 11 files;
  client and engine typechecks passed. This does not include desktop owner
  acceptance or a full JavaScript suite.
- The Zoom Properties hierarchy refinement passed all 18 focused Clip Properties
  tests; the client typecheck and changed-file lint passed.
- Hardened the ProxyManager reset regression to wait for the runner's abort
  listener instead of a fixed delay; the focused media suite passed 29/29 tests
  ([test](../apps/engine/src/media.test.ts)).
- K24/K26 remain partial. Caption/Text desktop acceptance remains pending;
  the owner reports multi-zoom looks good and has been tested enough for the
  current pass, with detailed edge cases still unconfirmed.
  CI results are tracked on the PR; no new release build or public distribution
  clearance is claimed.
