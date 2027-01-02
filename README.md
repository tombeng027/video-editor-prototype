<p align="center"><img src="apps/client/src/brand/ube.svg" width="80" height="80" alt=""></p>

# Ube Studio

A free, open-source video editor for Windows. Cut clips on a multitrack
timeline, style titles, animate visual clips and export an MP4 with optional subtitles.
Editing and export run locally. Setup downloads dependencies, and the engine can check configured services such as Ollama.

**Windows source preview · v0.2.0-alpha.2 candidate.** [Public releases](https://github.com/tombeng027/video-editor-prototype/releases) include source archives. The GitHub ZIP requires setup. There is
no public Windows installer or portable build yet.

[Run on Windows](#run-the-github-source-zip-on-windows) · [Make your first edit](#make-your-first-edit) · [Report a problem](#feedback-and-support) · [Version log](docs/23-patch-notes.md) · [Documentation](docs/README.md)

![Ube Studio editing the Meet Ube Pao title, with the media bin on the left, title properties on the right and three timeline tracks below](docs/images/ube-studio-editor.png)

## What you can do

| Task | Tools |
| --- | --- |
| Assemble a cut | Import video, audio and stills by reference or copy. Trim, split, move and undo edits. Lock tracks to protect finished work. |
| Frame a shot | Crop, resize and reposition clips in the preview. Set opacity, playback speed and zoom ranges. |
| Add motion | Apply entrance and exit effects to a clip. Use Motion Lab to create, save and exchange `.ubeanim` presets. |
| Work with text | Style titles in Properties. Review timing and track placement before adding an SRT as Text or Subtitles. |
| Deliver a video | Choose resolution, frame rate and quality. Choose MP4, combined SRT, one SRT per track, or video plus subtitles. |

## Status

Use copies of important projects and media. Older builds may be unable to
open newer projects. During sustained playback the preview can drift from
the playhead. Brief static has been reported around visual cuts in Preview.
If you hear it, compare the same moment in the exported file before sharing.

Text animations are unavailable. Automatic captions, transitions between clips, AI guidance and suggested
jump cuts are planned. The assistant panel is a placeholder. See the
[current milestones](docs/09-milestones.md#current-handoff) and
[release review](docs/28-release-review.md) for remaining checks.

## Run the GitHub source ZIP on Windows

**First time here?** [Install the tools and make a first cut](GETTING_STARTED.md).

The GitHub archive contains source code. Extract it to a short, writable
path such as `C:\Dev\Ube` before installing dependencies. Open PowerShell
in the folder containing `pnpm-workspace.yaml`. Long nested paths can
cause an “os error 3” during Electron setup. If that happens, start from
a fresh extraction at a shorter path.

Install the [source prerequisites](docs/13-run-and-manual-testing.md#prerequisites-source-setup)
first. For manual editing use Node 24, pnpm 12.9.1 and both FFmpeg tools
on PATH. Python and Ollama are optional. Run each command separately and
stop if it fails. Using `pnpm.cmd` avoids PowerShell script shim restrictions.

```powershell
node -v
pnpm.cmd -v
ffmpeg -version
ffprobe -version
pnpm.cmd install --frozen-lockfile
pnpm.cmd --filter @ve/desktop setup:electron
powershell -ExecutionPolicy Bypass -File scripts\start-app.ps1
```

**Keep projects safe when updating.** Version alpha.1 defaults to `sample-projects\` inside the extracted app. Deleting it can delete your work. Alpha.2 defaults to Documents → Ube Studio → Projects. Settings → Storage changes future projects only. Extract updates separately. Back up the entire project
folder and any referenced media, then verify that your project reopens
before removing the old extraction.

On later launches run just the last command. See the
[launcher guide](docs/13-run-and-manual-testing.md#quick-start-daily-use)
for troubleshooting. Use disposable projects and copies of media for testing.

## Make your first edit

1. Choose **Create new project**. Set **Location** outside the extracted
   editor folder, then import a short test video in **Assets**.
2. Right-click the video in Assets and choose **Add to timeline**. Importing alone leaves it in Assets.
3. Move the playhead inside the clip, select the clip and choose **Split**.
   Try **Undo** and **Redo** to see how the cut changes.
4. Wait for autosave. Open **Export**, leave **Include MP4** on and check
   **Selected output**. Choose **Start export**.
5. Choose **Show in folder** and play the finished video.

For the title shown above, add a Text track, choose **+ Text** and select
the title. Change its wording and typography in **Properties**.

### Choose how subtitles appear

Choose **Add SRT** in Assets, then open the imported file to review its impact.
**Text** is the default. Visible Text stays in the picture even when **Burn
in captions** is off. For subtitles you can leave out of the picture, choose
**Subtitles (optional burn-in)** during import. In Export, select the subtitle
tracks to burn in, deliver as plain SRT, or both. SRT files do not carry text color.

## Feedback and support

Ube Studio is a work in progress. Every bit of feedback is appreciated,
even if you only tried setup or made one cut. Tell us what you wanted to
do, what worked and where you got stuck in
[GitHub Issues](https://github.com/tombeng027/video-editor-prototype/issues).
A short note is enough.

For bugs, check for an existing report first. If you can, include the app version/build (or say
unknown), Windows version, reproduction steps, expected behavior and actual
behavior. Help > Report a problem creates a **local-only** report: review/redact
its sharing text and manually copy it into an issue. Saving does not submit it.

Anyone can read public issues. Omit tokens, private paths/filenames, raw logs,
personal details, footage or project contents by default. Use synthetic examples;
include report/follow-up IDs only when relevant. For sensitive/security reports,
follow the [private-reporting guidance](./CONTRIBUTING.md#reports-and-sponsorship)
rather than posting details publicly. No private contact address is designated here.

Support is volunteer and best-effort. There is no guaranteed response time, fix
deadline or commitment to implement requests.

## License and participation

Copyright 2026 tombeng027 and contributors.

Original code and documentation in this project are licensed under the [Apache License, Version 2.0](./LICENSE). You may not use the licensed work except in compliance with that license. It is provided on an "AS IS" basis, without warranties or conditions of any kind, subject to the license's terms.

Third-party software, model weights, media and other separately licensed material retain their own terms; this license does not grant rights to them or to unrelated repositories, games or assets. For the Ube Studio name, logos, Ube Pao mascot and fork attribution, see the [brand guidelines](./TRADEMARK.md). See the [asset record](ASSETS.md) for the origins and intended use of the artwork, screenshot and sample subtitles. Binary/model distribution still requires the [publication gates](./docs/16-review-plan-and-system-status.md#legal-and-publication-gate-status).

The [third-party inventory and blockers](./docs/22-third-party-inventory.md)
identify the reviewed local ZIP, existing license files and unresolved notice/
source-material obligations. The original-code Apache license does not license
the entire ZIP. Upstream license texts must remain unmodified.

See [how to contribute, branch and version releases](./CONTRIBUTING.md). This is a bounded community project emphasizing reliable engineering and QA, not a commitment to a commercial editor launch. Sponsorship supports the work without automatically purchasing ownership or feature delivery. The [project priorities and scope gate](./docs/01-overview-and-scope.md#maintainer-purpose-and-scope-gate) guide future decisions.

## Development

Start with the [architecture](docs/ARCHITECTURE.md) and
[development session checklist](docs/20-development-session-checklist.md).
Compare [QA evidence](docs/17-qa-and-fix-readiness.md) with the
[system review](docs/16-review-plan-and-system-status.md) before changing behavior.

Package layout:

- `@ve/schema` and `@ve/timeline-core`: validated commands with exact inverse commands (used for undo/redo).
- `apps/engine`: Fastify with token and Origin auth, project persistence, media import and FFmpeg export.
- `apps/client`: React editor UI (assets, preview, timeline, properties).
- `apps/desktop`: Electron shell that launches the engine.
- `apps/vision`: FastAPI stub with `/health` (Python 3.11-3.12, managed by `uv`).

After [source setup](#run-the-github-source-zip-on-windows), run the JavaScript checks with these commands.

```powershell
pnpm.cmd test
pnpm.cmd typecheck
pnpm.cmd lint
```

The [run guide](docs/13-run-and-manual-testing.md) covers focused tests and
[production startup](docs/13-run-and-manual-testing.md#production-launch-proof-not-a-downloadable-release).
See [demo guidelines](docs/14-content-and-marketing.md) before sharing recordings.

## Local Windows preview

The separate unsigned Windows x64 ZIP is for internal testing only.
The previously tested ZIP predates recent Text and caption work. Its
manual captions are preview-only. See [package setup, updates and data paths](docs/13-run-and-manual-testing.md#local-windows-x64-zip-not-approved-for-distribution)
and [the previous acceptance record](docs/13-run-and-manual-testing.md#owner-manual-acceptance---2026-12-01).
Do not open a project in two instances at once.

### Vision service

```powershell
cd apps/vision
uv run pytest          # tests
uv run python -m app.main # serves on 127.0.0.1:7879
```
