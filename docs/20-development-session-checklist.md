# Development Session Checklist

[Back to index](./README.md)

Use this reference at the start and end of every video-editor development session.
Check every category, but update only material affected by the work. "Reviewed,
no change needed" is valid; unnecessary rewrites and repeated full reviews are not.
This is a human/assistant workflow, not an automated enforcement mechanism.

Inspect -> Plan -> Implement -> Review diff -> Verify -> Handoff.
Check the [runtime invariants](./ARCHITECTURE.md) against affected code before
planning. Confirm changes to project formats, time math, playback coordination,
export architecture, dependencies or agreed scope before implementation.
Review the diff against those invariants before validation; update the summary
when an invariant changes.

Use the [documentation map](README.md#where-to-read-and-update) to route changes.
For milestone or release decisions, follow the [critical checkpoint review](16-review-plan-and-system-status.md#critical-checkpoint-review).
For a small fix, keep the review focused on the affected behavior.

## 1. Start the session

- [ ] Read this checklist and the relevant [milestone](./09-milestones.md).
  Consult the [system status](./16-review-plan-and-system-status.md) or
  [QA/fix readiness](./17-qa-and-fix-readiness.md) only for the affected area.
- [ ] Confirm the next bounded outcome, acceptance criteria and deferred work.
  Distinguish implemented features from planned work and manual acceptance.
- [ ] When planning, implementing or reviewing a feature, identify its relevant
  existing controls, preferences, Help, release gates and planned settings.
  Reuse and integrate relevant surfaces rather than adding a parallel control;
  flag missing integration, intentional exceptions or deferred work in the
  handoff. Keep this review focused on the changed feature.
- [ ] Inspect the video-editor worktree before editing. Preserve existing changes;
  do not clean, commit or modify other projects without agreement.
- [ ] For shared rules, trace two callers and one cancellation or failure to
  the [owner](25-system-ownership.md#ownership-map). Keep intentional differences
  explicit. Update affected rows if ownership changes. Skip a full audit.
- [ ] Consult the [contribution workflow](../CONTRIBUTING.md#contribution-workflow)
  for our own work as well as external contributions. Confirm the current branch,
  baseline and related issue or agreed scope. Use a short-lived work branch for
  new work; do not switch branches over existing changes without first agreeing
  how to preserve them.
- [ ] Apply the owner's credit budget: focused searches and affected checks first.
  Ask before full test suites, CI monitoring, subagents or broad investigations.
  Reuse recent evidence; do not repeat a full review just to resume work.
- [ ] At the next development pass, enable **Show developer tools** in Help >
  Errors & troubleshooting, then load **Developer diagnostics and follow-ups**
  via Developer tools > Follow-ups in the editor status bar. Review pending local tasks, prioritize relevant/repeated causes,
  and agree scope before investigating unrelated records. A failed inbox load is
  not an empty inbox. Honor an explicit owner deferral in the milestone priorities:
  preserve recording/records, address active blockers and defer the dedicated review.
  Use the follow-up and retained occurrence IDs in investigation/PR references;
  a shared group ID or app version alone is not proof of a shared cause or fix.

## 2. Implement and maintain the related surfaces

- [ ] Before expanding a performance investigation, restate the reported
  symptom and user impact. Compare a relevant baseline on the same edit,
  separate preview from export and define a short acceptance check.
  If the original workflow passes and no confirmed correctness defect
  remains in scope, document secondary observations and stop. Keep
  independently confirmed defects visible.

- [ ] For performance-sensitive work, apply the [performance principle](ARCHITECTURE.md#performance-principle).
  Identify the benefit on capable hardware, the user-controlled fallback,
  and which limits protect correctness. At handoff record measured gains,
  costs and untested configurations alongside the affected checks.
- [ ] Apply the [defect and hardware classification](ARCHITECTURE.md#distinguishing-defects-from-hardware-limits)
  to each performance failure. Record the raw default result, expected
  behavior, controlled comparison and remaining uncertainty. Keep fallback
  and calibrated results separate. Missing telemetry, invalid controls
  and untested cases cannot count as passes.
- [ ] Before promotion, require a failing-case regression and a passing
  unaffected control for correctness fixes. Check that the test detects a
  known failure. Report continuity, synchronization and transport response
  independently. Do not average away a failure at a cut or restart, widen
  a tolerance to pass a run, or close an unresolved failure with a setting.

| Review every session | Update when affected | Source of truth |
|---|---|---|
| Plan and status | Record delivered work, remaining limitations and acceptance state; do not mark a whole milestone complete based on one slice | [Milestones](./09-milestones.md); [system status](./16-review-plan-and-system-status.md) for affected findings |
| Technical documentation | Reflect changed schemas, commands, persistence, UI or media behavior in the relevant existing document; add a new document only for a distinct reference | [Documentation index](./README.md) |
| Settings and feature integration | Check affected controls against existing preferences, visibility and behavior gates, state/persistence, Help and release availability; distinguish planned settings from implemented ones | [Help behavior](./19-in-app-help.md), [preview performance profile proposal](./05-preview-and-export.md#proposed-preview-performance-profiles) |
| In-app Help | Verify affected labels, save actions, failure paths and build limits in How to use and Current features when user-visible behavior changes; keep About/version information truthful | [helpContent.ts](../apps/client/src/helpContent.ts), [Help behavior](./19-in-app-help.md) |
| Error definitions and recovery | Review new/changed failure paths, readable cause/impact/action, stage/outcome/operation matching and safe buttons | [Executable catalog](../packages/schema/src/errorCatalog.ts), [catalog reference](./18-error-catalog-and-recovery.md) |
| Animation catalog | When presets change, maintain stable IDs/versions, descriptions/defaults, shared preview/export behavior, saved-project compatibility and Help's live catalog | [Shared animation catalog](../packages/schema/src/animations.ts), [timing contract](./05-preview-and-export.md#entranceexit-animation-catalog) |
| Unknown-error tasks | Investigate with evidence, add precise definitions and regressions, verify recovery, then resolve only the matching fingerprint | [Unknown-error lifecycle](./18-error-catalog-and-recovery.md#unknown-error-inbox-and-development-tasks) |
| Manual testing | Add reproducible steps and expected results for changed behavior; state what still needs desktop acceptance | [Run and manual guide](./13-run-and-manual-testing.md) |
| Workflow itself | Add a genuinely recurring maintenance obligation here when discovered; do not copy feature-specific task lists into this checklist | This document |

Important invariants:

- The local **Show developer tools** preference controls visibility of the
  editor's developer diagnostics and development experiments. Hiding those
  controls does not disable enabled experiments; experiments reset on reload
  and remain unavailable in release builds. Integrate affected new developer
  controls with the appropriate existing gate rather than assuming a panel is
  gated merely because it is development-only.
- Preview performance profiles and machine-based recommendations are proposed,
  not implemented. Consider relevant new preview optimizations in that design;
  do not expose unvalidated experiments or imply settings exist already.
- Help's error tab reads the executable catalog. Update that shared definition and
  its documentation/tests rather than creating a separate list of error messages.
- Do not add a generic catalog entry solely to suppress unknown-error records.
  Unknown envelopes are not diagnoses; retain the temporary investigation task.
- Never erase tasks merely because a definition now exists. Add an exact entry to
  `VERIFIED_ERROR_RESOLUTIONS` only after investigation, a regression and verification.
  The existing inbox then removes matching verified/catalogued records.
- Never put raw error messages, file paths, tokens, private footage or project
  contents into the unknown inbox or shared reports. Keep raw diagnostic details
  local and share only redacted evidence.
- A timeout is not proof of failure. Preserve receipt checks, project ownership,
  duplicate guards and explicit review; clearer wording must not weaken safety.
- No documentation or Help content change is required when the category is
  genuinely unaffected, but record that it was reviewed in the session handoff.

## 3. Validate proportionately

- [ ] Add/update focused regressions for changed behavior, including the relevant
  failure/recovery path. Use isolated synthetic projects, never user work for faults.
- [ ] When controls or settings change, cover their affected integration: existing
  preference and visibility gates, behavior while hidden, persistence/reset and
  release availability as applicable. Record any remaining manual acceptance.
- [ ] For tests protecting a critical workflow, name the failure each test
  must catch. Verify the intended failure on the original defect or with
  an isolated negative control. Remove the fault and rerun the clean case.
  Preserve assertions when updating mocks and check the real caller contract.
- [ ] For asynchronous work, wait for observable events or drive the scheduler.
  Check both the blocked state and eventual outcome, including cancellation
  where relevant. Await rejection assertions. For playback, verify progress
  after a boundary as well as arrival. Keep simulated and real-media evidence
  separate. Confirm CI discovers the tests and distinguish passing checks
  from checks required by repository rules.
- [ ] Run the smallest related test selection, affected typechecks/lint and build
  when applicable. Documentation-only changes need no application build or tests
  unless a documentation-specific check covers them.
- [ ] Separate passing automation from manual acceptance. Report failed checks,
  skipped cases and untested behavior honestly; do not claim full-suite success.
- [ ] After several feature changes since the last full gate, propose running the
  full JavaScript gate at handoff; run it only with owner approval.
- [ ] If engine/desktop runtime changed, explain the relaunch requirement.
  Relaunch only when requested, using the owned-process launcher in the
  [run guide](./13-run-and-manual-testing.md); verify responsiveness.
- [ ] Provide short user test steps with expected results. Do not ask the owner to
  force crashes, revoke permissions or kill processes on a real project.

## 4. Close the session

- [ ] Review the affected diff and ensure no unrelated changes were introduced.
  Preserve earlier work and clean up only temporary files/processes created for
  this task. Leave the app running if the owner requested it for testing.
- [ ] Confirm the documentation, Help, catalog, follow-up tasks and manual-guide
  categories above are updated or explicitly not applicable.
- [ ] Prepare the [pull-request handoff](../CONTRIBUTING.md#contribution-workflow):
  scope, related issue, validation results, manual acceptance and remaining limits.
  State the branch and whether the work is local, committed, pushed or merged.
  Follow the same review expectations for maintainer and external work; obtaining
  repository access is not permission to bypass review.
- [ ] At a user-visible milestone, review the [version log](23-patch-notes.md)
  and record the version decision in the handoff, including a reason if unchanged.
- [ ] If a release is in scope, consult the
  [version conventions](../CONTRIBUTING.md#versions-and-releases) and
  [public test release plan](./21-public-test-release-plan.md). Confirm version
  metadata, project-schema compatibility, exact release commit and applicable
  gates before requesting approval to tag or publish. Routine edits do not
  require a version bump.
- [ ] Summarize delivered behavior, exact focused evidence, known limitations,
  outstanding manual acceptance, relaunch status and the next planned slice.
- [ ] Do not commit, publish, clear unresolved tasks or run broader checks without
  the required owner approval.

Use this compact handoff format in chat; do not create a new tracking document
for every session:

```text
Delivered:
Branch / issue / publication state:
Docs / Help / catalog: updated or reviewed-no-change, with reason
Unknown-error follow-ups: reviewed / resolved fingerprints / deferred / not loaded
Checks: passed, failed, skipped or not run
Manual acceptance and relaunch:
Known limitations and next step:
```
