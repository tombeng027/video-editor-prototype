# Video editor development

Start with the [runtime architecture](docs/ARCHITECTURE.md) and use the
[session checklist](docs/20-development-session-checklist.md) at start and
handoff. Follow the [contribution workflow](CONTRIBUTING.md#contribution-workflow).
On resumption, check the top of [Milestones](docs/09-milestones.md) for the
active work and approval state. Read only the references relevant to the task.

Apply the [performance principle](docs/ARCHITECTURE.md#performance-principle)
when planning and reviewing changes. Design for the best sustainable editing
experience on capable hardware. Provide user-controlled ways to scale down
while preserving timing, edit precision, project integrity and export quality.

When behavior crosses features, consult the affected [system ownership](docs/25-system-ownership.md#ownership-map)
row. Reuse the authoritative rule, keep feature-specific constraints local and
preserve engine validation. Check another caller and one failure path.

Inspect -> Plan -> Implement -> Review diff -> Verify -> Handoff.
For reviews and proposals, stop before implementation unless approved.
Confirm scope before changing saved formats, time math, playback coordination,
export architecture or dependencies. Follow the checklist's credit and approval
limits. Treat source as evidence of current behavior, not proof of intended UX;
flag discrepancies rather than silently changing behavior to match prose.
