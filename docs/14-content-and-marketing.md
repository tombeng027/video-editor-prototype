# 14. Public Participation and Demo Guidance

[Back to index](./README.md)

## Purpose and participation

A Windows-first desktop video editor prototype with save/open, proxy preview, split/delete and MP4 export. Local AI guidance and reviewed jump-cut candidates are planned, not shipped.

This independently maintained community project prioritizes reliable workflows, reproducible tests and understandable engineering. See the [bounded scope](./01-overview-and-scope.md#maintainer-purpose-and-scope-gate), [contribution terms](../CONTRIBUTING.md) and [license scope](../README.md#license-and-participation). Technical plans are not guaranteed delivery dates.

Bug reports, isolated reproductions, documentation improvements and reviewed code contributions are welcome. Sponsorship supports maintenance, testing and development; it does not automatically purchase ownership, exclusivity, priority or feature delivery. Material commitments require separate agreement and explicit scope approval.

## Current capability and demo limits

| Capability | Current evidence / demo boundary |
|---|---|
| Create, save, reopen | Implemented, including backup recovery and nonfatal recent-list warnings |
| Import and proxies | Video/audio/still-image reference or copy import; supported originals can play directly, with optional video proxies and progress. Copy-byte progress and disk-space UI are not implemented |
| Timeline and preview | Multi-track visual/audio editing, split/trim/move/delete, scrub/zoom and playback; transforms, crop, motion and per-clip volume exist. Browser timing/codecs and representative long-media performance still need scoped acceptance |
| MP4 export | Implemented; lifecycle/output and local polling/cancel-recovery regressions pass. Client and engine use render-used offline policy; start-outcome uncertainty remains K24. Output publication needs filesystem hard-link support |
| Modal input policy | Component and prior native-browser smoke evidence; not complete screen-reader/native-picker acceptance |
| Multi-track controls, undo/redo, relink | Implemented: track naming/lock/mute, layered visuals, independent audio, confirmed session Undo/Redo and matching-original relink. This is not complete platform acceptance |
| Editable Text tracks | Implemented locally: rich text, object styling/placement, backgrounds and default inclusion in video export. Native acceptance for recent text work remains pending |
| Manual captions | SRT imports default to Text. Choose Subtitles for overlapping cues, optional burn-in and subtitle color. Older single-lane captions retain default styling. Check Preview against an actual MP4 before demonstrating color. SRT stays plain. Automatic generation is planned |
| AI guidance/proposals/jump-cut candidates | Planned M4-M6; not demo-ready |

Use the [review record](./16-review-plan-and-system-status.md) and [release checklist](./28-release-review.md) for current verification and limitations. Do not use an older green CI run as proof of newly changed, unpushed code.

## Accurate design statements

- **Local-first:** current media processing uses external FFmpeg and the default local engine. AI analysis is planned; model/setup downloads, configurable endpoints and shared support data prevent an absolute no-network/privacy guarantee.
- **Reviewed AI edits (planned):** proposals and candidates require confirmation; AI-labelled undo history is not implemented.
- **Non-destructive workflow:** editing refers to source ranges and derived outputs rather than intentionally rewriting originals. This is not a guarantee against all filesystem or user-configuration failures.
- **Separate preview/export:** preview uses supported originals or completed lower-resolution proxies; export uses originals. Approximate preview is not frame-exact certification.
- **Open architecture:** shared timeline logic leaves future delivery options open; it does not certify mobile or additional desktop platforms.

Future example, not a current capability: describing "attaching a keycap between 0:30 and 2:00" would produce reviewable jump-cut candidates after M6 implementation and evaluation.

## Public documentation boundaries

Keep setup, usage, architecture, schema/API contracts, technical decisions, tests, known limitations, roadmap, licenses and contribution rules public. Sensitive personal/business planning belongs outside this repository; public review records should retain technical constraints without reproducing private planning.

Archived prompts/specs are historical source material, not current requirements or shipped features. They may remain public when clearly labelled and rights-cleared. Neither private planning nor the archive overrides the maintained technical scope.

Do not commit credentials, private agreements, raw support logs, personal data or user footage. Use synthetic fixtures for reports. A Git ignore rule or current-file removal does not erase previously published history or copies.

## Demo and publication checklist

- [ ] Label the software a prototype and distinguish planned features.
- [ ] Publish approved license/contribution terms before inviting reuse or external code.
- [ ] Check the applicable [R1-R5 gates](./10-future-features.md#legal-and-publication-readiness-backlog); downloadable alpha/beta builds require compliance before publication.
- [ ] Use owned or appropriately licensed footage/music, with any necessary permissions for identifiable people. "Royalty-free" alone does not establish redistribution rights.
- [ ] Redact tokens, usernames, paths and private project information from screenshots, recordings and reports.
- [ ] State hardware, method and scope for performance comparisons; do not invent benchmarks.
- [ ] Describe only capabilities actually demonstrated, including unresolved recovery and playback limits.
- [ ] Preserve applicable dependency/binary/model notices and obligations; Apache-2.0 does not replace third-party terms.

Promotion, sponsorship or commercial interest does not automatically expand the approved roadmap.

## Source preview and demo plan

The first public source preview invites voluntary feedback. No signup,
private test group, demo or minimum number of responses is required.

**Draft title** — Ube Studio v0.2.0-alpha.1 · Windows source preview

> Ube Studio is a free, open-source video editor in active development.
> You can cut and layer clips, add motion and titles, import subtitles
> and export MP4 and SRT files.
>
> **This preview requires setup.** The ZIP contains source code. You'll
> need Node, pnpm, FFmpeg and ffprobe on Windows. Follow the README in the
> download. A ready-to-run Windows app isn't included yet.
>
> Start with a copy of a short project and keep it outside the extracted
> folder. Older builds may be unable to reopen newer projects.
> Preview may drift during longer sessions, and brief static has
> been reported near cuts. Check the exported video before sharing it.
> Automatic captions and AI assistance are still planned.
>
> **Every bit of feedback is appreciated.** Did something work especially
> well? Was a control confusing? Did setup stop you before your first edit?
> A sentence or two in [GitHub Issues](https://github.com/tombeng027/video-editor-prototype/issues)
> helps us choose what to improve next. Please leave out private files,
> personal details and raw logs.

Before publication:

1. Select the reviewed commit and version under [release conventions](../CONTRIBUTING.md#versions-and-releases).
   Inspect that exact source archive for rights, private data, accidental
   binaries and missing inputs. Review brand files and sample subtitles.
2. On Windows, extract outside a Git checkout into a path with spaces.
   Verify Node and the pinned pnpm version, FFmpeg and ffprobe on PATH,
   then run `pnpm.cmd install --frozen-lockfile`,
   `pnpm.cmd --filter @ve/desktop setup:electron` and
   `powershell -ExecutionPolicy Bypass -File scripts\start-app.ps1`.
   Check import, split, save, reopen, MP4 export, close and restart.
   Record working versions, setup failures and evidence before claiming support.
3. Add verified setup instructions and known limitations. Link demos when available.
   Obtain approval for tag and publication. Mark as a
   [GitHub prerelease](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository),
   leave Latest off and attach no packaged app, dependencies or project data.

### First real-project feedback round

After publication, welcome feedback from anyone who tries the preview.
These prompts are optional, including for people who never finish setup.
Ask open questions before suggesting a cause. Record the build and setup
method when known. Silence gives no evidence of success or failure.

1. What were you trying to make? Where did you get stuck or need help?
2. Could you save, close, reopen and export? Did the result match Preview?
3. What would keep you from using the editor for another project?

If a tester reports an audio issue, ask for a timestamp, what they heard,
whether replay repeats it, which tracks have audible audio and whether
the same sound occurs in the original and exported MP4. If convenient,
compare with just the visual clips' audio muted while leaving the continuous
track playing. Record observations without assuming a cause.

Use voluntary, redacted reports through [GitHub Issues](https://github.com/tombeng027/video-editor-prototype/issues).
No footage, private paths or raw logs are needed. Count only reported attempts,
reopens and exports. Distinguish setup failures from editing failures.
Voluntary reports cannot establish an overall success rate.
Route repeatable problems to the [backlog](10-future-features.md).

### Recording order

Use the same short, rights-cleared landscape shot and a disposable profile
throughout. Record real UI at readable scale. Show the result first. Label
any time cuts. Apply the publication checklist above to each final recording.

| Audience and length | Shot sequence | Check before posting |
| --- | --- | --- |
| Editors · 45–60 s | Open on the exported result, cut back to Assets, split a clip, add a title, export and replay the MP4 | Compare the final file with the demonstrated edit. End with “Watch the guide · Source available on GitHub”. |
| Editors · 60–90 s | Add an SRT in Assets, choose Subtitles (optional burn-in), inspect two overlapping cues in the impact preview, confirm and adjust a cue in Properties. Export with burn-in on and off and compare with a separate SRT | Show the existing manual title preserved and verify both outputs. |
| Editors · 30–45 s | Show a cropped clip, apply Bounce and Pop, replay and compare the exported result | Check crop and placement through both effects. |
| Developers · 2–3 min | Walk through the verified source setup above, launch, import and close | Capture from a clean extraction. Hide usernames, terminals with secrets and recent projects. |
