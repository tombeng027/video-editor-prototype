# 10. Future Features

[Back to index](./README.md)

This document tracks current prototype issues as well as deferred features. Future features below are not implemented unless explicitly marked.

## FFmpeg strategy after release readiness

**Owner priority · January 2, 2027.** Make the long-term FFmpeg plan the
first engineering topic after release readiness. Start with a decision
record. No supplier, encoder, dependency or packaging change is approved here.
Current [distribution blockers](22-third-party-inventory.md) still apply
before publishing binaries. Do not wait for public distribution to begin
planning once the release-readiness work concludes.

Compare the existing pinned supplier, a controlled reproducible build from
retained sources, and a separately installed tool pair. Treat Electron's
`ffmpeg.dll` independently. Evaluate setup, offline operation, matching
sources and notices, update ownership, security maintenance and rollback.
Measure import, proxy and export on the same fixtures, including crop,
animation, subtitle delivery and continuous audio under dense cuts.
Compare capable hardware acceleration with a supported software path.
Preserve frame timing, audio continuity and output fidelity. Do not assume
a CLI change fixes live preview. Record the preferred option, cost, strongest
objection, migration risks and evidence that would change the decision.

## Deferred ? configurable trim gestures

Wait for key mapping in Settings before considering optional Shift+drag for
start trim and Alt+drag for end trim. Keep plain dragging available for moves.
If revisited, check shortcut conflicts, remapping and Help across zoom levels.
No modifier trim shortcuts are active.

## Deferred — independent video and SRT choices for every Text track

December 31, 2026. Outside the January 3 candidate scope. Keep the current
workflow simple. Visible Text titles render in MP4, subtitle tracks use
Burn in captions and per-track burn choices, and SRT selection is independent.

Revisit only if editor feedback shows a need to exclude visible titles
from a particular video export without changing timeline visibility.
The proposal would give every Text track separate video and SRT controls.
Review styling, timing and saved-project compatibility before implementation.

## Brief preview speedups

