# Patch Notes (Unreleased)

This page summarizes the local source changes being prepared for review and
commit. It is not a versioned release note, a public announcement or approval to
distribute the reviewed ZIP. No release version or tag is assigned.

## Editing workflows

- Added SRT caption import/export and optional MP4 subtitle burn-in, off by
  default.
- Added separate editable Text tracks with rich formatting, positioning,
  backgrounds and default inclusion in video export.
- Kept Clip Properties sections open across confirmed edits without relying on
  delayed native toggle events.
- Preserved project-format migration and legacy project protection for the new
  caption and Text data.

References: [data model](./03-data-model.md), [preview and export](./05-preview-and-export.md),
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
- Hardened the ProxyManager reset regression to wait for the runner's abort
  listener instead of a fixed delay; the focused media suite passed 29/29 tests
  ([test](../apps/engine/src/media.test.ts)).
- K24/K26 remain partial; recent caption/Text desktop acceptance is pending.
  CI results are tracked on the PR; no new release build or public distribution
  clearance is claimed.
