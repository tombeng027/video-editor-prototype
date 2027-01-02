# Ube Studio version log

[Setup](../README.md) · [Release conventions](../CONTRIBUTING.md#versions-and-releases) · [Verification](28-release-review.md)

## Published releases

### [v0.2.0-alpha.1](https://github.com/tombeng027/video-editor-prototype/releases/tag/v0.2.0-alpha.1) · January 2, 2027

**Windows source preview** · `2211e32` · GitHub prerelease

The first public preview includes the editing workflows developed since the
internal 0.1.0 baseline. The engine now reads its version from its package.
The version change leaves the saved-project format alone.

- Cut and layer video, edit audio, crop and animate clips, and reuse Motion Lab presets.
- Review SRT imports, style titles and choose burned-in subtitles or separate SRT files.
- Run from source on Windows. Keep project copies outside the extracted editor.
  Older builds may not open newer projects. Brief static has been reported near cuts.
- See [acceptance evidence](28-release-review.md#evidence-log) for tested workflows
  and remaining limits. Public Windows binary distribution is still on hold.

## Unreleased · v0.2.0-alpha.2 candidate

- New projects default to Documents → Ube Studio → Projects. Change the
  location in Settings → Storage. Existing projects stay where they are.
- Service details lists required tools separately from optional services
  and checks FFprobe independently of FFmpeg.
- [Getting started](../GETTING_STARTED.md) covers Windows setup and the
  first edit on an empty timeline.

## Development history

The application packages started at `0.1.0` and retained that value through
the January 2 main checkpoint. These selected commits show when capabilities
were present in the shared history. Dates are commit dates, including merge
dates for PRs. M1–M3 describe development scope independently of releases.

| Date | Checkpoint | Progress through this point |
| --- | --- | --- |
| 2026-10-07 | [M1 foundation](https://github.com/tombeng027/video-editor-prototype/commit/cb7dbd498ef5fb3cb93ce64caf30d0486a0244b2) | Desktop shell, local engine, shared command validation and timeline undo support. |
| 2026-10-07 | [M2 first complete edit](https://github.com/tombeng027/video-editor-prototype/commit/8662cb15b79b3e16c733c1a04f7792794780213c) | Create a project, import media, split clips, preview and export an MP4. |
| 2026-10-12 | [Recovery](https://github.com/tombeng027/video-editor-prototype/commit/7f277ee5c21d3797e86e4f3243a79a0bf8e1c9d1) | Stabilized project persistence, background job ownership and Windows startup and shutdown. |
| 2026-11-03 | [Reliability](https://github.com/tombeng027/video-editor-prototype/commit/72bf7ee7fddae81c31058d29907d3fbd01b509fa) | Improved recovery, export and preview behavior. |
| 2026-11-19 | [Clip editing](https://github.com/tombeng027/video-editor-prototype/commit/22d388d129d0f7a5562d344b8ead954c1453605a) | Added clip properties, caption editing and volume controls. Fixed trimmed audio bleed. |
| 2026-12-02 | [Zoom and audio](https://github.com/tombeng027/video-editor-prototype/commit/a1b96a1a3416d3eb2e6b50b7dff6e6463dab3bfb) | Added multiple zoom ranges per clip and addressed audio preview continuity. |
| 2026-12-09 | [Playback](https://github.com/tombeng027/video-editor-prototype/commit/925ed5156eacccba121adced7857440cb511a4b8) | Improved preview buffering and introduced segment experiments. |
| 2026-12-15 | [Export](https://github.com/tombeng027/video-editor-prototype/commit/8196b1758783d84827c54148a33b6a4325bb2c3d) | Improved export scalability and corrected audio-only MP4 export. |
| 2026-12-18 | [Subtitle review](https://github.com/tombeng027/video-editor-prototype/commit/af216900b7c81fbd9ea7280d89f8b155b25ff6a3) | Added overlap-aware SRT review, reversible placement and combined or per-track SRT serialization. |
| 2026-12-24 | [Text and delivery](https://github.com/tombeng027/video-editor-prototype/commit/b418ba8e295c35d8f97eaaafbf9b8eeb75fb6549) | Integrated SRT assets and timeline controls, subtitle color and MP4 delivery. Improved crop selection. |
| 2026-12-28 | [Ube Studio identity](https://github.com/tombeng027/video-editor-prototype/commit/4058be2fbd4423794195450d1ccd90f8c264ee42) | Added responsive layouts, themes, window preferences and safer track editing. |
| 2027-01-01 | [Motion Lab](https://github.com/tombeng027/video-editor-prototype/commit/c69e47f2ca21105c11539746f3fd68c2a4f67992) | Unified clip motion and preset controls. Fixed stale preview timeouts and startup shutdown handling. |
| 2027-01-01 | [Release preparation](https://github.com/tombeng027/video-editor-prototype/commit/ec86f5c2bf94dd8d7a1449675fc3660801fcfcae) | Updated Export, Settings and Help. Added opt-in developer diagnostics. |
| 2027-01-02 | [Source onboarding](https://github.com/tombeng027/video-editor-prototype/commit/7bf44d4b58b7c6f1c3f032f22113e942f22bac4b) | Published source setup guidance, project safety advice and the January readiness review on main. |

## Earlier working notes through December 17, 2026

These notes preserve the behavior, format versions and test limits recorded
at the time. For current behavior see the [README](../README.md).

### Editing workflows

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

### Recovery and diagnostics

- Expanded operation recovery, proxy/media status reconciliation and user-visible
  retry paths; added local manual reports and safer diagnostic handling.
- Kept unresolved historical inbox records intact; the five-occurrence
  `EXPORT_FAILED` follow-up remains deferred and non-blocking.

References: [error and recovery guide](./18-error-catalog-and-recovery.md),
[K24/K26 status](./10-future-features.md), and focused editor/engine/launcher
regressions.

### Local Windows preview workflow

- Added production-launch and local ZIP assembly workflows, retained build-input
  evidence and third-party inventory documentation.
- The reviewed ZIP remains unchanged and is not approved for distribution;
  source/notices, clean-Windows acceptance and other R3 gates remain open.

References: [public test release plan](./21-public-test-release-plan.md),
[third-party inventory](./22-third-party-inventory.md), and
[local preview instructions](../apps/desktop/LOCAL-PREVIEW.txt).

### Validation and remaining limits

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