Deferred December 27 after a [partial listening pass](24-product-polish.md#audio-across-cuts-manual-acceptance).
Continuous audio can sound briefly faster near visual cuts. Conservative
preparation helped. The cause remains unknown. Resume investigation when
users or testers identify a repeatable passage or a pattern across projects.
Useful details include the timecode, whether replay reproduces it, preview
mode, hardware and whether the exported file sounds the same. Treat any
confirmed export defect separately.

## Known limitations backlog

Found during foundation and later slices. Review their acceptance gates before expanding or distributing the prototype.

| # | Limitation | Plan |
|---|---|---|
| L1 | ~~Engine cleanup on a force-killed shell~~ | **Resolved in M2 Slice A:** stdin-close watchdog (`ENGINE_EXIT_WHEN_PARENT_GONE`), verified by force-killing the shell on Windows |
| L2 | Source development uses Vite; production launch and the local Windows ZIP load built assets | Public distribution remains blocked by the [release gates](./22-third-party-inventory.md) |
| L3 | No native file dialogs or drag-and-drop paths | Folder picker (Slice A) and media picker (Slice B) done; drag-and-drop paths still to do |
| L4 | Engine falls back to the token `dev-token` if `ENGINE_TOKEN` is unset | Refuse the default outside dev mode |
| L5 | `/health` spawns FFmpeg on every call | Cache the probe result for a short TTL |
| L6 | React component coverage exists for editing/history, captions, canvas, properties, preview and recovery, but is not full native Electron end-to-end coverage | Preserve focused regressions; add native lifecycle/picker and accessibility acceptance for release claims |
| L7 | No Host-header validation (DNS-rebinding hardening) | Optional; the token already blocks this |
| L8 | Large filter graphs now use a temporary file. Repeated FFmpeg inputs and paths can still exceed the argument budget (`TOO_MANY_CUTS`). | Measure remaining input growth against representative projects before changing the render strategy. |

## Legal and publication readiness backlog

These R entries track publication/integration prerequisites, not demonstrated runtime defects; they do not change the K/L issue counts. Reassess them in every full review and whenever a trigger below is reached. The [Review status](./16-review-plan-and-system-status.md#legal-and-publication-gate-status) records the current stage and proceed/hold decision. This is risk tracking, not legal clearance.

| ID | Requirement | Trigger / acceptance gate | Current status |
|---|---|---|---|
| R1 | Choose a license for original code and documentation and establish contribution terms | Before describing the repo as licensed open source, encouraging reuse, or accepting external contributions: owner approves the license; add its unmodified standard text with appropriate notices, document scope/exclusions and align applicable manifest metadata. Confirm contribution rights. | Verified 2026-10-12: Apache-2.0 standard text, scope/notice, JS/Python metadata and contribution terms published through `8866a97`; copyright template fields replaced with `Copyright 2026 tombeng027` in focused commit `5c6e852`, pushed to main. Earlier live recognition confirmed. Recheck provenance on each contribution; binary/model gates are separate. |
| R2 | Independent branding and accurate public claims | Before new promotion, demos or sponsor pitches: verify About/README/marketing against implemented features, distinguish planned AI and avoid implied affiliation with third-party brands. | Corrected source wording published through `8866a97`; live About and remote synchronization rechecked on 2026-10-12 at 12:34 review. Target claims and historical archives are labelled; minor remaining status/estimate wording corrected in the review follow-up. Check each new demo/pitch. Not trademark/legal clearance. |
| R3 | Third-party software and binary compliance | Before any downloadable build, including alpha/beta: inventory exact shipped dependencies/binaries, retain applicable licenses/notices and meet source-availability obligations. Inspect Electron/Chromium notices and the exact FFmpeg build/codecs; evaluate codec-patent/distribution questions for intended markets. | Open, before distribution. The [bounded inventory](./22-third-party-inventory.md) identifies the reviewed local ZIP, pinned Gyan 9.0.2 GPLv3 executables, 47 embedded engine package instances, client candidates and retained materials. R3-A app notices/client tracing, R3-B matching CLI source/build materials, R3-C Electron/runtime mapping (including separate ffmpeg.dll) and R3-D distribution/legal questions remain open. Local packaging, owner acceptance and smoke success are not clearance; do not upload/distribute the preview. |
| R4 | Exact AI model/artifact rights and conditions | Before integrating, automatically downloading or redistributing models: record source/version, license, required attribution/use conditions and evaluation limits. Runtime licenses do not cover every model. | Open, before M4-M6 integration; planned Qwen3, Llama 3.1 and CLIP artifacts are not cleared. |
| R5 | Demo/support media rights and privacy boundaries | Before publishing demos or collecting support data: verify footage/music permissions and applicable personal-data basis; redact paths/tokens/personal information, disclose collection/retention and describe local-processing/network limits accurately. | Open, before demos/support collection; no blanket privacy or media-rights clearance. |

Owner confirmed on 2026-10-12 that the original project/specs/prompts are their own, without proprietary or employer/client material. This is a provenance declaration, not exhaustive verification of generated code or third-party rights. For a Philippine maintainer, adding an open-source license ordinarily does not require filing an application; copyright registration, trademarks and third-party permissions are separate matters. Obtain qualified counsel when a material rights or distribution question cannot be resolved from the applicable terms.

## Known issues

Current defects and reliability gaps, including significant data/job risks as well as smaller usability problems. Priorities and acceptance gates below determine fix order; not every issue is a cheap cleanup.

Before fixing a listed issue, use [QA and Fix Readiness](./17-qa-and-fix-readiness.md) to verify the diagnosis, agree measurable acceptance conditions and reconcile them with the engineering plan. Keep issue IDs and status authoritative here; that reference does not introduce a second backlog.

| # | Issue | Impact | Plan | Status |
|---|---|---|---|---|
| K1 | An engine started from a shell whose PATH predates the FFmpeg install reports FFmpeg as unavailable. | Dev only; a fresh shell or the Electron app is fine. | Show a "restart your terminal or set `FFMPEG_PATH`" hint in diagnostics when FFmpeg is missing. | Open |
| K2 | The "Frame rate" select and the "use first video's frame rate" checkbox shared a label. | Accessibility and testing. | Reworded the checkbox label. | Fixed |
| K3 | The native folder and media pickers were only checked through the bridge, not by clicking them. | Low. | Check manually once; add an IPC test seam if it breaks. | Open |
| K4 | Real-FFmpeg tests are skipped when FFmpeg is not on PATH, so a stale shell reports green with fewer tests run. | Hidden loss of coverage. | CI installs FFmpeg (confirmed: CI run 4 passed with the install step). Tests now print a skip warning locally and fail in CI if FFmpeg is missing. | Fixed |
| K5 | A stale engine from an earlier session can keep port 7878, so a new engine fails with `EADDRINUSE` while the old one answers requests. | Confusing dev failures; wasted time during the Slice B live test. | Print the port owner hint on `EADDRINUSE`; consider a random free port when launched by Electron (already the case) and a clear message in dev. | Open |
| K6 | The proxy can be one frame shorter than the asset's computed duration (179 vs 180 frames). | The preview could show a frozen or black last frame. | Preview clamps to the proxy's real duration; verified live. | Fixed |
| K7 | Media is not verified when a project opens, so a moved or deleted source file is only discovered when it is used. | A missing file would break preview and export with an unclear error. | On open, check each asset path and flag missing ones as "offline" in the assets pane; export refuses with a clear list. | Fixed in Slice C: the engine reports offline assets (/project/media-status); the client flags them in the assets pane and timeline, blocks Add to timeline, and export refuses with the file names |
| K8 | In copy mode the file is copied before the command batch is committed; if the batch fails, an orphan copy stays in `media/`. | Wasted disk only. | Track newly owned copies and delete only those on rejected/failed commit; surface deletion failure. | Fixed locally: rollback and cleanup-failure regressions; committed copies and existing files are preserved |
| K9 | A proxy that finishes after its asset was removed fails `SetAssetProxy` with `NOT_FOUND` and shows as failed. | Harmless noise. | Treat `NOT_FOUND` as "cancelled". | Open |
| K10 | Saved-project compatibility needs explicit migrations and unsupported-version protection. | Newer saves must not silently corrupt or downgrade older work. | Maintain versioned loading, backup preservation and migration regressions for every future schema change. | Initial path implemented: schema v2 adds captions; v1 loads migrate in memory, opening alone does not rewrite files, and unsupported versions are rejected. Current JS gate passes; not a guarantee of arbitrary future compatibility |
| K11 | The `S` and Delete shortcuts were ignored while a toolbar button had focus (for example right after clicking Split or Play). | Shortcuts seemed to stop working until the user clicked elsewhere. | Only Space is left to a focused button; covered by unit tests (`shortcuts.test.ts`). Found in the pre-Slice C review. | Fixed |
| K12 | Rapid edits must not submit conflicting batches from stale client state. | Incorrect command/history adoption or spurious rejection. | Preserve synchronous pending-attempt guards and engine-confirmed history; separately design queued editing only if required. | Current editor permits one unresolved edit at a time and blocks further mutations until confirmation/reconciliation. Undo/Redo is implemented and component regressions pass; this is guarded editing, not a queued-intent implementation |
| K13 | Every confirmed command batch rewrites `project.json` and preserves a validated backup. | High-frequency draft updates should not become excessive disk writes. | Keep interaction drafts local and commit completed gestures; measure before adding engine debounce or changing save guarantees. | Gesture/property drafts and completed-gesture commits are implemented. Engine persistence remains per batch; representative long-project performance is not certified |
| K14 | The top bar shows a fixed "Autosaved" label; a failed save only appears as a message in the timeline toolbar. | A save failure is easy to miss. | Real save status in the top bar (saving, saved, failed) with the export UI work. | Fixed in Slice C (saving, autosaved, save failed) |
| K15 | Quick-start shutdown selected all Electron processes and fixed-port owners; startup accepted any listener and continued after timeout. | Could stop unrelated apps or report readiness incorrectly. | Per-project PID/creation-time ownership including descendant creation checks, graceful desktop close, resilient cleanup with exit waits, client/window readiness, duplicate refusal and reverse-order startup rollback; integration tests and Windows CI. | Fixed locally and verified in hosted Windows CI after K34 setup correction; optional real owned-Ollama test remains pending |
| K16 | Export start reserves the job only after asynchronous validation; cancellation during output verification can still finalize the file; reset during preflight does not stop job start. | Concurrent jobs, obsolete-project jobs or unexpected successful output after cancel. | Reserve before validation, bind generation, check cancellation through finalization and settle child/file cleanup before forgetting jobs. | Fixed locally: concurrent/preflight/probe/finalization/shutdown regressions; cancelled work cannot publish success; cleanup failures are coded |
| K17 | Modal input containment and guarded export start. | Background edits or dismissal can hide an active operation. | Preserve shared modal, shortcut gates, focus containment/restoration and guarded start. | On 2026-12-01 the owner reports idle Export Tab containment and Escape dismissal work, superseding the earlier failure for those checks. Broader Create/Shift+Tab/focus restoration/background input/running-export native acceptance remains separate; component regressions are not blanket native proof |
| K18 | Export polling/cancellation and default-folder lookup failures are silently ignored. | Stuck progress or unexplained missing default location. | Explicit errors and retry states. | Verified locally: coded poll/cancel failures, explicit status retry, non-overlapping polling, obsolete-response/unmount guards, guarded cancel/cleanup acknowledgement and 15-second recovery deadlines. Default-folder warnings were already fixed. Later correlated export-start recovery is recorded under partial K24 |
| K19 | Client blocks export for any offline asset; engine only blocks assets used by the render plan. | Unused missing media prevents an otherwise valid export. | Share the used-asset rule. | Verified locally: shared render-plan IDs, used/unused/audio-only/hidden/gap policy regressions; engine file preflight retained |
| K20 | Test cleanup could read a user's newer launch state; failed shutdown could lose child ownership, and launcher errors lacked a recovery catalog. | Unexpected session shutdown, stranded children, difficult troubleshooting. | Block normal launches during tests; cleanup captured test identities only; persist descendant identities before stop; coded local diagnostic logs and recovery guide. Command-name FFmpeg inference and malformed state validation fixed too. | Fixed locally and verified in hosted Windows CI after K34 setup correction; optional real owned-Ollama verification pending |
| K21 | Logs can grow beyond a storage target, and the editor has no storage-warning UI. | Disk pressure may go unnoticed between launcher operations. | Session logs, conservative retention and terminal warnings first; then periodic in-app warnings with usage/configuration and Open logs / Preview cleanup / Retry controls. | Launcher retention/terminal warnings and bounded engine structured logs are implemented and tested locally; in-app storage monitoring and cleanup/recovery controls remain pending |
| K22 | Import captures the starting folder/project before asynchronous probing/copying, but commits against whichever project is open later; concurrent imports each capture a stale duplicate set. | Switching from A to B can insert A's media into B; simultaneous imports can register duplicate content and copy-target selection can race. | Bind import, commit and proxy callbacks to project opening generation; serialize imports and allocate copy targets exclusively. | Fixed locally: switch/close/same-folder reopen, queued commit, duplicate/collision and stale-proxy regressions; PROJECT_CHANGED returns HTTP 409 |
| K23 | Saved-project parsing checks shapes, not relational timeline invariants. | A structurally valid file with missing asset references, reversed ranges, duplicate IDs/orders or overlaps can open and break editing/rendering. | Shared project-invariant validation on load/save and atomic command batches. | Fixed locally: invalid relationship/range/ID/order/overlap/track/transform/link fixtures rejected; validated backup fallback and unchanged-state/write tests pass |
| K24 | Failure-edge coverage remains incomplete across editor API calls and media/proxy refresh/reconciliation; operation recovery is in-memory and cannot establish outcomes after engine restart or record eviction. | An operational failure may be hard to distinguish from an empty result or stale state; an unresolved mutation must not be blindly retried. | Keep typed results and bounded request deadlines consistent across API calls; exercise timeout, transport, malformed-response and stale-snapshot failures through UI recovery paths. Preserve conservative operation recovery when authoritative status is unavailable. | Partial/local: all 16 client API wrappers have focused transport, non-JSON HTTP, invalid-success, 15-second timeout/abort, and stalled-body coverage. UI tests cover retry/reconciliation, stale media snapshots, stale recent/default-folder responses after engine configuration changes, import/command status retry after transient status-read failures without resubmitting, and a delayed refresh across same-project close/reopen. Command- and import-operation responses are now correlated to their requested attempt; mismatched receipts remain unconfirmed and cannot unlock or apply another operation's result. A typed/cleared location is not overwritten by a delayed default. Picker rejection/late-selection guards, media-status identity/revision guards, proxy reconciliation, preview retry and K32 clip-boundary handling are separately verified. Proxy completion reconciliation is deduplicated per completion cycle and can run again after a non-done transition; a focused hook regression covers re-queue. Proxy-triggered and import-reconciliation project refreshes now preserve newer confirmed edits and expose an explicit retry path; focused Editor and AssetsPane regressions cover these cases. Owner reported normal import and Refresh status working in the relaunched dev app (2026-12-02). Remaining: broader media/API edge review and failure-path/platform acceptance; engine operation records are bounded and non-durable. |
| K25 | Export output name is unique only to the second. | Rapid successive exports can reuse the final/partial path; replacement or rename failure is platform-dependent. | UUID job/output identity and exclusive hard-link publication on the same volume. | Fixed locally: same-clock exports remain distinct and an occupied output is never replaced; unsupported hard-link filesystems fail explicitly |
| K26 | Expected-domain failures are not consistently surfaced/correlated, and safe redaction/capture guarantees do not cover every existing log and response path. | User-correctable failures may lack actionable codes; diagnostic output may expose details outside the new structured engine records. | Define coded outcomes for expected failures where recovery needs them; verify UI correlation and privacy boundaries separately for structured diagnostics, responses and legacy/component logs. | Partial/local: unexpected route and selected project/background/import/export failures use coded responses or status with server diagnostic IDs; structured engine JSONL/stderr records use allowlisted metadata and bounded retention. UI consumers retain validated IDs, and health recovery details display inline. Relink-triggered media-reconciliation failures now keep the committed command result successful, return a `PROJECT_PREPARATION_FAILED` warning and preserve its diagnostic ID through operation status; focused engine/client tests cover this path. Synthetic preview-job regressions confirm malformed actions return safe `INVALID_REQUEST`/400 responses and stale project requests return safe `PROJECT_CHANGED`/409 responses; missing or non-file referenced sources and injected `EACCES`/`EPERM`/`ENOTDIR` failures return safe `PROBE_FAILED`/422 responses; videos without usable frame-rate data return an actionable `UNSUPPORTED`/422 response. Unexpected preview-source I/O failures now return a correlated `ENGINE_UNEXPECTED_ERROR` ID in the response, structured stderr record and JSONL while excluding private path/message/token values. Failed proxy status now uses a generic message, keeping raw runner/cleanup details out of the preview badge; focused regressions cover runner and cancellation-cleanup failures. Launcher `errors.jsonl` error and warning records now keep stable codes with generic messages and warning severity; fatal locations retain only the script filename and line number when available, while interactive stderr may still contain local details. The Windows launcher captures component output without redaction; Electron client-resource failure logs retain only an allowlisted error class and I/O code, while other component output remains unsanitized. Preview request/source validation cases do not expose private request/path details or start proxy work. Diagnostic sink initialization and append failures have focused stderr/privacy tests. Other expected-domain coverage and broad redaction/capture guarantees remain open; see the K26 acceptance gate in the run guide. |
| K27 | Recent-project bookkeeping can fail after create/open changes the session; saving a backup-recovered project copies corrupt main data over the usable backup before replacement succeeds. | UI can report failure while the engine switched projects; failed recovery-save can lose the only valid backup. Backup-only projects are disabled in recent list despite being openable by folder. | Separate bookkeeping warnings from core outcome, preserve validated backup through replacement and align recent availability with recovery. | Fixed locally: nonfatal API/editor warnings, backup-only availability, damaged-index preservation, injected write/replace failures and retry tests; power-loss/multi-engine guarantees not claimed |
| K28 | Layout limits are per pane, not constrained by window width/height. | Maximum saved pane sizes can exceed the minimum desktop window, leaving no useful preview or pushing content offscreen. | Viewport-aware clamping/rebalance and minimum/default-window manual/component tests. | P3, source-confirmed geometry; visual verification pending |
| K29 | Retention reports warnings but exits successfully after partial cleanup; usage stays pre-deletion on failure, metadata writes are non-atomic, and file handles are released before deletion. | Automation/UI cannot reliably distinguish completed cleanup from partial work; a later deletion failure can leave metadata-less logs protected indefinitely. The lock check is not a lifetime guarantee. | Explicit partial/failed result and exit semantics, accurate remeasurement, metadata-last deletion/atomic writes and failure-injection tests; retain conservative active-writer guards. | Fixed locally: completed/partial/failed results and CLI exit codes; actual post-cleanup accounting; atomic close metadata; metadata-last deletion while holding delete-compatible file handles; lock, failure, retry and CLI regressions. Hosted verification remains pending |
| K30 | New-project Cancel and form controls remain enabled during create; completion still calls onCreated after the dialog closes. Native folder-picker waits also leave navigation available. | A user can cancel, open another project or start another create, then a late result opens the earlier project unexpectedly; cancellation did not cancel its filesystem effects. | User chose locked creation until response: disabled form/Cancel, visible non-cancellable state, synchronous duplicate/navigation guards, picker error recovery and shared modal focus policy. | Verified locally and in hosted JS CI run 38203819548: deferred success/failure/picker/navigation tests and warnings preserved; browser acceptance remains earlier local evidence. Request timeout/ambiguous transport recovery remains under K24 |
| K31 | Matching the first imported video's frame rate requires no existing assets, including audio. | Importing audio first leaves the default fps when the first video arrives despite the checked option. | Adopt the first video only while the timeline is empty; plan against authoritative state inside the commit queue. | Fixed locally alongside import serialization: audio-first, mixed, concurrent and reopened imports; nonempty timeline preserves fps |
| K32 | Preview boundary and source-continuity correctness, including dedicated audio rows. | Trimmed-out frames/audio or missed short repeated ranges can disagree with the intended edit. | Track source mapping/continuity, inclusive video/proxy bounds and forced seeks across dedicated-audio discontinuities; preserve contiguous splits. | Prior video boundary/hold component and decoded-colour acceptance remains dated. Dedicated-audio correction on 2026-12-01: short forward/backward cut regressions failed before the fix and pass afterward; contiguous split preserved. The owner reports audio joins, mute/delete/Undo and short export comparison work; not all-media/rates/platform certification |
| K33 | Proxy unit tests use shared fixed temp names; real import/export suites leave mkdtemp media/project directories behind. | Tests can overwrite/delete a same-named unrelated temp file, interfere across runs and accumulate storage outside log retention. | Unique owned roots, teardown after writer settlement and explicit fixture-removal assertions. | Fixed locally: pass/failure/cancel coverage and existing-file sentinels; no sweep of prior temp folders |
| K34 | Clean dependency installation does not provision Electron 44's executable; Windows CI stops at DEPENDENCIES_MISSING, while an already-provisioned local machine passes. | New developers and hosted launcher checks cannot start the desktop; the old recovery hint only repeats pnpm install. | Explicit desktop setup script and Windows CI installer step; name the missing dependency and its recovery command; include child diagnostics in unexpected test exits. | Verified locally and in hosted CI run 38198160629: clean-install reproduction, explicit installer/repeat invocation and launcher/retention regressions passed. QA severity High; P2; clean-setup/hosted gate passed |

Review priorities and evidence are maintained in [Review Plan and System Status](./16-review-plan-and-system-status.md). Fixed-local statuses describe maintained regression evidence, not hosted CI or released changes.

## Triage

Tiers follow common QA terms. Tier 1 blocks forward work, Tier 2 must be done before the milestone that depends on it, Tier 3 is scheduled cleanup, Tier 4 is fix-if-cheap or accept.

| Tier | Meaning | Items |
|---|---|---|
| Tier 1: Blocker | Project/job and persistence acceptance gates | K22/K16 and K23/K27 fixed locally; no new P1 demonstrated in latest review |
| Tier 2: Major | Fix or explicitly assess before the dependent slice/release | Remaining K17 native modal paths and K24/K26 recovery/diagnostics |
| Tier 3: Moderate | Schedule with the relevant surface | K1, K5, K28, L4, L5, L8; K12/K13 representative rapid-edit and long-project acceptance |
| Tier 4: Minor | Fix if cheap, or accept explicitly for the prototype | K3, K9, L3 (drag-and-drop), L6 (add UI coverage with stabilization), L7 (dedicated hardening review before broader distribution) |
| Deferred | Not a scheduled commitment | L2 (packaging when feedback requires installable builds) |
| Resolved / implemented locally | Maintained evidence, not blanket release acceptance; see each row's limits | K2, K4, K6, K7, K8, K10, K11, K14, K15, K16, K18, K19, K20, K22, K23, K25, K27, K29, K30, K31, K32, K33, K34, L1 |

Current baseline (2026-12-01): `22d388d`, with local documentation and dedicated-audio
polishing on `fix/audio-preview-continuity`. The restart gate passed 795 JS tests,
typecheck, lint and client build before this correction; focused post-fix evidence
is recorded in the [latest review snapshot](./16-review-plan-and-system-status.md).
Remote/hosted status was not refreshed. M2 capabilities and substantial M3 editing
exist, but native acceptance, remaining K24/K26 gaps and distribution gates are
not closed. K21 in-app storage controls remain pending; K1 is mitigated by launcher
PATH refresh, with manual-launch diagnostics still open. Follow the
[public test release plan](./21-public-test-release-plan.md) rather than treating
earlier stabilization publication records as current release approval.
## Platform
- **Mobile as remote editor:** the client connects to a PC engine over LAN with token auth, using a stacked responsive layout and touch interactions.
- **Standalone on-device editing:** run `timeline-core` on-device with a native media backend; consider a Capacitor or Tauri wrapper. The pure command layer and shared schema are designed for this.
- Cloud sync and project sharing.
- Collaboration.

## Playback preferences

Planned for Settings > Playback. No settings implementation approved.
Follow the [performance principle](ARCHITECTURE.md#performance-principle)
and [local settings conventions](12-testing-and-settings.md#app-settings).
Start with automatic operation. Keep advanced choices optional and expose
only controls with a measurable effect and a clear way to reset them.

| Candidate | Proposed default | What to verify before implementation |
| --- | --- | --- |
| Performance | Automatic | Compare High Performance, Balanced and Efficiency for responsiveness, fidelity and resource use. |
| Audio latency | Automatic | Compare Low Latency, Balanced and Stable for response time and dropouts. Confirm which requests the device honors. |
| Preview resolution | Full | Test Half and Quarter for reduced rendering cost. Keep proxy generation and export resolution independent. |
| Output compensation | Automatic | Defer manual calibration until a controlled device comparison isolates a repeatable hardware delay and application timing passes independently. Explain the sign, support reset and keep any adjustment local to that device. |
| Playback diagnostics | Off | Reuse existing diagnostic controls where possible. Keep overlays out of exports. |

Resolve interactions between presets and individual overrides before UI
work. Show users the effective choice and any fallback. Verify local
persistence, failed writes, reset and output-device changes. Switching
preferences must preserve paused frames, edits, undo history and exported
timing. Review impact separately before implementation.

## Editing
- [Unified Text and subtitle organization](./15-captions-concept.md) starts with local SRT label analysis and non-destructive import planning. Future speech recognition and speaker diarization should use the same review and mapping workflow.
- Text and titles
- Transitions, effects and filters
- Keyframes, speed changes, reverse
- Audio waveforms, volume, fades, beat sync
- Multiple export presets and hardware encoding
- Proxy management and storage cleanup
- Project templates

### Portable animation presets

See the [Motion Lab roadmap](26-motion-lab.md#delivery-order) for scope
and the [portable preset proposal](26-motion-lab.md#portable-preset-proposal)
for the v1 format, import review, export safeguards and recovery tests.

- Treat rendered overlays and third-party templates as separate proposals.
  A rendered overlay cannot apply region effects to arbitrary footage.
  [Lottie](https://lottie.github.io/lottie-spec/latest/single-page/) describes
  vector animation. [OpenTimelineIO](https://opentimelineio.readthedocs.io/en/latest/tutorials/otio-timeline-structure.html)
  leaves effect behavior to applications. Assess actual sample files and
  unsupported behavior before promising compatibility.

### Custom animation editor

Owner idea recorded 2026-11-05: eventually let users create and reuse their own
entrance/exit animations in the growing animation catalog. A preview-only prototype
now divides a selected video or image still, or a built-in sample, into a whole,
two halves or four quarters, with independent built-in entrance/exit choices per
region. The selected clip is rendered alone with its saved edits over black at the
playhead, or its start when the playhead is outside it; other layers and audio are
excluded. Its three-second preview uses fixed half-second effects; regions can move
across the viewport. Named designs can be saved, reopened, renamed and deleted in
the local engine data, separate from project files; no clip media is saved. The
development and production profiles can have different libraries, and clearing
engine data removes the designs. The creator itself does not play source video.
Properties can apply a snapshot of a saved design to a clip for layered moving
preview and export; edits to the library do not change applied snapshots. Arbitrary
keyframes remain unimplemented and are not part of the approved ten built-in starter presets in the
[animation plan](./09-milestones.md#animation-catalog---approved-starter-scope).

An opt-in source-development experiment previews the selected clip still on a
transparency checkerboard before dividing the canvas. It is visible only with
developer tools enabled, resets when the creator closes, and does not change
projects or saved designs. The checkerboard is not another track; moving source
video, changing zoom over time, real multi-track compositing and export are not
tested by that still-frame experiment. A separate opt-in, source-development-only
editor preview can temporarily show a saved design on one visual clip over real
tracks; it is not applied to the project or exported. Each entrance/exit uses
one-sixth of the current clip duration, and normal clip animation is replaced in
that preview only. It uses a reduced-resolution canvas and may be slower or less
frame-accurate; other playback experiments are disabled while active. This
experiment is distinct from the persistent custom-animation controls and export.

The versioned `animation-library.json` contains at most 200 named designs and no
media or project data. Writes use a revision check, atomic replacement and an
OS-managed SQLite coordination lock when available. New-format abandoned locks are
reclaimed only when their owner process is confirmed gone; old or unreadable locks
cannot be safely identified and still require support. Node runtimes without
`node:sqlite` can still save, but cannot reclaim locks automatically. The runtime
may emit Node's experimental SQLite warning, and the library filesystem must support
hard links; unsupported filesystems report an error rather than use an unsafe lock.
If an update is unconfirmed, reload to
reconcile it without discarding the draft. If another instance changed the same
design, review both versions before replacing it or save a separate copy. Invalid
or unreadable data is not replaced with an empty library.

Before scheduling, design the editable properties/keyframe model, easing, duration
rules, applied-preset behavior, portability and sharing, version
compatibility, validation and preview/export parity. Decide whether sharing/import
belongs in that release rather than assuming it. Prefer validated declarative
animation data, not executable user scripts. Current planning only reserves stable
preset IDs and behavior versions; it does not commit to a custom-editor architecture.

### Multiple zooms per clip (implemented locally)

Multi-zoom ranges replace the single two-point zoom. Each clip owns ordered,
non-overlapping ranges with connected scales, one of four easing modes and an
uncropped-source focus point. Gaps hold the preceding range's ending scale/focus;
before the first range, its start scale and centered focus are used. Focus panning
is relative to the saved Appearance position, and focus may target an area outside
the current crop.

The UI adds a range at the playhead (fitting an available gap), supports selecting
and dragging range markers on the timeline, and lets the user pick focus in
Preview. Split, trim and speed preserve motion; Preview and export share the same
scale/focus evaluation. Before the first range, its start scale and centered focus
are used. Schema version 7 migrates a version-6 zoom in memory to a single
Smoothstep range with centered focus. The owner reports the feature looks good
and has been tested enough for the current pass; detailed checklist edge cases
remain unconfirmed. See [manual acceptance](./13-run-and-manual-testing.md#zoom-range-acceptance).

### Crossfades (deferred)

Owner decision (2026-11-05): keep animations strictly per clip. When a clip ends
with an exit animation, the next clip plays its own entrance as configured, or just
appears. Overlapping neighboring clips (crossfades/transitions) is a much-later
optional idea; it would need overlap, source-handle and duration rules first.

### Canvas free resize and crop (backlog)

Owner decision (2026-11-05): canvas editing ships with move, proportional resize,
snapping and layer order. Stretching a picture without keeping its proportions
remains backlog; crop is now implemented locally as described below. Free resize
still needs separately designed saved X/Y scale data and matching export behavior.

#### Crop plan (2026-11-10)

Crop comes first; free resize stays deferred. The owner approved the interaction
choices below on 2026-11-10. Slices (a)-(c), the data/command foundation,
preview/canvas geometry and export, are implemented locally. Slices (d)-(e) now
add controls, Help and manual checks; desktop crop acceptance is pending.

- **Data:** optional visual-only `crop` on a clip: `{ left, top, right, bottom }`
  as fractions of the source picture (0..0.9 each; `left + right` and `top + bottom`
  each below 0.95, retaining more than 5% of each source dimension). Absent means no crop,
  so older projects need no migration. Audio rows reject it. Invalid values return
  `INVALID_CROP`, now included in the shared error catalog and Help's live list.
- **Order of operations (owner-corrected):** fit the original source and trim
  edges in place without automatic enlargement/recentering, then apply the saved
  transform and animation/zoom around the unchanged source center. Preview,
  `clipCanvasRect` and export share the trimmed bounds and source-pixel rounding.
- **Preview:** an overflow-hidden wrapper shows only the cropped region of the media.
- **Export:** RGBA exact-pixel crop restored onto a transparent original-sized
  footprint before the existing scale: offsets and retained
  sizes are floored to whole source pixels, with at least one retained pixel per
  dimension. Preview/shared geometry use the same source window. A real-FFmpeg
  pixel check verifies placement, removed content, motion and fit.
- **Editing:** `SetClipCrop`, with one Undo step per completed drag.
  Properties has four percent fields plus Apply, Reset and Cancel draft. The canvas has a Crop mode (a
  button toggle, to keep it separate from move/resize) with edge and corner handles.
  The right-click menu also has a Crop section for entering/exiting Crop mode and
  choosing Free-form or Aspect-locked. These are shared controls for the same mode,
  not separate settings. Aspect-locked uses the project canvas width/height ratio;
  numeric fields and handles must both obey the selected mode. Crop edits pause
  playback first, like other canvas edits. Snapping must not break the locked ratio.
  Active Crop mode excludes move/resize, Appearance and Fit; crop only trims
  source edges. Right-click menus escape canvas clipping and stay within the viewport.
- **Out of scope:** rotation, non-proportional resize, animated or keyframed crop,
  and shaped masks.
- **Slices:** (a) schema, command, error code and tests; (b) preview and canvas
  geometry; (c) export and pixel check; (d) Properties and canvas handles; (e) Help,
  docs and manual checklist.
- **Slice (a), implemented locally:** optional `ClipCropSchema`, `SetClipCrop`
  and inverse, visual-track/lock validation, persistence and regression coverage.
  Slices (b)-(c) now propagate crop through every render segment, clip the preview
  media, update canvas bounds/resize snapping and render matching FFmpeg output.
  Controls are now implemented locally; manual UI acceptance remains pending. See the
  [rendering contract](./05-preview-and-export.md#saved-crop-rendering-2026-11-10-local).
- **Canvas aspect controls (owner-approved 2026-11-10, implemented locally):**
  Preview has 16:9, 9:16, 1:1 and 4:3 presets. These change the saved project canvas
  and export shape through `SetProjectCanvas`, not just the preview display.
  Existing clips keep their edits and refit; playback pauses and normal autosave
  and Undo/Redo apply. Presets retain the current long edge where possible,
  rounding down to even exact-ratio dimensions (tiny canvases use the minimum
  even ratio unit). The selected dimensions are displayed. Custom existing sizes
  remain readable and Undo restores them exactly. Aspect-locked crop uses the
  current project ratio on each crop edit.

## AI
- Additional quick actions: silence removal, auto-captions (see [Captions Concept](./15-captions-concept.md)), highlight reels, filler cut, rhythmic or beat-aligned assembly
- Multi-step edit plans with review
- Natural language timeline commands (split, trim, append)
- Model selection and benchmarking per task
- Stronger action detection (video models, optical flow, pose, or object tracking) beyond frame-level CLIP

## Rendering
- GPU (CUDA) acceleration for the vision service, with VRAM coordination against Ollama
- Overlay compositing, static transform rendering and crop are implemented, with canvas editing in Preview; next rotation/free resize ([backlog](#canvas-free-resize-and-crop-backlog)), blend modes and keyframed position/scale/opacity
- Option to switch an asset between reference and copy-into-project modes
- WebGL or GPU preview and compositing
- Real-time effects

## Extensibility
- Plugin system for quick actions
- Packaging and installers (including FFmpeg licensing review before distribution)

## Cross-project error tracking and synchronization (deferred)

Owner proposal, 2026-12-01: investigate a separate shared reference for locally
captured reports across projects. Options include an existing tracker/service
or a separately developed application. No destination, architecture or automatic
sync is selected; this is not part of video-editor release polishing.

The editor remains local-first. Its [current reporting workflow](./18-error-catalog-and-recovery.md#current-local-to-maintainer-workflow)
uses deliberate manual sharing and supplied local IDs. A future integration
would need explicit consent/data boundaries, external-to-local ID mapping,
cross-installation identity/deduplication, offline retries and honest status
reconciliation. Never equate one generic error group with one diagnosed bug,
or a remotely closed ticket with proof that every local occurrence is fixed.
Do not build accounts, a remote backend or synchronization in the local-report slice.

## Actionable known-error Help (planned)

Use reproducible cases and later user feedback to improve explanations that
currently restate constraints without a practical next step. Existing known
errors may need better guidance even though they do not generate automatic
unknown-error follow-ups. See the [reported track-order example](./18-error-catalog-and-recovery.md#actionable-known-error-guidance-planned-improvement).

Prefer focused changes for confirmed confusing/high-impact cases over a broad
catalog rewrite. Explain supported actions and unavailable capabilities; do not
invent a cause such as clip overlap from the error code alone. This is separate
from the deferred cross-project tracker and is not implemented by these notes.
