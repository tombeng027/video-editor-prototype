# Video Editor Prototype - Documentation Index

Status: **Draft v0.1** (prototype scope). This file is the entry point that links all documentation.

Current implementation: M1-M2 capabilities and Windows launcher stabilization, with M3 timeline usability in progress (multi-track editing, Properties, animations, zoom, split audio); M4-M6 remain planned. Settings currently contains import and timeline-follow defaults and developer-tools visibility; the product summary also describes planned AI, settings and UI features. For current evidence and review gates, start with [Review Plan and System Status](./16-review-plan-and-system-status.md).

Start development sessions at the [current M3 handoff and checklist](./09-milestones.md#current-handoff).
Compare future progress with the [December 24 project health snapshot](./16-review-plan-and-system-status.md#project-health-snapshot--2026-12-24).
Older checkpoints retain evidence for their dates. The
[product polish backlog](./24-product-polish.md) tracks findings and acceptance checks.

Start with the [runtime architecture and strict rules](./ARCHITECTURE.md).
Use the [system ownership audit and roadmap](25-system-ownership.md) when changing behavior shared by several features.
For every development session, use the [Development Session Checklist](./20-development-session-checklist.md): budget, scope, documentation, Help, error definitions, follow-ups, validation and handoff.

For issues, pull requests, branches and release versioning, see the
[contribution workflow](../CONTRIBUTING.md).

## Product summary

A Windows-first video editor with a planned local LLM assistant (Ollama). The assistant is conversational and suggestive by default, and can run a small set of confirmed "quick actions". The first quick action is the **jump-cut sequence**: given a time range and an action description, find the matching half-second moments and assemble them into a candidate sequence.

The prototype targets **PC first**. Mobile and standalone on-device editing are future upgrades, and the architecture avoids decisions that would block them.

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
| 15 | [Text and captions](./15-captions-concept.md) | Current editing and export, unified workspace plan, speaker-aware import feasibility and deferred generation |
| 16 | [Review Plan and System Status](./16-review-plan-and-system-status.md) | Subsystem matrix, specialist review perspectives, evidence, findings and acceptance gates |
| 17 | [QA and Fix Readiness](./17-qa-and-fix-readiness.md) | QA issue assessment, engineering pre-fix review, reconciliation and post-fix acceptance |
| 18 | [Error Catalog and Recovery](./18-error-catalog-and-recovery.md) | User-facing error definitions, safe recovery and temporary unknown-error development inbox |
| 19 | [In-App Help](./19-in-app-help.md) | Offline About, task guides, feature status, animation catalog and searchable error help |
| 20 | [Development Session Checklist](./20-development-session-checklist.md) | Recurring start/change/validation/handoff duties, including documentation, Help, catalog and credit budget |
| 21 | [Public Test Release Plan](./21-public-test-release-plan.md) | Polish, release gates, voluntary feedback and build-in-public guidance |
| 22 | [Third-Party Inventory and Release Blockers](./22-third-party-inventory.md) | Exact local ZIP identity, runtime/package inventory, retained materials and outstanding R3 source/notice obligations |
| 23 | [Patch Notes](./23-patch-notes.md) | Unreleased local change summary with evidence and reference links |
| 24 | [Product Polish](24-product-polish.md) | Editor priorities and acceptance evidence |
| 25 | [System Ownership](25-system-ownership.md) | Shared behavior, responsibilities and boundaries |
| 26 | [Motion Lab](26-motion-lab.md) | Workspace review, editing roadmap, portable preset proposal and recovery tests |
| 27 | [Developer Tools](27-developer-tools.md) | Diagnostic session recorder plan, privacy boundaries and acceptance tests |
| 28 | [Release Review](28-release-review.md) | January 2027 evidence, checklist, scores and decisions |

## Key decisions at a glance

- **Desktop shell:** Electron hosting the React client and launching the engine. Native dialogs, engine lifecycle, production launch and a local-only Forge ZIP exist; public distribution remains gated. Path drag-and-drop is planned.
- **Client:** React + TypeScript + Vite, responsive-ready, so Tauri/Capacitor wrappers remain possible later.
- **Media handling:** imported media is referenced by path by default, with an optional per-import "copy into project" setting.
- **AI model:** `qwen3:8b` via Ollama (thinking mode off), fallback `llama3.1:8b`; configurable.
- **Engine:** Node/TypeScript (Fastify) service owning files, FFmpeg, export and the Ollama proxy.
- **Vision:** Python (FastAPI) service with OpenCV and CLIP, called only by the engine.
- **Time:** integer frames with a rational frame rate, never floating-point seconds.
- **Edits:** every change is a typed command; AI proposes, the user confirms. The client sends each command batch to the engine, which applies it with the shared reducer and returns the new project.
- **Preview vs export:** proxy-based HTML video preview; FFmpeg for final export.

## Source material

- [archive/INITIAL_PROMPT.md](./archive/INITIAL_PROMPT.md) - historical original prompt, not current requirements
- [archive/SYSTEM_SPEC.md](./archive/SYSTEM_SPEC.md) - historical original system spec; maintained docs supersede its milestone/feature claims
