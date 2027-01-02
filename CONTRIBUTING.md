# Contributing

This is an independently maintained, AI-assisted Windows-first prototype. Bug reports, reproducible test cases, documentation improvements and bounded code contributions are welcome. Read the [scope](./docs/01-overview-and-scope.md), [backlog](./docs/10-future-features.md) and [QA/fix workflow](./docs/17-qa-and-fix-readiness.md) first.

## Contribution workflow

1. **Find or discuss the work.** Check existing issues and the backlog first.
   For a bug report, include the app version or commit, Windows version, steps,
   expected and actual behavior, and relevant redacted errors. For substantial
   fixes, features, dependencies, models, project-format changes or packaging,
   discuss the scope and acceptance criteria with the maintainer before starting.
   Approval to investigate is not a promise that a contribution will be merged.
2. **Prepare a branch.** Start from an up-to-date `main`. Contributors without
   write access can fork the repository and create a branch in their fork;
   contributors with access can use a branch in this repository. Name it for the
   work, for example `fix/export-audio` or `feature/caption-export`.
3. **Make a focused change.** Follow the setup and testing instructions in the
   [run guide](./docs/13-run-and-manual-testing.md). For fixes, use the
   [QA/fix workflow](./docs/17-qa-and-fix-readiness.md) to establish the
   behavior and evidence. Add relevant regression tests and update affected
   documentation and in-app Help. Do not mix unrelated work into the change.
4. **Validate and open a pull request.** Target `main`, link any related issue,
   describe the problem and change, and list the tests run, results, skipped
   checks, manual verification and remaining limitations. Include screenshots
   for relevant UI changes only when they contain no private information.
   GitHub Actions runs on pull requests; check its results and explain failures.
5. **Review and merge.** The maintainer reviews scope, behavior, rights,
   validation and feedback before deciding whether to merge. Address review
   comments or discuss alternatives; a passing CI run does not replace review
   or manual acceptance. After merge, the contributor can remove their own
   completed branch.

`main` is the shared development baseline, not a guarantee that every commit
is a tested release. Keep it usable and use short-lived work branches; there is
no permanent `develop` branch. Pull requests are the normal path for
contributions, including when a contributor has direct write access. Branch
protection and required checks are not assumed to be configured: this document
describes the workflow, not an automated enforcement guarantee.

Source development and production/alpha mode deliberately use separate local
profiles. Contributors normally use the source-development launcher; use the
[production-proof commands](./docs/13-run-and-manual-testing.md#production-launch-proof-not-a-downloadable-release)
when working on release startup. Reports, follow-ups, recent projects and
preferences are not automatically transferred between modes. Project folders
remain independent of those profiles; respect format compatibility and test on copies.
The [Forge ZIP workflow](./docs/13-run-and-manual-testing.md#local-windows-x64-zip-not-approved-for-distribution)
packages only the compiled stage, with pinned media-tool inputs and no publishers.
Do not upload local-preview artifacts: passing its smoke check does not satisfy
the release/compliance gates or authorize publication.

## Versions and releases

- At each user-visible milestone, update [Unreleased](docs/23-patch-notes.md#unreleased)
  with the change, compatibility impact and evidence. At the checkpoint,
  record whether it warrants a minor, patch or prerelease increment, or
  explain why the version stays unchanged. Use commits to identify daily builds.
- When publishing, move the shipped changes under the actual tag and date.
  Leave deferred changes in Unreleased. Keep the historical commit links.

- Use `0.x.y` for early development. As a project convention, increment the
  minor version for a new feature or compatibility-changing milestone and the
  patch version for compatible fixes. Before 1.0, compatibility can change;
  describe breaking changes explicitly rather than promising stable APIs.
- Identify prereleases with a suffix, for example `0.2.0-alpha.1`, followed
  by `0.2.0-alpha.2`. The example is not an assigned release version or date.
  The maintainer chooses the version for each release.
- For an approved release, ensure the relevant app/package version metadata
  matches the intended build, tag the exact release commit as `v<version>`,
  and publish release notes with features, limitations, compatibility, setup
  and validation evidence. Version fields in this monorepo do not automatically
  synchronize merely because this policy exists.
- The app release version and saved-project schema version are separate.
  Project-format changes require their own migration and compatibility review;
  increasing the app version does not migrate project files.
- A Git tag or passing CI does not authorize distribution. Complete the
  applicable [public test release gates](./docs/21-public-test-release-plan.md)
  before publishing downloadable builds or other release artifacts.

## Rights and provenance

Unless explicitly stated otherwise, contributions intentionally submitted for inclusion are under Apache-2.0, as described in section 5 of [LICENSE](./LICENSE). Contributors retain ownership of their contributions; submission is not an assignment of copyright. No separate contributor license agreement is currently required.

Only submit material you have the right to contribute, including any necessary employer/client permission. Identify third-party material, its source and license, and preserve required notices. Disclose material AI assistance and verify the resulting code's behavior and provenance; generated output is not proof of correctness or permission. Do not submit proprietary code, unlicensed assets, credentials, personal data or private footage.

If a contribution is offered on different terms, state that explicitly before submission and obtain maintainer agreement before inclusion.

## Scope and validation

Use the [Development Session Checklist](./docs/20-development-session-checklist.md) at session start and before handoff. Review related documentation, in-app Help, error catalog coverage and temporary unknown-error tasks; update affected surfaces or explicitly note when no change is needed.

Discuss significant features, dependencies, model integrations, saved-schema changes and packaging work before implementing them. Commercial potential or sponsorship does not automatically expand the roadmap. Prioritize reliable workflows, useful QA evidence and maintainable contributions over feature volume.

Keep changes focused, include regressions for behavior changes and update related documentation. Follow the existing validation commands in the [run guide](./docs/13-run-and-manual-testing.md). State what was tested and what remains unverified; use isolated fixtures rather than user projects. Maintainer review and acceptance are required; no response, merge or delivery deadline is guaranteed.

## Reports and sponsorship

Report ordinary bugs through
[GitHub Issues](https://github.com/tombeng027/video-editor-prototype/issues).
Include app version/build (or say unknown), Windows version, reproduction steps,
expected and actual behavior. A saved Help report is local only; review/redact
it, then manually copy it into an issue. No automatic sending is implemented.
Support is volunteer and best-effort: no guaranteed response time, fix deadline
or commitment to implement requests.

Use synthetic examples and redact tokens, usernames, paths and personal information from reports and logs. Do not publish sensitive reports in public issues.

For a suspected security issue, do not post exploit details or sensitive data
publicly. Use GitHub's private vulnerability reporting if available; otherwise
contact the maintainer to arrange a private reporting channel.

Sponsorship supports maintenance, testing, documentation and development. Unless separately agreed in writing, it does not purchase ownership, exclusivity, priority, support commitments or guaranteed feature delivery.
