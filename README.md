# Video Editor Prototype

A Windows-first desktop video editor prototype. Local Ollama guidance and CLIP-based jump-cut candidates are planned for M4-M6, not implemented yet.

**Stack:** Electron shell, React + Vite client, Node/TypeScript engine (Fastify, FFmpeg), Python vision service (CLIP), shared Zod schema and a pure timeline reducer.

## Status

Milestone 1 (foundation) and M2 (manual vertical slice) are complete. M3 (timeline usability) is in progress; the current build can already edit and export a short video end to end:

- Projects: create/save/open with backup recovery, media import by reference or copy, optional proxies.
- Timeline: multiple video/overlay/audio tracks, split, trim, move, delete, undo/redo, track mute/lock, split audio onto an audio track.
- Clip properties: speed (0.25x-4x), per-clip volume (0-100%), position/scale/opacity with on-canvas resize, crop (free-form or aspect-locked), entrance/exit presets, regional animation designs and multiple zoom ranges.
- Text: separate editable text tracks with rich formatting, positioning, resizing and backgrounds; visible text exports by default.
- Subtitles: review SRT imports from Assets, edit timed entries in the timeline and Properties, and choose MP4 burn-in or separate SRT delivery. Selected subtitle color is under local review. Automatic captions remain planned.
- Export: MP4 with frame-rate, resolution and quality settings, progress, cancel and verified output.
- Recovery: error catalog, in-app Help and diagnostic IDs for failed operations.

