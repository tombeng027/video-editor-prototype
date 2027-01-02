# Ube Studio release review · January 2027

[Release gates](21-public-test-release-plan.md#january-2027-readiness-review) · [Milestones](09-milestones.md#current-handoff) · [Manual checks](13-run-and-manual-testing.md)

**January 2, 2027 · Published [v0.2.0-alpha.1](https://github.com/tombeng027/video-editor-prototype/releases/tag/v0.2.0-alpha.1) as a source-only prerelease.**
Windows packaging and public binary distribution remain separate decisions.
The scores below apply to Windows candidate and binary distribution gates.
All dates use Singapore time.

## How to score

Use these rows as a proposed evidence checklist. On January 2 agree which rows
apply and record the scope before scoring. Report the two tables separately.

- **Readiness** = passed rows / applicable rows. **Coverage** = (passed + failed)
  / applicable rows. Show counts alongside percentages. Each row counts once.
- Pending, partial, blocked and stale rows remain in the denominator. Exclude
  only documented, owner-approved N/A rows. If nothing applies, report N/A.
- Pass only when all checks in a row have evidence for the reviewed revision
  or package as appropriate. Record a reproduced unmet requirement as failed.
  A passing test count, a visual approval or a previous ZIP cannot prove other checks.
- Scores summarize evidence. Any unresolved mandatory gate holds its own decision
  regardless of percentage. Apply the release plan for severity and approval.
- Append evidence below, then update the row with its evidence ID. Keep previous
  results when retesting. Mark affected passes stale after changes and rerun
  package checks on a replacement ZIP. Preserve the dated score at each decision.

## Candidate identity

| Field | Record |
| --- | --- |
| December 31 baseline | fix/animation-design-guidance at 3c56aaa plus local changes. HEAD alone does not reproduce this workspace. |
| Jan 1 preflight | Assistant · `ec86f5c2bf94dd8d7a1449675fc3660801fcfcae` on main. All 17 rows retained. Tracked files clean before these review notes. Personal test preset excluded from isolated build. |
| January 2 review | Assistant · `ec86f5c2bf94dd8d7a1449675fc3660801fcfcae` plus local docs and screenshot. D24–25. All rows retained. |
| January 2 follow-up | GitHub source archive `7bf44d4b58b7c6f1c3f032f22113e942f22bac4b` after PR #15. D26–30. Local test-only changes to desktop theme and delivery checks. |
| January 3 Windows candidate | Pending full commit, ZIP filename, SHA-256, build configuration, Windows version and test environment |

## Local candidate checklist

| ID | Evidence needed | Status |
| --- | --- | --- |
| L1 | Revision, local changes, PR/CI results, ownership, test gaps and deferred issues reconciled | Pass · D14/D26 |
| L2 | Clean Windows launch from extracted package, bundled FFmpeg and ffprobe, close and relaunch | Partial · D15 |
| L3 | Create and reopen, import media, edit, undo/redo, save and reopen with edits intact | Pass · D15–16/D26–27 |
| L4 | Missing media, backup recovery and actionable failure messages without lost edits | Partial · D17/D27 |
| L5 | Playback across cuts, seek/replay and continuous audio, record any speed change | Partial · D5/D11/D28/D31 |
| L6 | Motion Lab preset exchange and applied entrance/exit on a cropped clip through playback and export | Partial · D9/D14/D26/D30 |
| L7 | Text and overlapping SRT import, timing, edits and reopen | Pass (engine) · D17/D29 |
| L8 | Play exported MP4, check audio, burn-in on/off, combined and per-track SRT including subtitle-only output | Partial · D16–17/D28–29 |
| L9 | Settings persistence, narrow layout, theme contrast and keyboard access | Partial · D3/D14/D30 |
| L10 | Help instructions match shipping controls, error recovery, offline guides and examples | Partial · D6/D15/D26/D30 |
| L11 | Confirm inclusion or exclusion of all four improvements and verify release configuration | Pass · D15–16 |

## Public distribution checklist

Also record the local decision. A public decision requires a suitable tested build.
Use the [publication gates](21-public-test-release-plan.md#3-publication-and-tester-safety-gates)
and [R1–R5](10-future-features.md#legal-and-publication-readiness-backlog) for full criteria.

| ID | Evidence needed | Status |
| --- | --- | --- |
| P1 | R1–R2 review, branding consistency, logo and mascot provenance, permissions and name review | Partial · D18–19/D32 |
| P2 | R3 exact shipped inventory, notices, matching sources, FFmpeg, codecs and Electron runtime obligations | Blocked · D4/D18/D20 |
| P3 | R4 model inclusion, download behavior and applicable permissions | Partial · D18 |
| P4 | R5 demo rights, local data, privacy, network behavior and voluntary support sharing | Partial · D10/D18/D32 |
| P5 | Release hardening, service exposure, credentials and developer defaults | Partial · D15–16 |
| P6 | Installation, updates, removal, data retention, recovery, tester guidance and known limitations | Partial · D18 |

## Evidence log

| ID / date | Scope and method | Result and remaining work |
| --- | --- | --- |
| D1 · Dec 31 | Help · development workspace, focused suites and isolated Electron | 217 checks passed across Help, modal, palette and animation. Six tabs fit three window sizes. Owner liked the redesign. This covers presentation and selected behavior. Accuracy and packaged checks remain open. |
| D2 · Dec 31 | Help · source comparison of helpContent.ts, CaptionWorkspace.tsx, ClipProperties.tsx and engine dialogueImages.ts | Subtitle color exists despite blanket white burn-in and future styling language. Drop height and Bounciness lack practical guidance. Overlap settings path matched. Remaining guides still need review. |
| D3 · Dec 31 | Settings and Export · [local handoff](09-milestones.md#current-handoff) | Owner reviewed layouts. Local checks recorded in milestones. Verify actual settings persistence and exported files on candidate. |
| D4 · Dec 31 | Distribution · [R3 backlog](10-future-features.md#legal-and-publication-readiness-backlog) | Distribution evidence remains incomplete. Reconcile against the exact package before sharing. |
| D5 · Dec 31 | Playback · [owner feedback](09-milestones.md#evidence-and-blockers) | Brief speed variation reported across dense cuts. Deferred for feedback. Record candidate observation separately. |
| D6 · Dec 31 | L10 · assistant, development tree at 3c56aaa plus local changes. Source review and focused tests | Corrected D2 wording, track delivery, crop, volume, history, theme and effect guidance. 48 guides. 218 checks passed across Help, modal, palette and animation. Typecheck, focused lint and build passed with bundle warning. No packaged walkthrough or rendered file verification in this pass. |
| D7 · Dec 31 | L11 · assistant, local changes on 3c56aaa. Recorder session unit tests and Help regression | 24 checks passed including synthetic recovery, late callbacks, invalid fields, capacity and capture faults. Typecheck and focused lint passed. No UI or live playback evidence. |
| D8 · Dec 31 | L11 · assistant, local tree based on 3c56aaa. Development Recorder controls | 165 recorder, modal and Help checks passed, including clipboard denial, hide, exit and simulated production visibility. Typecheck, focused lint and client build passed with size warning. Recorder UI strings absent in built JS. Isolated Electron dock/footer checked at 1200×760, 390×660 and 610×450 after correcting short-window overflow. No packaged run, live event capture or playback cost comparison. |
| D9 · Jan 1 | L11 · assistant, development working tree on 3c56aaa. Recorder, modal, Help, timeline and simulated preview tests | 351 passed. Missing scrub event reproduced and fixed. Confirmed one event on release, isolation across sessions, animation receipt reconciliation, recovery at 585 and a genuine later timeout, plus audio retry. Client typecheck, focused lint and build passed with bundle warning. Checked production JS for Recorder UI strings. Real media comparison and package evidence pending. |
| D10 · Jan 1 | L11 · owner session, assistant review of copied schema 1 summary. Client 0.1.0, revision unknown, 1080p30, all experiments off | Basic manual capture accepted. 70.244 s, 98 ordered events and 45 paired operations. Slide applied in 35 ms. Three seeks, two play/pause cycles, 21 successful starts, 18 recovered and five cancelled waits. No timeout, dropped or invalid events, capture fault or visible sensitive fields. Raw report excluded. No audio quality or candidate-build conclusion. |
| D11 · Jan 1 | L5/L11 · assistant, local tree on 3c56aaa, [offscreen real-media comparison](27-developer-tools.md#january-1-playback-comparison) | Eight valid runs completed. Recording added 3 ms closed and 33 ms open on average. Six audio pause events in every run, including controls. Muted playback leaves listening acceptance open. Keep development-only. |
| D12 · Jan 1 | L1/L2 · assistant, [PR #13](https://github.com/tombeng027/video-editor-prototype/pull/13), e68a810 | Reproduced a startup error dialog on early close. Close-event guard passed both the interrupted navigation and genuine failure controls. Local Windows launcher and retention suite passed using temporary port 25173 and an isolated development profile. Original source settings restored for the 182 focused desktop/preview tests, build, typecheck, lint and repeated startup controls. [Windows launcher, JS and Vision CI](https://github.com/tombeng027/video-editor-prototype/actions/runs/53047242186) passed at e68a810, including the standard port. No packaged launch claim. |
| D13 · Jan 1 | L1 · assistant, local stabilization tree on e68a810 | Client typecheck and changed-file lint passed. 372 tests passed across seven focused suites. The PR #13 CI result applies to its own head only. Verify stabilization independently before candidate acceptance. |
| D14 · Jan 1 | L1 · assistant, merged main ec86f5c | PRs #13 and #14 merged. No open PRs at review. [Post-merge CI](https://github.com/tombeng027/video-editor-prototype/actions/runs/53053137692) passed on this revision for JS, Windows launcher and Vision. Vision is a stub. Node action deprecation warning remains. Checked ownership and remaining gaps below. |
| D15 · Jan 1 | L2/L3/L10/L11/P5 · assistant, fresh tracked archive of ec86f5c, Windows, locked offline install, production stage | Production build and test:production passed with existing chunk warning. Two launches tested native bridge, built client, engine authentication, media import/decoding, Help report persistence, relocation, project reopen and engine shutdown. System media tools, no ZIP. |
| D16 · Jan 1 | L3/L8/L11/P5 · assistant, temporary extension of production smoke harness, unchanged staged app | Created a disposable 160×90 30 fps project, imported a one-second synthetic video and added a clip via engine API. Reopened through Recent projects, used Next frame, Split, Undo and Redo in the UI. Observed 2/1/2 clips and 2 after restart. Started export in the UI. ffprobe found one second each of H.264 and AAC. FFmpeg decoded both without errors. With developer tools enabled only Follow-ups appeared. |
| D17 · Jan 1 | L4/L7/L8 · assistant, ec86f5c Windows integration and unit tests | 157 tests passed across project, dialogueStorage, dialogueImport and export suites. Includes backup recovery, relinking, overlapping cue import and encoding checks. Separate tests do not establish the end-to-end UI delivery matrix. |
| D18 · Jan 1 | P1–P6 · assistant, source and stage inventory | 66 application package locations, zero missing license texts reported. R3 remains open for the final artifact. No gguf, onnx, safetensors, pt or pth files found in stage. Engine checks Ollama availability via /api/tags. Review configurable network behavior, distribution contents and permissions separately. LOCAL-PREVIEW.txt documents installation, profile separation and removal but retains the prototype heading. |
| D19 · Jan 1 | P1 · assistant, brand history and preliminary web search | Commit `5f93fe8` introduced the three brand files. Owner described original pixel art and generated references. [Brand follow-up](#public-alpha-follow-up) remains open. |
| D20 · Jan 1 | P2 · assistant, installed runtime and packaging scripts | Electron 44.5.1 local `ffmpeg.dll` SHA-256 `7728490eb079c19b17baeff2b6590c976f6a928b3c17923aeb4fcf1f1f31d299`. Its Chromium notices contain an ffmpeg entry at line 86869. Compare extracted DLL and notices against this baseline. Exact build configuration and source coverage still unverified. |
| D21 · Jan 1 | Source preview only · assistant, GitHub ZIP at `ec86f5c` | Windows, Node 24.14.0, pnpm 12.9.1, Gyan 9.0.2 full FFmpeg and ffprobe. PowerShell rejected the pnpm script shim. Used pnpm.cmd. Long extraction path failed during setup:electron with pnpm task-state OS error 3. Shorter fresh extraction with spaces passed frozen install (388 reused), Electron setup and two launches. See scope below. |
| D22 · Jan 1 | P1/P4 · README screenshot | Captured the production stage built from `ec86f5c` in a disposable profile. Demo uses a generated solid indigo clip, the repository Ube Pao PNG and editable titles. Checked the frame for private paths and personal footage. Include the screenshot in the brand artwork review. No Windows package or release approval implied. |
| D23 · Jan 1 | L10/P6 · assistant, documentation review against `ec86f5c` | Compared source setup, import modes, export choices, motion, drag behavior, stored versions and AI claims with controls, project writer and prior runtime evidence. 116 tests passed across helpDialog, exportSettings, timeline, dialogueStorage and dialogueImport. Recheck the final archive and visible Help before closing either row. |
| D24 · Jan 2 | L1 · assistant, repository and GitHub | Local HEAD and remote main matched. No open PRs or GitHub releases returned. [CI](https://github.com/tombeng027/video-editor-prototype/actions/runs/53053137692) passed on main. Local documentation and screenshot are outside that run. Exclude the personal preset. |
| D25 · Jan 2 | L4, L6, L8–9, P6 · assistant, focused Vitest and code inspection | 82 passed in persistence, animationLibrary (engine), deliveryContract, deliveryReview, appearance and engineLaunch. Source defaults traced through engine config, projectRoutes and NewProjectDialog. README now warns about source folder replacement. No clean-machine run or package test today. |
| D26 · Jan 2 | Source and staged production | [Merged CI](https://github.com/tombeng027/video-editor-prototype/actions/runs/53215834376) passed. GitHub ZIP extracted twice. A installed with empty pnpm store (388 downloaded, zero reused) and separate Electron cache. B used that store offline. B production smoke passed startup, native bridge, import, relocation, reopen and shutdown. 467 focused tests passed in 15 files on A. Existing Windows host, no independent installation claim. |
| D27 · Jan 2 | L3–4 · disposable engine API | A created a two-second project outside both extractions and split at frame 30. B detected the moved source and relinked it. Damaged only a disposable main file after retaining it. Backup opened at the previous edit, preserving the split and relink. A new edit repaired the main file without changing backup bytes. Reopened again. Export accepted with HTTP 202, polled to done and decoded 60 H.264 frames and two seconds of AAC. Error wording still needs UI review. |
| D28 · Jan 2 | L5/L8 · export comparison | Control and dense cut both used one continuous 15 s, 48 kHz, 437 Hz test tone and silent 320×180 video at 30 fps. Compare one 450-frame clip with clips of 15,30,60,150,45,15,75,60 frames and two overlays at frames 24 and 252 lasting 45 and 75 frames. Both MP4s contained 450 frames. FFmpeg decoded PCM s16le hashes matched. Live playback and longer projects remain unverified by this check. |
| D29 · Jan 2 | L7–8 · engine and Electron | Reviewed and applied Harbor.srt twice in one project, as Text and Subtitles. Three new Text rows and one Subtitle row. All eight intervals in each mode survived editing a title and reopening at 30 fps. Existing manual title unchanged. Desktop delivery fixture passed cancellation, worker loss, combined, per-track, SRT-only and colored MP4. Extended test checks clean output across 30 decoded frames and unchanged SRT bytes with burn-in disabled. |
| D30 · Jan 2 | L6/L9/L10 · Electron fixture | Theme check initially sampled outside the zoomed region at frame 1 (6.4 px wide). At frame 5 it was 127.7 px wide. Diagnostic run took 76 s against the original 75 s suite timeout. Test now verifies frame and sample position, with separate 75 s layout and motion deadlines and unchanged 10 s UI waits. Passed 1440×900, 900×680 and 600×740, including Tint, Shake, preset review and Help checks. Fixture UI does not establish real project playback or packaged accessibility. |
| D31 · Jan 2 | Owner manual acceptance · current app, exact running build unspecified | Owner completed the manual session and judged current behavior acceptable. On replay of the original scenario, brief static at visual transitions sounded like extra beats. The owner no longer perceives a genuine tempo change. Cause and occurrence in that project's exported file are unconfirmed. No separate per-step or packaged sign-off inferred. |
| D32 · Jan 2 | P1/P4 · maintainer account and tracked files at `04593ed` | [Asset record](../ASSETS.md) documents the five files and permission for project use within the maintainer’s rights. Provider terms, third-party rights and trademark clearance are not independently verified. No change to the distribution hold. |
| D33 · Jan 2 | Owner-authorized [v0.2.0-alpha.1](https://github.com/tombeng027/video-editor-prototype/releases/tag/v0.2.0-alpha.1) · 13:49 Singapore time | Tag resolves to `2211e3210afeb7ac7a5e20be5cbd1d00bd0d9e29`. [Main CI passed](https://github.com/tombeng027/video-editor-prototype/actions/runs/53234362729). Verified public prerelease status and zero attached binaries. Downloaded the ZIP and tar.gz without authentication. All 393 paths and file contents in each matched Git’s archive of the release commit. |

For new entries include ID, date, reviewer, row, revision or package, method,
expected and observed behavior, redacted evidence link and any retest ID.

## Findings and scope decisions

| Finding | Owner to confirm | Next check |
| --- | --- | --- |
| D2 · Help accuracy | Editor maintainer | D6 addressed confirmed copy issues. Verify the six tabs and remaining instructions against the candidate using [Help acceptance](13-run-and-manual-testing.md#help-acceptance), including colored cues and Bounce. |
| D4 · Public distribution hold | Release owner | Resolve R3-A through R3-D and repeat the package inventory against the final checksum. |
| D5 → D31 · Static near cuts | Tester | Accepted for now. Collect [real-project feedback](14-content-and-marketing.md#first-real-project-feedback-round). Reopen for reproducible interruption, drift or an export discrepancy. |

### Public alpha follow-up

Target a free Windows x64 download. itch.io is the proposed first store,
with Steam still an option. Keep Apache-2.0 for original code and documentation
and the existing [brand guidelines](../TRADEMARK.md). Only the GitHub source preview has been published.

- **P1.** See [asset origins and permissions](../ASSETS.md). Retain the
  original creation records and review the chosen store's
  [AI disclosure guidance](https://itch.io/docs/creators/quality-guidelines).
  [UBE Studio](https://www.ube-studio.com/) also identifies a footwear and bag
  design business. This initial web search establishes neither conflict nor
  clearance. Check relevant software marks in intended markets before launch.
- **P2.** [Packaging](../apps/desktop/scripts/make-zip.mjs) still adds the
  [pinned Gyan CLI tools](../apps/desktop/scripts/media-tools.mjs). Verify
  matching source and notices separately from Electron's DLL. Follow the
  [inventory](22-third-party-inventory.md) for R3-A through R3-D. Keep the
  local preview ZIP private.

**[Supplier](https://www.gyan.dev/ffmpeg/builds/#notes) inquiry · owner reported sending Jan 1, awaiting reply. Draft retained for reference.**

> We are preparing a free Windows release of [Ube Studio](https://github.com/tombeng027/video-editor-prototype).
> We plan to include ffmpeg.exe and ffprobe.exe from
> `ffmpeg-9.0.2-essentials_build.zip` (SHA-256
> `60f467265b1e312373dbcd92200c2618a74850f98d3d078e94296bb3fa2047ba`).
> Could you provide or point us to the complete corresponding source for
> this build, including dependency versions and sources, patches, build
> scripts, configuration and third-party notices? Please indicate how we
> can make matching materials available to recipients of our download.

GitHub reported the linked repository public on Jan 1. Verify any
response against the exact binaries. An inquiry alone does not close P2.

**Fallback under review, no packaging change approved.** For a separate
Windows alpha without bundled CLI tools, let users download the exact
Gyan essentials ZIP directly from the vendor and select it once before
engine startup. Verify the pinned archive hash before extraction, isolate
the expected pair in app data and reject missing or changed tools with a
repair prompt. Preserve explicit paths and offline relaunch. Never silently
fall back to PATH. Check clean setup, cancellation, bad archive, offline
restart, proxy, H.264/AAC export and caption burn-in. Review the delivery
arrangement independently. Electron's DLL, notices and R3-D stay open.
A controlled build from retained sources is another route if single-ZIP
setup is essential. Neither alternative changes the local candidate yet.

**Schedule fallback · Jan 1.** [Source preview and demo plan](14-content-and-marketing.md#source-preview-and-demo-plan).
At `ec86f5c` the tracked extension list shows no EXE, DLL or ZIP.
The source launcher accepts external tools. This is a preliminary inventory,
not a clean install test. GitHub's [generated source archives](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)
do not require uploading our packaged runtime. Publishing the same Windows
ZIP there would retain P2. Keep source acceptance separate from L2 and P2.

**D21 scope.** A disposable launcher copy substituted an Electron test
entry to isolate the profile and drive the actual source build via its
renderer and authenticated engine API. On first launch it created a project,
imported a synthetic one-second clip and split at frame 15. After window
close and restart, reopening returned both clips at the expected split.
Export completed. ffprobe found one second each of H.264 and AAC and FFmpeg
decoded both with error checking enabled. Launcher records cleared.
Retest the [Windows guide](../README.md#run-the-github-source-zip-on-windows)
on the final revision with the unchanged launcher and uncached dependencies
before claiming fresh-machine acceptance. No change to Windows ZIP scoring.

Guided setup requires changes to `make-zip.mjs`, Forge extra resources,
the pre-engine check in `main.ts` and production launch paths. Defer that
work until a Windows distribution route is selected. Neither a source tag
nor a demo counts as Windows candidate acceptance.

### Documentation accuracy before publication

- [ ] Compare README, setup guide, in-app Help, demo script and release notes
  with the same revision. Label source, internal ZIP and future features
  separately. Check screenshots for current controls and private information.
- [ ] Follow the source instructions from a fresh archive. Verify prerequisites,
  visible button names, default choices, recovery instructions and output files.
  In particular, compare visible Text with optional subtitle burn-in and plain SRT.
- [ ] Check migration expectations against the disk writer, not just the API
  schema. Verify internal links and images on the reviewed commit. Preserve
  dated historical observations and flag anything still unverified.

### Preflight decisions

All 11 local and six public rows count provisionally, with no exclusions.
L1, L3 and L11 pass for the reviewed source and production stage. Recheck
the applicable cases on the exact ZIP. No local failure was reproduced.
A partial row earns no points even where individual checks passed.

- **Included in the stage** — Export Manager, Settings and Help. The UI
  export completed. The compiled client contains the new output summary,
  custom size control and first-video guide. Final acceptance remains open.
- **Development-only** — Diagnostic Recorder. The compiled client excludes
  its controls. Production Help still mentions source-only experiments,
  explicitly labelled. No experimental tabs appeared at runtime.
- **Engineering ownership** — Export planning belongs to the client manager,
  output validation to the engine, transport to the clock and player layers.
  Keep diagnostics observational. Do not change timing based on muted tests.
- **Deferred** — AI expansion, general tuning, extra Text export switches
  and recorder expansion. Revisit the old export failure group on recurrence.

### January 2 review

[Project assessment](16-review-plan-and-system-status.md#project-health-snapshot--2027-01-02).
Retain all 17 provisional rows. No exclusions. No newly reproduced failed
row. Local L1, L3 and L11 retain staged passes. Eight local rows remain
partial. Five public rows remain partial and P2 remains blocked.
These figures measure evidence against the Windows checklist. They do
not rate feature completeness or authorize a source release.

| Decision | Owner and smallest next check |
| --- | --- |
| Documentation checkpoint · proceed to review | Maintainer includes the new PNG and only the reviewed docs. Verify rendering and CI on the PR. |
| GitHub source prerelease · published | D33 verifies the release. Collect voluntary feedback without a tester quota or clean-machine claim. |
| Demonstrations · prepare privately | Creator checks the actual output, rights and redaction before posting. Do not advertise an installer. |
| Local Windows candidate · conditional | Release owner approves packaging separately. Record exact commit, filename, checksum and OS. Run L2–L11 on that artifact. Slide the date if core checks fail or are incomplete. |
| Public Windows download · hold | Release owner resolves P1–P6, including separate CLI and Electron obligations. The supplier inquiry is pending. Changing hosts does not clear P2. |

Export, Settings and Help are present in the stage with partial user
acceptance. Recorder remains development-only. The window title and Help
use Ube Studio. The internal preview guide still uses the prototype name.
Verify the final icon and loading screen and preserve existing profile paths.
The manual run order below still applies.

### Consolidated user acceptance

The owner accepted the current experience (D31). No immediate repeat
requested. Keep these scenarios for a new candidate or independent test.
Use a project copy and record the build, timestamp and observed differences.

1. **Listen.** Play a continuous audio track under several short overlapping
   visuals. Seek back and replay the busiest cut twice. Listen to the exported
   MP4 at the same point. Describe static, interruptions and timing separately.
2. **Compare the picture.** Round-trip a Motion Lab preset on a cropped clip.
   Compare entrance, exit and crop in preview and export. Check overlapping
   subtitles for legibility and whether the manual title stays visible with
   burn-in off. Compare color and placement with burn-in on.
3. **Try the small window.** Change the theme and window size, restart, and
   use the keyboard to open Help and return to the editor. Check readability,
   focus visibility and whether recovery guidance makes sense.

A separate Windows package still needs launch, native dialog and recovery
checks. Independent source setup is a post-publication feedback opportunity.
Do not count the engine pass as packaged acceptance.

### Remaining gates in execution order

1. **Release owner, L2/L3/L11.** Confirm scope on January 2. Obtain separate
   packaging approval. Record revision, ZIP hash, Windows version and tools.
   Extract fresh, launch, reopen, repeat edit persistence and verify shutdown.
2. **Editor tester, L4–L8.** Use disposable copies. Test missing media and
   backup recovery. Listen across dense cuts and compare the exported audio.
   Round-trip a Motion Lab preset on a cropped clip. Reopen overlapping
   subtitles, check timestamps and compare colored burn-in on/off, visible
   titles and combined, per-track and subtitle-only SRT files. Escalate any
   repeatable interruption, lost edit or delivery mismatch before sign-off.
3. **Editor tester, L9–L10.** Check keyboard navigation, theme contrast,
   saved size and preferences after relaunch, narrow layout, offline Help
   and error recovery against the shipping UI.
4. **Release owner, P1–P6.** Reconcile Ube Studio branding with the prototype
   heading and preserve stable profile paths. Verify logo and mascot rights.
   Close R3 against the actual shipped inventory. Confirm model scope,
   demo rights, privacy disclosures and release configuration. Verify
   installation, updates and removal on a clean Windows environment.

## Decision history

| Date | Build / reviewer | Local readiness and coverage | Public readiness and coverage | Decision, blockers and retests |
| --- | --- | --- | --- | --- |
| Jan 1 · preflight | ec86f5c · assistant | Both 3/11 (27.3%) | Both 0/6 (0%) | Staged evidence only. No failed rows. Local acceptance pending, public hold at P2. |
| Jan 2 · review | ec86f5c · assistant | Both 3/11 (27.3%) | Both 0/6 (0%) | Stage only. No new pass or failure. D24–25. Hold binary distribution. |
| Jan 2 · follow-up | 7bf44d4 · assistant | Both 4/11 (36.4%) | Both 0/6 (0%) | Source and stage only. L7 passed at engine level. Recheck on candidate. P2 remains blocked. |
| Jan 2 · publication | 2211e32 | Unchanged | Unchanged | Source only, D33. No Windows package approved. |
| Jan 3 · target | Pending | Unscored | Unscored | Record actual candidate results and separate decisions |


## Shared toolkit candidates

January 2 follow-up. The local shared template now covers critical reviews,
documentation ownership and separate local and public decisions. The points
below remain guidance for applying that workflow to release evidence.

- For projects that ship artifacts, attach each result to a revision or build.
  Keep old evidence, invalidate affected passes on change and record the retest.
- Distinguish how much was checked from how much passed. List blocking failures
  separately and split local acceptance from permission to distribute.
- Record how a result was obtained (source inspection, simulation, real run or
  packaged run). Include one reproducible next check for unresolved findings.
- For user-facing changes, check the affected instructions against controls and
  defaults. Skip irrelevant sections on small projects.

Keep the shared version short. Leave product-specific checks, scoring choices
and deadlines in each project's own release record.

## Onboarding regression checks

### Alpha.2 candidate evidence · January 2, 2027

PR #18 merged at `f5316d8` with [passing main CI](https://github.com/tombeng027/video-editor-prototype/actions/runs/53262054021).
Tested local source tree `09192164edd5aea9a7f6f2f92ce30f2cedd2ed43`
before adding this evidence. This is a Git tree ID, not a release tag.
The root, desktop, client and engine packages matched 0.2.0-alpha.2.

- On Windows with existing Node 24, pnpm 12.9.1 and media tools, the
  extracted ZIP installed 388 packages from an empty store and set up Electron.
- A disposable Electron harness used an isolated profile, project root and
  simulated file picker. Import, Add to timeline, Split, Undo, Redo and
  export produced a three-second MP4. All 90 H.264 frames and AAC audio
  decoded without errors. A second extraction reopened both clips from
  Recents and played to the project end. The first extraction remained on disk.
- At 420 CSS pixels the service panel fit horizontally in both themes.
  A missing FFprobe path injected after launcher checks left FFmpeg available.
  Restoring the path returned the ready summary with Vision offline.
  Return opened the panel and Escape dismissed it in the dark theme.
- Pending for the final archive: clean Windows prerequisite installation,
  real drive removal, physical pointer checks and public download verification.

### Earlier local checks and distribution checklist

January 2, 2027 · Local source only. Client, desktop and engine type checks
passed. The focused onboarding run passed 240 tests in 10 files. After
isolating preferences by default root, 66 tests passed in five overlapping
engine, launch and schema suites. This is separate from alpha.1 archive evidence.

January 2, 2027 · The owner accepted the appearance of Settings → Storage
and Service details in the local build. The candidate checks below remain
open, including theme coverage and clean Windows setup.

The full local JavaScript gate passed type checks, lint and 1,665 tests
across 97 files after repairing a missing jsdom target from the frozen lockfile.
The local production build passed the isolated two-launch smoke check.
It verified the exact Documents default, authenticated media access,
saved project and report persistence after relocating the app, and engine
shutdown. This machine already had the developer prerequisites installed.

Before shipping the next candidate, record the tested revision and environment.

- [ ] Follow [Getting started](../GETTING_STARTED.md) from the candidate download
      on Windows without existing prerequisites. Confirm a second launch works.
- [ ] Check the resolved Documents folder, Browse, relaunch, one-project override
      and Restore default. Disconnect a test drive and verify recovery.
- [ ] Open an existing project after replacing the application extraction.
      Keep a backup and verify referenced media and saved edits.
- [ ] Check Service details in both themes and narrow windows with keyboard
      and pointer. Optional outages must leave core readiness intact.
- [ ] Check missing FFprobe independently of FFmpeg, then restore it.
- [ ] Import, add to timeline, split, undo, redo, reopen, play and export.
      Decode the result and verify picture, sound and duration.
- [ ] Confirm public setup links and version-specific storage guidance.
