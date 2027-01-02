# Public Test Release Plan

[Back to index](./README.md)

## Purpose and status

Polish the Windows video editor before offering a clearly labelled public test
release, then use voluntary feedback and build-in-public videos to guide the next
work. This is a plan, not a release announcement, schedule or evidence that the
gates below have passed. A public release may attract few testers; feedback is
useful but is not a substitute for the maintainer's own acceptance checks.

The [milestones](./09-milestones.md), [known limitations and R1-R5 gates](./10-future-features.md)
and [review status](./16-review-plan-and-system-status.md) remain the sources
for issue status and evidence. Reconcile older dated notes with the current
code and latest evidence rather than treating historical status as current.

### Public feedback approach

The owner chose an open preview on January 2. Publish the reviewed source
once the applicable checks and approvals are complete. Invite feedback
through the [preview announcement](14-content-and-marketing.md#source-preview-and-demo-plan).
Independent testing, demo completion and response counts are not launch
criteria. Evaluate the Windows package separately before distributing it.

### January 2027 readiness review

Record results in the [January review checklist](28-release-review.md).

Target a local Windows test candidate on **January 3, 2027** (Singapore
time). Use the [stabilization priorities](09-milestones.md#january-3-windows-candidate)
through January 1. On **January 2**, review the full application, project
and release against the evidence below. Existing distribution holds remain
in place. A local candidate does not authorize a public release.

| Review | Evidence to reconcile |
| --- | --- |
| Application | Launch and project selection, import, edit, playback, audio continuity, Motion Lab, text/SRT, save/reopen and export. Include recovery, Settings, Help, accessibility and compact layouts. Distinguish real runs, simulations and untested cases. |
| Project | Identify the exact revision, local-only changes, open PRs, CI, manual acceptance, known defects and deferred scope. Review architecture ownership, docs and test gaps. Identify blockers and the smallest safe fixes. |
| Release | Compare the exact candidate with the gates below and R1–R5 in [Future features](10-future-features.md). Check packaging, clean Windows launch, media tools, notices, branding, model distribution if applicable, privacy, tester instructions and recovery. Record missing evidence explicitly. |

Report separate decisions for local testing and public distribution.
For each blocker list evidence, owner, smallest next step and retest.
For January 3, identify the exact commit, package name and checksum,
Windows environment, clean launch result, project save/reopen result,
sample export playback result and known limitations. Retest any late fix
against the replacement build. If the local build or core workflows fail,
record the blocker and revise the candidate date. If only distribution
evidence is incomplete, keep a working candidate local. Review the [four candidate improvements](09-milestones.md#candidate-improvements-in-priority-order)
on January 2. Record each as included and verified, development-only,
or deferred. Keep incomplete work outside the tested package. Obtain separate approval for broad checks,
packaging, tagging and publication under the project workflow.

### Branding check for this candidate

Compare the [brand guidelines](../TRADEMARK.md) with README, About,
window title, icon, loading screen and package metadata. Document any
legacy internal names that must remain stable for existing profiles.
Before distribution, record source and permissions for both logo variants
and the mascot, including original and generated inputs. Review potential
name conflicts and any unresolved rights questions separately. The
guidelines alone do not establish ownership or clearance.

### Historical priority - feature development, 2026-12-01

Owner paused release/compliance investigation to resume feature work. Preserve
the evidence and release holds below; supplier requests and additional release
research are deferred, not prerequisites for local development.
External user-installed FFmpeg/ffprobe was discussed as a possible alternative
to bundling and [recorded for later evaluation](./22-third-party-inventory.md#development-priority-update---2026-12-01),
not approved or implemented. The existing packaged build still uses its bundled
tools. Revisit this choice before preparing a distributable release.

### Latest application-notices progress - 2026-12-01

The bounded [application-notices follow-up](./22-third-party-inventory.md#application-notices-follow-up---2026-12-01)
adds retained build-input/final-output evidence and original-text collection.
An isolated source build traced 54 package locations. All now have collected
license material: 53 local license sets plus the owner-approved author-linked
snapshot for `abstract-logging@2.0.1`. Keep the
[pending maintainer-confirmation reminder](./22-third-party-inventory.md#maintainer-confirmation-follow-up);
no request was sent and confirmation is not a text-collection prerequisite.
New ZIP assembly still blocks missing texts or stale output/notice hashes.
The previously tested ZIP is unchanged; attribution review and
new-archive verification remain pending. This does not close R3-A, resolve the
separate FFmpeg/Electron/legal gates or approve publication.

### Latest FFmpeg supplier check - 2026-12-01

The bounded [supplier-source check](./22-third-party-inventory.md#bounded-supplier-source-check---2026-12-01)
found the supplier's owner directing exact-version source requests to official
email with app/organization identification. That is a contact route, not a
verified matching source package or our eventual end-user source-access route.
R3-B remains open. Next decision: approve a supplier request, or separately
scope alternatives if adequate materials cannot be obtained. No contact,
supplier/encoder change, rebuild or publication occurred.

## 1. Agree the first release boundary

- [x] Select a downloadable Windows alpha as the distribution direction
  (owner confirmed 2026-12-01), rather than making source setup the primary
  tester path. This does not approve publishing an artifact.
- [x] Target a Windows x64 extract-and-run ZIP first (owner confirmed 2026-12-01).
  Settings/reports belong in a stable Windows user profile, not the extracted folder.
- [x] Keep production/alpha data separate from source-development data (owner
  selected option 1, 2026-12-01). No automatic migration or synchronization;
  existing project/media folders stay available for explicit opening.
- [x] Use Electron Forge ZIP packaging, bundled/reviewed media-tool inputs and
  manual updates for the first alpha path (owner confirmed 2026-12-01). This
  approves implementation/local testing, not redistribution clearance.
- [ ] Verify supported Windows versions and choose the exact test build.
  The existing Electron development launcher is not a packaged
  application. Installer/signing/update behavior and binary requirements still
  need explicit scope.
- [ ] Choose a prerelease version and record the exact commit, following the
  [version and release conventions](../CONTRIBUTING.md#versions-and-releases).
- [ ] State the supported environment, prerequisites, setup steps, intended
  workflow and what testers should do if setup fails.
- [ ] List implemented features and known limitations verified for that build.
  The local source now supports caption SRT import/export and optional burned-in
  MP4 output (off by default), plus editable Text tracks. Verify these in the
  exact candidate build before claiming them. Auto-captions and the AI assistant
  are planned, not shipped; native acceptance for the recent caption/Text work
  remains pending.
- [ ] Describe it as an early, potentially unstable prototype. Recommend copies
  of important media and projects; do not promise safety, support response times
  or a delivery date for planned features.
- [x] Decide feedback destination and support expectations (owner confirmed
  2026-12-01): [GitHub Issues](https://github.com/tombeng027/video-editor-prototype/issues),
  volunteer/best-effort, without guaranteed response/fix times or implementation
  commitments. Public reporting safety and release disclosures remain required.

### Focused packaging assessment - 2026-12-01

The table below records the **pre-implementation** source assessment, not current
production-mode behavior. The subsequent local launch proof is recorded below.
No packager, downloadable artifact, security audit or clean-machine certification
was part of that assessment.

| Area | Current evidence | Production requirement |
|---|---|---|
| Client | [Desktop startup](../apps/desktop/src/main.ts) loads the development URL at port 5173; [Vite](../apps/client/vite.config.ts) configures that server. A client production build exists, but desktop does not load it. | Ship/load built client assets without a Vite server; preserve the development path separately. |
| Engine | [Engine launch](../apps/desktop/src/engineLaunch.ts) uses Electron's executable with `ELECTRON_RUN_AS_NODE`, `--import tsx` and the engine TypeScript source. [Desktop scripts](../apps/desktop/package.json) build main/preload only. | Produce a supported production engine entry and resolved workspace/runtime dependencies. Verify packaged process execution/lifecycle without system Node, pnpm, TypeScript loader or repository paths; do not assume packager/fuse defaults preserve the current launch mode. |
| Writable paths | [Engine configuration](../apps/engine/src/config.ts) defaults new projects relative to the source repository and diagnostics under the user's home. | Separate read-only packaged resources from writable project/user data. Define a usable production project location; do not save into installed/extracted resources. |
| Media tools | Engine configuration resolves FFmpeg/ffprobe from environment or PATH. | Choose and verify explicit tool discovery. Bundling exact reviewed binaries is preferable for nontechnical testers, but R3 review is required; requiring a separate installation remains a trade-off, not a decided fallback. |
| Origins and local state | [IPC trust](../apps/desktop/src/ipc.ts) and launch configuration assume a client origin; [manual reports](../apps/client/src/manualReports.ts) and [developer preference](../apps/client/src/useDeveloperTools.ts) use origin-bound storage. | Choose a stable production client origin and profile identity. An ephemeral UI port must not make reports/preferences appear lost each launch. File/custom-protocol loading needs deliberate IPC/CORS/media handling rather than assuming existing HTTP-origin checks suffice. Disclose or implement any development-to-release storage boundary. |

Selected first artifact: a Windows x64 extract-and-run ZIP, with user data kept in
a stable Windows profile rather than alongside the executable. This reduces
installer-specific scope, not runtime, signing/reputation, compliance or testing
obligations. It does not imply a fully portable user-data mode. The x64 target
still needs artifact/runtime verification; supported OS versions remain unverified.

Recommended implementation sequence:

1. **Production-launch proof:** choose the client-origin/loading approach,
   produce engine runtime output, resolve writable/resource paths and exercise
   the existing native bridge, authenticated engine and media loading without
   Vite or a TypeScript runtime loader. Keep development launch behavior intact.
2. **Artifact assembly:** choose the packaging tool/configuration and include
   only production runtime/assets, required notices and explicitly approved
   media binaries. No models, Python vision service or Ollama should be required
   for the manual-editing alpha. Verify that optional services do not block it.
3. **Isolated Windows setup:** extract/run away from the checkout with no
   Node/pnpm/Vite setup. Verify import/edit/save/reopen/export, tool discovery,
   native pickers, stable manual-report persistence across launches and engine/
   FFmpeg shutdown. Record actual Windows versions/architecture and outcomes.
4. **Release candidate gates:** checkpoint/review the validated source, select
   prerelease metadata and exact commit, finish applicable R1-R5/configuration/
   acceptance checks, then request explicit publication approval.

The production-launch proof and local-only Forge ZIP are implemented as described
below. Next bounded release work is the outstanding R3 source/notices review,
followed by representative Windows/artifact acceptance, not a public upload.
Approve significant additional runtime/packager choices before implementing;
ask separately before full suites, broad audits or CI monitoring. Existing local
polishing remains uncommitted and must be preserved/checkpointed deliberately.

### Local production-launch proof - 2026-12-01

Implemented `pnpm build:production` and `pnpm start:production`; the existing
development startup remains separate. Production loads built assets at
`ve-app://editor/` with explicit scheme/host IPC and navigation guards, and runs a
bundled ESM engine using Electron's own executable without `tsx` or source imports.
The stage contains no application `node_modules` tree; the current engine/runtime
dependencies are bundled using existing esbuild tooling.

The owner approved a stable `%APPDATA%\VideoEditorAlpha` profile, with engine data
under its `engine\` directory and new projects defaulting to Windows Documents >
Ube Studio > Projects (formerly Video Editor Projects). No automatic import of development reports, follow-ups,
recent projects or settings was added. Existing project folders remain openable
subject to their format compatibility. The absolute `VE_ALPHA_PROFILE_DIR`
override is available for contributor isolation, not a fully portable distribution
mode. [Run commands and storage details](./13-run-and-manual-testing.md#production-launch-proof-not-a-downloadable-release).

Focused desktop/Help tests, affected typechecks/lint and production build are
recorded in [system status](./16-review-plan-and-system-status.md).
The isolated Electron smoke verifies built UI outside the checkout, secure report
creation, authenticated CORS/API and missing-token rejection, preload/IPC
round trips with **stubbed** picker cancellation, synthetic import/video playback,
saved-project reopening, actual Chromium profile location and report
identity/preference persistence across restart after moving the staged app,
and idle owned-engine shutdown. Temporary fixtures/profiles are removed; the
running development editor is left alone.

This is not a distributable ZIP or clean-Windows certification. Electron is still
provided by local development tooling and FFmpeg/ffprobe by configuration/PATH.
The packager must ship real resources/engine outside any incompatible archive
layout and retain the runtime behavior required by `ELECTRON_RUN_AS_NODE`; do not
assume default fuses/archive settings work. Exact media binaries and rights/notices,
Windows/architecture support, native picker UI, export/cancel/active-job shutdown,
signing, release configuration review and R1-R5 gates remain to be verified for the
actual artifact. No packaging dependency was added and no artifact was published.

### Local Forge ZIP and media-tool candidate - 2026-12-01

The subsequent owner-approved slice adds Forge core/ZIP maker 8.0.1, an unpacked
compiled-only app stage and a Windows x64 local-preview archive plus checksum.
The installed Electron version is packaged; no runtime pnpm/Node setup is
intended. Production enforces bundled media-tool paths rather than inheriting
system FFmpeg overrides, while source-development behavior is retained.
There are no publishers or automatic updates configured.

The selected candidate is the versioned Gyan 9.0.2 essentials build, with provider
archive SHA-256 verification, per-executable hashes, captured version/configuration,
vendor GPLv3 license/README and upstream commit `946fcce07b`. Only ffmpeg/ffprobe
are included. The matching development-tool series avoids an unrelated media
upgrade here; it is not a claim that this is the latest or a security-cleared build.
Electron/Chromium and original-code license files and a visible local-preview
notice are retained. The complete corresponding source/build materials, external
library and JavaScript dependency notices, and distribution/patent review remain
**R3 blockers**. A vendor source link alone does not satisfy those obligations.

The actual ZIP is extracted outside the checkout and its packaged executable
passes a two-launch smoke with system tool paths removed and optional AI services
unavailable. Evidence covers built UI, authenticated API/CORS, token rejection,
manual report creation, synthetic import/video playback, API-driven edits,
verified H.264/AAC export, save/reopen and report identity after moving the entire
app, plus owned direct-child exit and idle engine-port closure. See the
[commands, artifact path and exact limits](./13-run-and-manual-testing.md#local-windows-x64-zip-not-approved-for-distribution).
No native-picker matrix, active-job shutdown, clean Windows VM, full suite/CI or
public distribution certification is implied. The artifact is unsigned and marked
**local preview - do not distribute**. No public prerelease version/tag was assigned.

### Owner feedback and bounded R3 inventory - 2026-12-01

The owner reports the five requested basic manual checks pass: native picker/
cancel flows, short video/audio edit/export comparison, close/reopen, export
cancellation and local report ID persistence. This is owner-reported acceptance,
not clean-machine, exhaustive native/accessibility or codec certification.
[Exact acceptance scope](./13-run-and-manual-testing.md#owner-manual-acceptance---2026-12-01).
The local package-validation host is Windows 11 Pro x64, OS 10.0.26300/build 26300;
no broader Windows support matrix is certified.

Ordinary feedback goes to
[GitHub Issues](https://github.com/tombeng027/video-editor-prototype/issues),
with manually reviewed/redacted reports and volunteer/best-effort support.
No guaranteed response time, fix deadline or implementation commitment is made.
The repository is public with Issues enabled; no automatic sending or email
destination was added. Public-report safety and private sensitive-report guidance
remain in [README](../README.md#feedback-and-support) and [Contributing](../CONTRIBUTING.md#reports-and-sponsorship).

The [third-party inventory](./22-third-party-inventory.md) identifies 47 embedded
engine package instances, five client dependency candidates and the shipped
runtime/media components. It records gaps rather than treating an installed
license declaration or vendor source URL as complete compliance. R3-A
(application notices/client trace), R3-B (CLI FFmpeg source/build materials),
R3-C (Electron runtime mapping/source obligations) and R3-D (applicable
distribution/legal questions) remain open. Next bounded work is notice/input
reconciliation and obtaining matching FFmpeg source/build materials, without
silently switching suppliers or making source-hosting commitments.

The tested ZIP was not rebuilt or changed by this documentation pass.
The [canonical packaged read-me](../apps/desktop/LOCAL-PREVIEW.txt) and source Help
instructions reflect the selected policy for a future build. No new public
release/version/tag, application retest or distribution approval is implied.

### Small-feature decisions after the path is established

The owner may propose small additions once the production path is understood.
This is not a blanket feature freeze or automatic approval. Evaluate each
candidate against the first alpha's editing/feedback goal, implementation and
validation cost, and impact on runtime dependencies, project compatibility,
packaging, privacy and distribution obligations. Prefer isolated improvements
with focused regressions; explicitly defer additions that substantially expand
the release boundary. Captions/AI expansion and cross-project tracking retain
their separately scoped plans rather than becoming packaging prerequisites.

## 2. Polish and verify the core workflow

Start with the [development session checklist](./20-development-session-checklist.md)
and use the [QA and fix readiness process](./17-qa-and-fix-readiness.md).
Record the build/commit, Windows environment, test media, result and remaining
limitations. Use synthetic media for fault tests and keep personal projects safe.

- [ ] Follow the proposed setup instructions on a clean Windows environment
  representative of the intended release; record missing prerequisites.
- [ ] Create a project, import supported media, edit, save, close, reopen and
  export an MP4; play the resulting file independently.
- [ ] Verify save/reopen, Undo/Redo, missing-media guidance and relevant error
  recovery. Check that failures do not falsely claim a successful save/export;
  document cases whose outcome cannot be confirmed.
- [ ] Compare preview and export for representative cuts, track/clip deletion,
  mute, volume, seek and overlapping audio. Check that removed or muted sound is
  absent at the relevant times and retained sound remains present.
- [ ] Exercise audio clips ending at the source boundary and deliberately
  extended looping background music. Verify that cut audio does not reappear,
  loops last only for the intended timeline range, and gaps remain silent.
  Recheck the previously reported demo-export spans if the media is available.
- [ ] Check the exported mix for unexpectedly low volume and audible clipping
  with representative voice and music. Record the test and results; summing
  full-level overlapping audio can clip.
- [ ] Check native dialogs, accessible keyboard/modal behavior and representative
  long-media use as appropriate for the release claims. Record failures and
  untested cases; do not infer desktop acceptance from automated tests.
- [ ] Review existing open/partial recovery, diagnostic and release issues,
  including K17, K24 and K26, against the proposed release scope. Decide which
  need fixes and which can be disclosed without unsafe or misleading behavior.
- [ ] Before release, request approval for the appropriate broader test/build/CI
  gate. Record exact results and skipped checks; passing focused tests alone is
  not release certification.

For any failure, capture a reproducible case and expected outcome, agree the
smallest fix and add a focused regression before widening the investigation.
Do not refactor working systems solely to satisfy speculative implementation
rules. Preview and export may use different machinery, but must consistently
interpret the relevant confirmed project state; an export already in progress
may use its fixed starting snapshot.

## 3. Publication and tester safety gates

- [ ] Review the applicable [R1-R5 requirements](./10-future-features.md#legal-and-publication-readiness-backlog)
  for the exact release and its distribution method. Before downloadable builds,
  inventory shipped components and notices, including the actual FFmpeg build,
  codecs and Electron/Chromium; resolve applicable distribution obligations.
  Model rights are a separate gate when models are integrated or distributed.
- [ ] Review the release configuration and local-service exposure, including
  development-only credentials and defaults, before shipping to other users.
  Scope and perform the appropriate hardening review; do not imply that an alpha
  label or functional tests establish security.
- [ ] Verify the installation, update and removal instructions for the chosen
  distribution, and state what happens to project files and generated data.
- [ ] Explain which data stays local, any actual network/download behavior and
  what is shared only when a tester chooses to send a report. Avoid absolute
  privacy guarantees.
- [ ] Choose a feedback channel, explain what information is requested and how
  it will be used or retained, and avoid requesting raw footage or project
  files by default. Ask for redacted errors or synthetic reproductions; paths,
  logs and screenshots can contain private information.
  Help > Report a problem supports local manual creation and reviewed copying.
  The selected destination is GitHub Issues; the app does not submit reports. Explain that
  testers must share explicitly and that clearing profile storage removes their
  saved manual reports; a remote tracking/sync service remains out of scope.
- [ ] Update the README, known limitations, in-app Help and release notes where
  affected. Publish only after the applicable gates are met, or explicitly
  hold the affected distribution until unresolved blockers are addressed.

## 4. Share and learn in public

- [ ] Publish a concise release announcement with a link to the build or source
  instructions, the tested platform, the main workflow and known limitations.
  Label planned features separately from available features.
- [ ] Make short YouTube demos or progress updates showing the actual build;
  disclose meaningful limitations and use appropriately licensed media.
  Follow the [demo and participation guidance](./14-content-and-marketing.md).
- [ ] Invite voluntary feedback with a specific question, such as what prevented
  someone from completing a short edit. Provide the feedback channel; do not
  assume a public post will yield testers or representative results.
- [ ] Triage reports by reproducibility, user impact and safety: prioritize
  possible project/data loss, incorrect exports and blocked core workflows.
  Distinguish confirmed defects from requests, and keep unresolved limitations
  visible. Seek permission before using anyone's report or media in a demo.

## 5. After the test release

Use feedback to confirm priorities rather than promising a fixed sequence.
The current candidates are:

1. **Captions:** make manual captions useful outside Preview, considering SRT
   export first, then a separately scoped auto-caption workflow with review,
   timing/staleness handling and model/privacy/license checks. See
   [Captions](./15-captions-concept.md).
2. **AI assistant:** start with a narrow, useful proposal that users can inspect
   and confirm; project changes should use existing validation and Undo/Redo.
   Assess model rights, local resource requirements and actual data flows before
   choosing or distributing a model. See [AI Assistant](./06-ai-assistant.md).

Other product integrations are outside this release plan and require separate
scope decisions; they are not prerequisites for a test release.
