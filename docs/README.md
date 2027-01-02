# Ube Studio documentation

[Run the source on Windows](../README.md#run-the-github-source-zip-on-windows) · [First edit](../README.md#make-your-first-edit) · [Release evidence](28-release-review.md)

The source preview supports multitrack editing, Motion Lab, Text and
subtitle workflows, MP4 and SRT export. Settings include appearance,
media import defaults, timeline behavior and developer tools.
M3 is in stabilization. AI assistance and jump-cut suggestions remain planned.

## Where to read and update

Start at the [current handoff](09-milestones.md#current-handoff). Read the
relevant owner below. When one decision affects several pages, record the
decision once and link to it. Update user instructions wherever the steps change.

| Question | Primary record | What belongs there |
| --- | --- | --- |
| How do I try it? | [Public README](../README.md) | Current capabilities, safe setup and first edit. Link detailed procedures. |
| How do we work? | [AGENTS](../AGENTS.md), [session checklist](20-development-session-checklist.md), [contribution workflow](../CONTRIBUTING.md) | Assistant boundaries, session steps and Git rules respectively. |
| What happens next? | [Milestones](09-milestones.md#current-handoff) | Current objective, approved scope, blockers and one next action. |
| What remains unresolved? | [Backlog](10-future-features.md) | Issue status, priority, acceptance and deferred ideas. Link [polish investigations](24-product-polish.md) and feature plans for detail. |
| Where does a rule live? | [Runtime architecture](ARCHITECTURE.md) and [system ownership](25-system-ownership.md#ownership-map) | Implemented boundaries and responsible components. Label proposed designs separately. |
| How do I verify a claim? | [Run guide](13-run-and-manual-testing.md) and [QA guidance](17-qa-and-fix-readiness.md) | Reproduction steps and expected results, with guidance for diagnosing failures. |
| What changed and why? | [Version log](23-patch-notes.md) and [project assessments](16-review-plan-and-system-status.md#current-development-status) | User-facing changes and dated engineering assessments respectively. |
| Can this build ship? | [Release plan](21-public-test-release-plan.md) and [release review](28-release-review.md) | The plan defines criteria. The review records evidence and decisions for a particular build. Link the [inventory](22-third-party-inventory.md) for distribution questions. |

**When sources disagree**, compare the same revision and launch mode.
Use observed behavior to describe what happens and approved criteria to
describe what should happen. Record the gap before deciding whether the
implementation or instructions need correction. Preserve dated observations.
A roadmap entry or a successful CI run alone cannot establish a shipped feature.

## Product summary

The Windows editor supports manual editing. Local AI guidance and a
user-confirmed jump-cut workflow are proposals. Mobile editing is deferred.

## Documents

| # | Document | Purpose |
|---|----------|---------|
| 1 | [Overview and Scope](./01-overview-and-scope.md) | Goals, non-goals, prototype scope, glossary |
| 2 | [Architecture](./02-architecture.md) | Components, stack, repo layout, communication |
| 3 | [Data Model](./03-data-model.md) | Project/timeline schema and time rules |
| 4 | [Commands, Undo and Persistence](./04-commands-and-persistence.md) | Command layer, undo/redo, save/open, relinking |
| 5 | [Preview and Export](./05-preview-and-export.md) | Playback clock, proxies, FFmpeg export |
| 6 | [AI Assistant](./06-ai-assistant.md) | Modes, action schema, validation, Ollama integration |
| 7 | [Jump-Cut Pipeline](./07-jump-cut-pipeline.md) | Vision-based candidate generation |
| 8 | [UI Design](./08-ui-design.md) | Layout, panes, states, interactions |
| 9 | [Milestones](./09-milestones.md) | Delivery plan and acceptance criteria |
| 10 | [Future Features](./10-future-features.md) | Backlog, including mobile and standalone editing |
| 11 | [Risks and Decisions](./11-risks-and-open-questions.md) | Known risks and the decisions made so far |
| 12 | [Testing and Settings](./12-testing-and-settings.md) | Test strategy, app settings, logging |
| 13 | [Running and Manual Testing](./13-run-and-manual-testing.md) | Launch steps, test media, manual test checklist |
| 14 | [Public Participation and Demo Guidance](./14-content-and-marketing.md) | Public purpose, participation, verified demo limits and disclosure checklist |
| 15 | [Text and captions](./15-captions-concept.md) | Text and subtitle delivery, styling scope, speaker grouping and deferred generation |
| 16 | [Review Plan and System Status](./16-review-plan-and-system-status.md) | Subsystem matrix, specialist review perspectives, evidence, findings and acceptance gates |
| 17 | [QA and Fix Readiness](./17-qa-and-fix-readiness.md) | QA issue assessment, engineering pre-fix review, reconciliation and post-fix acceptance |
| 18 | [Error Catalog and Recovery](./18-error-catalog-and-recovery.md) | User-facing error definitions, safe recovery and temporary unknown-error development inbox |
| 19 | [In-App Help](./19-in-app-help.md) | Offline About, task guides, feature status, animation catalog and searchable error help |
| 20 | [Development Session Checklist](./20-development-session-checklist.md) | Recurring start/change/validation/handoff duties, including documentation, Help, catalog and credit budget |
| 21 | [Public Test Release Plan](./21-public-test-release-plan.md) | Polish, release gates, voluntary feedback and build-in-public guidance |
| 22 | [Third-Party Inventory and Release Blockers](./22-third-party-inventory.md) | Exact local ZIP identity, runtime/package inventory, retained materials and outstanding R3 source/notice obligations |
| 23 | [Version log](./23-patch-notes.md) | Published releases, unreleased work and Git-backed development history |
| 24 | [Product Polish](24-product-polish.md) | Editor priorities and acceptance evidence |
| 25 | [System Ownership](25-system-ownership.md) | Shared behavior, responsibilities and boundaries |
| 26 | [Motion Lab](26-motion-lab.md) | Workspace review, editing roadmap, portable preset proposal and recovery tests |
| 27 | [Developer Tools](27-developer-tools.md) | Diagnostic session recorder plan, privacy boundaries and acceptance tests |
| 28 | [Release Review](28-release-review.md) | January 2027 evidence, checklist, scores and decisions |

## Key decisions at a glance

- **Desktop shell:** Electron hosting the React client and launching the engine. Native dialogs, engine lifecycle, production launch and a local-only Forge ZIP exist; public distribution remains gated. Path drag-and-drop is planned.
- **Client:** React + TypeScript + Vite, responsive-ready, so Tauri/Capacitor wrappers remain possible later.
- **Media handling:** imported media is referenced by path by default, with an optional per-import "copy into project" setting.
- **Planned AI model:** `qwen3:8b` via Ollama (thinking mode off), fallback `llama3.1:8b`; configurable.
- **Engine:** Node/TypeScript (Fastify) service owning files, FFmpeg, export and configured service checks.
- **Vision:** FastAPI health stub. CLIP-based analysis is planned.
- **Time:** integer frames with a rational frame rate, never floating-point seconds.
- **Edits:** every change is a typed command; AI proposals and confirmation are planned. The client sends each command batch to the engine, which applies it with the shared reducer and returns the new project.
- **Preview vs export:** supported originals or optimized previews for playback. FFmpeg uses originals for export.

## Source material

- [archive/INITIAL_PROMPT.md](./archive/INITIAL_PROMPT.md) - historical original prompt, not current requirements
- [archive/SYSTEM_SPEC.md](./archive/SYSTEM_SPEC.md) - historical original system spec; maintained docs supersede its milestone/feature claims
