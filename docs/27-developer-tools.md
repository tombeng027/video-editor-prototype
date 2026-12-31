# 27. Developer tools and diagnostic recording

[Documentation index](README.md) · [Current handoff](09-milestones.md#current-handoff)

December 30, 2026. Planned for the [January candidate](09-milestones.md#january-3-windows-candidate)
if the bounded version passes its checks.

## Implementation status · January 1, 2027

[Session owner](../apps/client/src/diagnosticRecorder.ts) and [focused tests](../apps/client/src/diagnosticRecorder.test.ts)
cover the first slice locally. Development controls now record manual markers. Each project
must own a separate recorder. Capture the handle at operation start so delayed
callbacks cannot use a later session. Stop freezes the report and drops the
private clip lookup. Require a deliberate Clear before starting again.
Only validated fields enter the ring. The timeout snapshot uses the existing
preview validator. Review is available only after Stop. Event bytes include
line separators and exclude the fixed report header.

[Recorder controls](../apps/client/src/components/RecorderPanel.tsx) live in
the source development dock. Add marker reads the current frame. The footer
keeps elapsed time, Add marker and Stop available after dock closure.
Hiding developer tools freezes the report. Projects offers review or discard.
Copy summary writes the displayed text only on request. Clipboard denial
leaves the selectable report in place. Confirm clear before starting again.

[Event observers](../apps/client/src/diagnosticEvents.ts) attach to one
editor clock during capture. Recording a play request does not prove media
started. A start and its result share an operation number, as do each
wait and recovery or timeout. A retry is a new action. A timeout includes
the validated player snapshot before cancellation. No clock changes or
extra playback deadlines are required.

- An already selected clip has `initial: true`. Later selections use session
  aliases. A completed timeline scrub records one final frame on pointer
  release. Clicks on clips, frame steps and programmatic seeks do not
  produce scrub records.
- An animation submission records a regular preset, removal or custom
  indicator. Outcomes can progress from unconfirmed to applied or rejected
  on receipt lookup. No outcome is inferred from a draft or a missing receipt.
- Marker and error bookmarks, manual copy and the retention limits still
  apply. Other edits, custom design contents, startup preparation and
  general error logging are outside this slice.

Keep packaged access disabled. The owner supplied a successful development
session (D10). The following comparison covers a short playback workload.
Remaining [acceptance steps](13-run-and-manual-testing.md#diagnostic-recorder-acceptance)
include listening, drag response, resource use and packaged verification.

### January 1 playback comparison

D11 used isolated Electron offscreen rendering at 60 Hz with audio output
muted, the development Preview, PlayheadClock and Recorder controls. The
temporary fixture read the local 720p30 H.264/AAC preview-av-reference.mp4
through file URLs. On a 1080p30 canvas, six one-second visual clips started
at source frames 0, 135, 60, 270, 180 and 360. Each used a 43% top-left
Slide entrance and 54% left Slide exit. One independent audio bed ran for
all six seconds. Experiments were off. The Recorder panel was mounted for
open runs. This was not a full desktop editor or engine delivery test.

We discarded the initial hidden-window series because clock samples arrived
roughly once per second. The offscreen series required at least 140 distinct
clock frames. Order was closed off/on, open on/off, then the reverse.
Elapsed time measures Play to observed completion with 10 ms polling.
Gaps measure changes in the clock frame, not presented video frames.

| Panel | Capture | Elapsed ms | Largest gaps ms | 95th percentile gaps ms |
| --- | --- | --- | --- | --- |
| Closed | Off | 6645, 6507 | 217, 183 | 34, 34 |
| Closed | On | 6575, 6583 | 217, 200 | 34, 35 |
| Open | Off | 6530, 6499 | 184, 184 | 34, 34 |
| Open | On | 6555, 6540 | 216, 199 | 50, 34 |

All eight runs reached frame 180 with 181 distinct positions, six audio
element pause events while the clock was playing, zero audio waiting events
and no observed alert. Each enabled run retained 45 events with no drops,
validation failures or faults. Disabled runs retained none. The on/off mean
difference was +3 ms closed and +33 ms open. Two repetitions per condition
cannot rule out a modest cost. Playback exceeded nominal duration in every
condition. Keep the dense-cut listening check independent of recorder approval.
No audible continuity, export equivalence or resource-use claim follows.

## Candidate scope

Start with an in-memory session, explicit Start/Stop, visible indicator,
marker, clear, review and Copy summary. Cover one complete investigation
from clip selection and committed animation settings through play, seek,
wait, recovery, timeout and retry. Include the existing safe timeout
fields. Show the coverage limits. Leave JSON files, comprehensive command
coverage and advanced filtering for later. Keep all privacy and size limits.

The production client dock exposes Follow-ups only. Test the source version
first. Before enabling a packaged Recorder tab, verify the existing
Settings and Help preference, default-off capture, stop on hide, no
cross-project events, safe copy after clipboard denial and no new access
to Experiments or Console. Test the packaged path separately. Compare
playback with capture on and off. If any gate is missing by January 1,
keep the recorder out of the January 3 package and document the gap.

## What we need to learn

When a tester reports a failure, reconstruct the last relevant actions,
what the editor accepted, and what happened next. A useful report should
also explain visible or audible problems that raised no error.

The recent preview timeout is the first regression scenario. A wait near
frame 585 recovered while its handler was still running. Playback advanced
to 735 before an obsolete deadline stopped it. An action list alone would
point to the exit animation. The ordering of wait, recovery and timeout
explains why that conclusion would be misleading.

## Existing tools and responsibilities

| Surface | Responsibility |
| --- | --- |
| Help → Errors & troubleshooting | Existing Show developer tools preference. Enabling the dock never starts recording. |
| Experiments | Opt-in playback changes and detailed timing trace. Keep behavior changes independent of recording. |
| Console | Live observations including the existing 100-event boundary trace. Toggling timing can clear that trace. |
| Follow-ups | Local investigation of uncatalogued errors. Keep its storage and lifecycle separate. |
| Error details | Immediate safe diagnostics even when recording is off. |
| Help → Report a problem | Existing manual report and review flow. Never attach a recording silently. |
| Recorder (in development) | One bounded, chronological, manually shareable account of a development session. |

Reuse [DeveloperTools](../apps/client/src/components/DeveloperTools.tsx)
and its keyboard-accessible tabs. Add Recorder beside Console in source
development builds first. Keep Experiments and Console development-only. Update Help when the controls ship.

## Session behavior

1. Start explicitly in one open project. Show a persistent recording
   indicator with elapsed time and Stop in the editor status bar. Closing
   the dock keeps capture active. Hiding developer tools stops it.
2. Add marker bookmarks the current frame and recent events without a
   modal dialog. Automatically bookmark errors. Preserve recording after an
   error so Retry and recovery are visible. Show markers, warnings and
   errors as text as well as icons.
3. Stop freezes the report. Late asynchronous results cannot enter another
   recording. Closing a project stops capture and offers review or discard
   without blocking normal project recovery. Never mix projects. Explain
   that process exit loses unsaved traces. A fresh launch starts off.
4. Review a filtered timeline and select a marker or range. Show exactly
   what Copy summary or Export JSON will include. Allow exclusions before
   sharing. Clear discards the in-memory session. Confirm replacement of an
   unsaved session. Copy or file failures keep the report available.

## One owner and a narrow event contract

A client-side recorder owns session state, ordering, local identifiers,
validation, limits, filtering and serialization. Use an increasing sequence
number and elapsed monotonic time. Timeline frames can move backwards.
Include schema version, available build identity, project frame rate and
canvas size, and relevant experiment states. Mark missing data as unknown.

| Producer | First useful events |
| --- | --- |
| Editor selection and command handling | Select, move, trim, split, delete, undo and redo. Link attempts to applied, rejected, cancelled or unconfirmed outcomes and later reconciliation. |
| Properties and Motion Lab | Named preset, direction, distance, scale, opacity, easing and duration. Record one before/after change per gesture. Distinguish trial, draft and applied changes. |
| Transport and preview | Play, pause, seek, active clip changes, original/proxy choice, wait, ready, start, cancellation and retry. Include player kind, frame and duration when known. |
| Error handling | Validated error code and safe typed state, including existing timeout diagnostics. Link to the originating operation where known. |

Use session-local clip, track, asset and operation references. Preserve
causal links when operations overlap. Never infer failure from a slow
response or success from a button click. Observe authoritative boundaries
once. Avoid global input listeners, per-frame events, continuous mouse
samples, UI text scraping and logging full commands.

## Privacy and performance

- Default off. No recording preference that silently resumes. No upload,
  disk journal, screenshots, clipboard reading, media, typed content,
  subtitle text, names, paths, URLs, tokens, raw errors or project IDs.
  Validate allowed fields before buffering. Derive both outputs from the
  same safe records. Unknown payloads are discarded, never stringified.
- Proposed initial cap is 5,000 events or 5 MB of encoded records,
  whichever comes first. Evict oldest complete records. Report dropped
  counts, gaps and expired marker context, including in exports.
- Keep the buffer outside React render state. Batch visible updates.
  No synchronous file writes, network calls or blocking work on playback.
  Recorder failures must leave editing, Undo, save, playback and export
  usable. Report a capture problem without logging it recursively.

## Delivery and verification

| Slice | Observable completion |
| --- | --- |
| 1. Contract and lifecycle | Tests prove default-off behavior, stable ordering, size limits, safe fields, clear and project isolation. |
| 2. Dock and markers | Keyboard users can start, mark, stop and review even after closing the dock. The recording indicator stays visible at compact widths. |
| 3. First end-to-end case | Select a cropped clip, change Slide, play and retry. One gesture yields one action with its outcome. Recovery precedes the obsolete deadline and playback progresses. A separate genuine stall produces a bookmark and safe state. |
| 4. Sharing and coverage | Both outputs honor exclusions. Test cancelled saves, denied clipboard, synthetic secrets, rejected edits, Undo/Redo and delayed responses across sessions. Expand to other listed actions incrementally. |
| 5. Performance and resilience | Compare identical playback and drag runs with recording off and on, dock open and closed. Check frame progress, audio continuity, input latency, memory bounds and project/export equivalence. Investigate measurable regressions before rollout. |

Start with the smallest useful reproduction. Defer automatic replay,
screen capture, a network inspector, and persistent recordings. Review packaged
access against the candidate scope above.

Design references include [Chrome Recorder](https://developer.chrome.com/docs/devtools/recorder/reference)
for session controls, [Playwright Trace Viewer](https://playwright.dev/docs/trace-viewer)
for action context, and [OWASP logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)
for safe field selection and failure handling.