See the [current M3 checklist](docs/09-milestones.md#current-handoff) for
open acceptance items and the [December 24 review](docs/16-review-plan-and-system-status.md#project-health-snapshot--2026-12-24)
for the baseline. Paired frame preparation remains experimental. Sustained
playback can still drift relative to the playhead.

Package layout:

- `@ve/schema` and `@ve/timeline-core`: validated commands with exact inverse commands (used for undo/redo).
- `apps/engine`: Fastify with token and Origin auth, project persistence, media import and FFmpeg export.
- `apps/client`: React editor UI (assets, preview, timeline, properties).
- `apps/desktop`: Electron shell that launches the engine.
- `apps/vision`: FastAPI stub with `/health` (Python 3.11-3.12, managed by `uv`).

Not yet available: subtitle styling controls, automatic caption generation, between-clip transitions, the AI assistant (M4-M5) and jump-cut candidates (M6).

How to run and test: [docs/13-run-and-manual-testing.md](./docs/13-run-and-manual-testing.md). Public participation and demo guidance: [docs/14-content-and-marketing.md](./docs/14-content-and-marketing.md). Future idea: [auto-captions concept](./docs/15-captions-concept.md).

Known limitations are tracked in [docs/10-future-features.md](./docs/10-future-features.md).

## Local Windows preview

The current unsigned Windows x64 ZIP is for local validation only, **not approved
for public distribution**. Extract the complete archive and run
`VideoEditorAlpha.exe`; keep its adjacent files/resources and read the included
instructions. Manual editing uses its bundled runtime and media tools; it does
not require separate Node, pnpm, FFmpeg, Python or Ollama installations.

Local package validation was performed on Windows 11 Pro x64, OS version
10.0.26300 (build 26300). This is one development machine, not clean-Windows
certification or a supported-Windows-version matrix. The owner reports the five
basic manual checks pass; exact scope is recorded in the
[run guide](./docs/13-run-and-manual-testing.md#owner-manual-acceptance---2026-12-01).
Use project/media copies and do not open the same project in two app instances.
The reviewed ZIP remains unchanged and predates the latest local caption/Text
development; manual captions in that artifact are Preview-only. A new build and
acceptance are required before claiming those capabilities in a packaged app.
Auto-captions and the AI assistant are not available.

Updates are manual: close the app fully and extract a newer compatible build to
a separate folder. Its persistent alpha profile is separate from the application
folder and source-development profile. Deleting the app folder does not delete
projects or the alpha profile. See the [data paths and update instructions](./docs/13-run-and-manual-testing.md#local-windows-x64-zip-not-approved-for-distribution).

## Feedback and support

For ordinary bug reports, use
[GitHub Issues](https://github.com/tombeng027/video-editor-prototype/issues).
Check for an existing report first. Include the app version/build (or say
unknown), Windows version, reproduction steps, expected behavior and actual
behavior. Help > Report a problem creates a **local-only** report: review/redact
its sharing text and manually copy it into an issue. Saving does not submit it.

Public issues are public. Do not include tokens, private paths/filenames, raw logs,
personal details, footage or project contents by default. Use synthetic examples;
include report/follow-up IDs only when relevant. For sensitive/security reports,
follow the [private-reporting guidance](./CONTRIBUTING.md#reports-and-sponsorship)
rather than posting details publicly. No private contact address is designated here.

Support is volunteer and best-effort. There is no guaranteed response time, fix
deadline or commitment to implement requests.

Review workflow, subsystem status and acceptance gates: [Review Plan and System Status](./docs/16-review-plan-and-system-status.md). Project/job ownership and persistence integrity are verified locally; M3 expansion remains gated on UI/error recovery and diagnostics stabilization.

Before an approved fix, compare QA evidence and acceptance criteria with the engineering assessment using [QA and Fix Readiness](./docs/17-qa-and-fix-readiness.md).

See [docs/README.md](./docs/README.md) for the full documentation index, architecture and milestones.

## License and participation

Copyright 2026 tombeng027 and contributors.

Original code and documentation in this project are licensed under the [Apache License, Version 2.0](./LICENSE). You may not use the licensed work except in compliance with that license. It is provided on an "AS IS" basis, without warranties or conditions of any kind, subject to the license's terms.

Third-party software, model weights, media and other separately licensed material retain their own terms; this license does not grant rights to them or to unrelated repositories, games or assets. For the Ube Studio name, logos, Ube Pao mascot and fork attribution, see the [brand guidelines](./TRADEMARK.md). Binary/model distribution still requires the [publication gates](./docs/16-review-plan-and-system-status.md#legal-and-publication-gate-status).

The [third-party inventory and blockers](./docs/22-third-party-inventory.md)
identify the reviewed local ZIP, existing license files and unresolved notice/
source-material obligations. The original-code Apache license does not license
the entire ZIP. Upstream license texts must remain unmodified.

See [how to contribute, branch and version releases](./CONTRIBUTING.md). This is a bounded community project emphasizing reliable engineering and QA, not a commitment to a commercial editor launch. Sponsorship supports the work without automatically purchasing ownership or feature delivery. The [project priorities and scope gate](./docs/01-overview-and-scope.md#maintainer-purpose-and-scope-gate) guide future decisions.

## Development

Start and finish each session with the [Development Session Checklist](./docs/20-development-session-checklist.md). Review documentation, in-app Help, error definitions and unknown-error follow-ups as part of delivery, using focused validation and the agreed credit budget.

Requires Node 22+ and pnpm.

```
pnpm install
pnpm --filter @ve/desktop setup:electron
pnpm test
pnpm typecheck
pnpm lint
```

The desktop setup command explicitly installs the Electron binary. Run it on first setup and after Electron upgrades; dependency installation alone does not provision it.

The [production-launch proof](./docs/13-run-and-manual-testing.md#production-launch-proof-not-a-downloadable-release)
builds/loads static UI and a compiled engine with a separate persistent alpha
profile. The [local ZIP packaging workflow](./docs/13-run-and-manual-testing.md#local-windows-x64-zip-not-approved-for-distribution)
also assembles an unsigned Windows x64 preview with bundled media tools. It is
for local validation only, not an approved public release.

### Vision service

```powershell
cd apps/vision
uv run pytest          # tests
uv run python -m app.main # serves on 127.0.0.1:7879
```
