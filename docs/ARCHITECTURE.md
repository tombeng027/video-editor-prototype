# Runtime architecture

The [unified Text model](25-system-ownership.md#unified-text-model) provides
one view of timed clips for the transcript, subtitle timeline and export
selection. Existing project schemas still own persisted data. Shared edit
bounds are independent of per-track overlap and locking policies.

Managed SRT files use the [v10 project envelope](03-data-model.md).
The engine owns the source directory and verifies contents during placement
review and confirmation. Assets and Properties share the same SRT review.
Timeline clips are self-contained after placement. Media probing, proxies,
playback and export have no dependency on the managed source file.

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
session edits and recovery. CaptionWorkspace owns cue drafts and uses the transcript for navigation.
TextProperties owns the rich text editor in Properties. Editor provides the
Properties host and Timeline supplies the shared scroll area. CaptionWorkspace
renders subtitle controls and selectable rows into these hosts. Display lanes
never change stored cue timing. Edge edits clear only the changed residual.

The [SRT transaction](15-captions-concept.md#reviewed-import-transaction)
uses one session-bound command for a reviewed change. ProjectSession resolves
the handle before the stateless reducer, verifies the saved base and adopts
the new state only after a successful write. The same transaction owner
handles reversible Dialogue track changes and reviewed Title imports.
Abandoning redo releases unused handles. Closing the session drops all handles.

**Playback.** See the [preparation and player lifetime audit](25-system-ownership.md#preview-preparation-and-player-lifetime)
for current responsibilities and planned boundaries.
[PlayheadClock](../apps/client/src/clock.ts) advances fractional
project frames from elapsed time on animation ticks. When a ready cut
shortens a tick, the next tick includes the remaining project frames and
checks boundaries again. Pause, seek, reconfiguration, blocking waits and
pending coordinated starts clear that remainder. After a media waiting
event during playback, the player must have future data and finish seeking
before releasing its hold. Paused frame display still needs only current
data. Preview resolves layers,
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

The editor reviews MP4, combined SRT and per-track SRT choices through the
[export routes](../apps/engine/src/exportRoutes.ts). ProjectSession queues
review and job reservation behind pending edits. Consume the single-use
review against the same confirmed project and settings before the exporter
reserves work. Media I/O runs outside the edit queue. Older direct API
starts remain limited to single-lane projects.

The [subtitle output plan](15-captions-concept.md#delivery-choices-and-output-review)
derives video and subtitle selections from one snapshot. Its internal SRT
writer produces combined or per-track text in memory. File publication and
the live media render plan remain separate. Static Dialogue delivery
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
Shadow padding affects the pixel budget and composition origin only.
For native burn-in, the desktop engine uses the same worker contract over
private IPC. Each delivery releases its hidden page. FFmpeg receives
bounded RGBA updates through stdin, after titles and before rate conversion.
Legacy burn-in retains ASS. The exporter validates video before publishing
sidecars and rolls back owned files on ordinary failure or cancellation.

## Performance principle

Design for the best sustainable editing experience on capable hardware.
Prioritize responsive input, continuous synchronized playback and the highest
preview fidelity the workload allows. Use additional CPU, GPU, memory and
storage when they improve those outcomes. Leave headroom for interaction,
other applications and recovery from resource pressure.

Offer explicit lower-resource choices for constrained machines. Users may
trade preview detail or preparation speed for lower resource use. Keep the
same project semantics, frame accuracy when paused or stepping, audio sync,
undo and redo, save compatibility and final output at the same export settings.
Keep performance preferences separate from creative edits.

Prioritize the requested picture during paused seeks. On Play, prefer
a short, bounded readiness wait over interrupting playback mid-cut.
Start promptly when ready. Never require the entire lookahead window
or add a mandatory delay. Preserve explicit pause and cancellation.
Explain longer preview waits without resizing the picture or implying
that buffering is part of the export. Evaluate startup time and continuous
playback separately.

Playback preferences belong to the local application profile. Provide an
automatic path that maintains synchronization without manual calibration.
The playback system owns drift recovery, source continuity and readiness.
Explicit pause, stop, mute and seek commands take priority in every mode.
Preview compensation may adjust presentation only. It must leave timeline
positions, trim points, project files, history and exports unchanged.
Scope any calibration to the output device where reliably identifiable.
Fall back to automatic on an unknown device. See the
[playback settings backlog](10-future-features.md#playback-preferences).

When reviewing a limit, identify what it protects.

- **Correctness and safety.** Preserve time conversions, cut boundaries,
  explicit transport commands, real buffering recovery, stale work cancellation
  and resource cleanup. More capacity cannot correct accumulated clock error.
- **Tunable policy.** Lookahead, prepared player counts, cache size and
  background concurrency can vary with workload and resources. The experimental
  two-ending cap is a tested configuration. It sets no permanent hardware ceiling.
  Keep bounded fallbacks while testing changes.

### Distinguishing defects from hardware limits

Correctness is required at every supported setting. Establish the default
result with manual compensation disabled. Classify each failed check
separately, including failures that occur only under load.

- **Application defect.** Fix broken timing, state handling or data integrity
  at its source. Reproduce the failure and add a regression check that fails
  before the fix and passes afterward. A preset cannot close the defect.
- **Demonstrated hardware limit.** Hold the build, project and test sequence
  constant. Vary the suspected resource or device, measure the constraint
  and verify the effect reverses when the constraint is removed. A slower
  machine alone does not establish the cause. Offer controls for the
  measured trade-off and verify correctness with and without the fallback.
- **Unresolved or mixed.** Keep the failed check open. Separate any measured
  resource limit from the editor's response. For example, slow decoding
  may explain a wait while replaying audio on recovery still needs a fix.
  A single-device offset cannot establish a device-specific delay.

Before promoting an optimization, compare the same representative edit on
capable and constrained configurations. Record the visible benefit, resource
cost, correctness checks and missing evidence. A short synthetic run alone
cannot establish hardware requirements. See the [profile proposal](05-preview-and-export.md#proposed-preview-performance-profiles)
and [playback evidence](24-product-polish.md#transition-audio).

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
- Regular Zoom and Pop scale around the cropped center after clip zoom.
  Zoom v2 endpoints use percentages of edited size. Retain untouched v1
  settings. Suppress collapsed frames in canvas selection and export.
  Slide, Rise and Drop target the current fitted crop edge after focus
  movement. Later zoom peaks cannot affect an earlier phase. Preview and export
  share the source geometry, phase limits and peak frame. Bounce uses the
  current cropped height and shared landing frames.
  Slide travel interpolates to the chosen edge. Fade multiplies edited
  opacity. Share easing across preview and export except for physical
  Bounce. Preserve all phase settings when converting design timing.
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
- Never export proxies as originals. Motion Lab stores optional regional
  Shake and Tint settings in designs and applied snapshots. Timeline
  preview and FFmpeg must use the same phase windows and clip-local frames.
  The separate developer sample keeps its temporary settings isolated.
