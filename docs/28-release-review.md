# Ube Studio release review · January 2027

[Release gates](21-public-test-release-plan.md#january-2027-readiness-review) · [Milestones](09-milestones.md#current-handoff) · [Manual checks](13-run-and-manual-testing.md)

**December 31, 2026 · Pre-review.** Local candidate pending. Public distribution
on hold, including open R3 work. No candidate score yet. All dates use Singapore time.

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
| January 2 review | Pending full commit, working tree, PRs, CI runs, scope and reviewer |
| January 3 Windows candidate | Pending full commit, ZIP filename, SHA-256, build configuration, Windows version and test environment |

## Local candidate checklist

| ID | Evidence needed | Status |
| --- | --- | --- |
| L1 | Revision, local changes, PR/CI results, ownership, test gaps and deferred issues reconciled | Pending |
| L2 | Clean Windows launch from extracted package, bundled FFmpeg and ffprobe, close and relaunch | Pending |
| L3 | Create and reopen, import media, edit, undo/redo, save and reopen with edits intact | Pending |
| L4 | Missing media, backup recovery and actionable failure messages without lost edits | Pending |
| L5 | Playback across cuts, seek/replay and continuous audio, record any speed change | Pending |
| L6 | Motion Lab preset exchange and applied entrance/exit on a cropped clip through playback and export | Pending |
| L7 | Text and overlapping SRT import, timing, edits and reopen | Pending |
| L8 | Play exported MP4, check audio, burn-in on/off, combined and per-track SRT including subtitle-only output | Pending |
| L9 | Settings persistence, narrow layout, theme contrast and keyboard access | Pending |
| L10 | Help instructions match shipping controls, error recovery, offline guides and examples | Partial · D6 |
| L11 | Confirm inclusion or exclusion of all four improvements and verify release configuration | Pending |

## Public distribution checklist

Also record the local decision. A public decision requires a suitable tested build.
Use the [publication gates](21-public-test-release-plan.md#3-publication-and-tester-safety-gates)
and [R1–R5](10-future-features.md#legal-and-publication-readiness-backlog) for full criteria.

| ID | Evidence needed | Status |
| --- | --- | --- |
| P1 | R1–R2 review, branding consistency, logo and mascot provenance, permissions and name review | Pending |
| P2 | R3 exact shipped inventory, notices, matching sources, FFmpeg, codecs and Electron runtime obligations | Blocked · D4 |
| P3 | R4 model inclusion, download behavior and applicable permissions | Pending |
| P4 | R5 demo rights, local data, privacy, network behavior and voluntary support sharing | Pending |
| P5 | Release hardening, service exposure, credentials and developer defaults | Pending |
| P6 | Installation, updates, removal, data retention, recovery, tester guidance and known limitations | Pending |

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

For new entries include ID, date, reviewer, row, revision or package, method,
expected and observed behavior, redacted evidence link and any retest ID.

## Findings and scope decisions

| Finding | Owner to confirm | Next check |
| --- | --- | --- |
| D2 · Help accuracy | Editor maintainer | D6 addressed confirmed copy issues. Verify the six tabs and remaining instructions against the candidate using [Help acceptance](13-run-and-manual-testing.md#help-acceptance), including colored cues and Bounce. |
| D4 · Public distribution hold | Release owner | Resolve R3-A through R3-D and repeat the package inventory against the final checksum. |
| D5 · Known playback limitation | Tester | Replay the dense-cut project with continuous audio. Record timestamps and compare with exported audio if reproduced. |

On January 2 record **included and verified**, **development-only** or **deferred**
for each improvement, with evidence. Export, Settings and Help have local work
(D1–D3). Diagnostic Recorder has development-only event capture (D8–D11). None has a final disposition yet.

## Decision history

| Date | Build / reviewer | Local readiness and coverage | Public readiness and coverage | Decision, blockers and retests |
| --- | --- | --- | --- | --- |
| Jan 2 · planned | Pending | Unscored | Unscored | Review scope, findings and build eligibility |
| Jan 3 · target | Pending | Unscored | Unscored | Record actual candidate results and separate decisions |


## Shared toolkit candidates

Revisit after the January review. These are proposals for the existing workflow
and status templates, separate from the Ube Studio release gates.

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
