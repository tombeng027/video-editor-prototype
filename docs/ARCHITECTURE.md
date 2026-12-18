# Runtime architecture

See the [ownership map](25-system-ownership.md#ownership-map) for the current
callers, boundaries and proposed maintenance work.

## Directory map

- [apps/desktop](../apps/desktop): Electron shell, native dialogs, engine lifecycle and packaging.
- [apps/client](../apps/client): React editor, playback, preview, local preferences and history.
- [apps/engine](../apps/engine): Fastify API, project files, media jobs, export and local animation library.
- [apps/vision](../apps/vision): Python health stub, no vision analysis.
- [packages/schema](../packages/schema): Zod contracts, migration, geometry and animation math.
- [packages/timeline-core](../packages/timeline-core): pure commands, inverses, time conversion and render planning.
- [scripts](../scripts): Windows launcher and checks. [docs](./README.md): detailed references.

## State flow

**Timeline.** The client previews drafts locally and sends command batches over HTTP.
[ProjectSession](../apps/engine/src/session.ts) owns one open project, serializes
mutations, applies the reducer and writes before adopting the updated project.
The client receives confirmed state and inverses. Undo/Redo is session-local.
The [live API](../packages/schema/src/dialogueStorage.ts) accepts v8 single-lane
and v9 native snapshots. ProjectStore migrates v1-8 in memory and saves v9.
It projects v9 to v8 only when lossless. Native snapshots preserve rows through
session edits and recovery. CaptionWorkspace supports selection and wording for native
rows. Native Dialogue timing edits, SRT actions and export remain gated.

The internal [SRT transaction](15-captions-concept.md#reviewed-import-transaction)
uses one session-bound command for a reviewed change. ProjectSession resolves
the handle before the stateless reducer, verifies the saved base and adopts
the new state only after a successful write. Desktop Import stays single-lane.

**Playback.** [PlayheadClock](../apps/client/src/clock.ts) advances fractional
project frames from elapsed time on animation ticks. Preview resolves layers,
transforms, animations, Text and captions. Native Dialogue preview measures
default-style wrapped boxes in project pixels and indexes stack changes by
frame boundary outside clock ticks. Browser players follow the clock
using originals or prepared sources; synchronization is approximate.

**Export.** The engine builds a [render plan](../packages/timeline-core/src/renderPlan.ts)
from confirmed state, not preview pixels. Visual boundaries split the composition.
FFmpeg composites originals, mixes linked and dedicated audio, renders visible
Text and optional captions, then converts output size/rate. The engine probes
the partial output before exclusive publication. Audio-only timelines export
over black when at least one unmuted audio track contains a clip.

The editor reviews single-lane MP4 settings through the
[export routes](../apps/engine/src/exportRoutes.ts). ProjectSession queues
review and job reservation behind pending edits. Consume the single-use
review against the same confirmed project and settings before the exporter
reserves work. Media I/O runs outside the edit queue. Older direct API
starts remain supported. Advanced projects still cannot start an export.

The [subtitle output plan](15-captions-concept.md#delivery-choices-and-output-review)
derives video and subtitle selections from one snapshot. Its internal SRT
writer produces combined or per-track text in memory. File publication and
the live media render plan remain separate. Internal static Dialogue delivery
uses project dimensions and selected cues from that snapshot. Preview and
delivery share default geometry, stacking and exclusive frame boundaries.
Only Preview reads the playback clock. The delivery preflight requires
measured boxes and cannot publish files or launch a renderer. The internal
engine measurement contract validates batches against a copied video plan.
The isolated browser adapter shares Preview's DOM measurement helpers.
Engine tests use simulated workers. A [separate smoke launcher](13-run-and-manual-testing.md#isolated-dialogue-measurement)
connects a dedicated engine child to an isolated Electron page for one
delivery. Its disposable preload measures captions and transfers one
padded RGBA image at a time to the child for synthetic FFmpeg checks.
Shadow padding affects the
pixel budget and composition origin only. The live launcher and exporter
do not use this channel.

## Strict rules

- Keep reducers I/O-free. Treat projects and render inputs as immutable;
  visual layers retain references.
- Keep drafts out of persistence, history and export. Advance history only
  with confirmed inverses. Reconcile ambiguous outcomes before retrying.
- Use [rational conversions](../packages/timeline-core/src/time.ts). Clip
  boundaries are half-open project frames; video uses native asset frames,
  audio assets use milliseconds and image default lengths use project frames.
  Floor the playhead for frame selection, not accumulated playback position.
- Fit the original source before cropping. Preserve the original center anchor
  and normalize placement to the project canvas.
- Preserve clip-local animation offsets across segment cuts. Applied regional
  designs are snapshots, not live library links.
- Each clip owns its zoom ranges. A split rebases independent snapshots to
  preserve motion. Moving, copying, deleting or editing one clip must not
  rewrite another clip's zoom settings. Timing outside 0–100% is valid after
  a split. Derive display labels without clamping the saved range.
- Keep buffering holds and startup barriers as separate participant-owned sets,
  never a shared Boolean. Balance every hold/start and segment blob reference.
- Preserve job generation checks. Abort is not settlement; wait for writers
  before cleanup or reuse. Never overwrite existing exports.
- Keep [export arguments](../apps/engine/src/exportArgs.ts) within 28,000 joined
  characters. Oversized commands move the graph to an attempt-owned file.
  Recheck the remaining arguments, including repeated input paths and options.
- Never export proxies as originals. Development-only complementary effects
  belong to the synthetic sample, not saved designs or project rendering.
