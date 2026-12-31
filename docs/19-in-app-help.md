# In-App Help

[Back to index](./README.md)

Help is available from Projects (even when the engine is unavailable) and the
editor toolbar. It opens a dismissible offline window without submitting edits,
changing selection, or intentionally pausing/resuming playback.

## Sections

- **About**: client package version, connected engine version when available,
  development-prototype status, local processing and no automatic error-report
  upload. No source revision/build ID is fabricated when none is supplied.
- **How to use**: searchable task guides across nine categories, with a first-video walkthrough and illustrations.
- **Current features**: Available, Available with limitations, Experimental and On the roadmap. Keep delivery dates and speculative ideas out of Help.
- **Animation catalog**: live shared entrance/exit presets, descriptions, stable
  IDs/versions, defaults, duration/split rules, on-demand Ube Pao examples and Motion Lab application guidance.
- **Errors & troubleshooting**: searchable live edit/save, import, preview and export catalog, including
  outcome/stage/operation applicability and safe next actions. Unknown-error
  fallback explains uncertainty, file-only failures, preview availability and
  failed renders. Generic unexpected failures remain uncatalogued investigation
  tasks. Show developer tools is an off-by-default local visibility preference
  for maintainers/contributors. Development task reports are in the editor's
  bottom developer dock and are not a list of confirmed current bugs. Development
  builds also expose the preview experiments and diagnostics console there. The
  same visibility switch is also available in Settings > Developer.
- **Report a problem**: a local-only manual report form and saved-report list.
  Works without the engine or developer tools; no automatic submission.

## Developer-tools visibility and report sharing

1. Open Help from Projects or the editor, then Errors & troubleshooting.
   Alternatively, open Settings > Developer for the same preference.
2. Enable Show developer tools and close Help. In an open project, open
   Developer tools in the status bar, select Follow-ups and choose Load local follow-ups.
   The labeled switch shows On/Off text and a moving thumb; it is reachable with
   Tab and can be toggled with Space or Enter.
3. Select/copy the sanitized JSON task report. Review the content, add safe
   reproduction steps and expected/actual behavior, then manually paste it into
   [GitHub Issues](https://github.com/tombeng027/video-editor-prototype/issues).
   Nothing is sent automatically; do not attach private media or raw logs by default.
4. Close the dock or disable Show developer tools to hide the tools.
   Hiding does not disable active preview experiments; they reset
   on reload and are unavailable in release builds. The preference is local
   to this browser profile, not a saved-project property. Storage failures are
   shown explicitly rather than claiming the preference was saved.

The source development Recorder guide covers manual markers, starting
settings, clip selection, submitted animations and results, playback,
completed timeline scrubs, waits, retry and manual review. It states the
limits of capture. Only the user can choose to copy the summary.
The production client omits this guide and the Recorder tab.

The Experiments tab contains an opt-in Preview timing trace; the Console tab
shows the latest per-player seek-event, readiness-wait and play-promise
durations, boundary history and segment diagnostics without covering Preview.
There is no Network tab or detached window in this initial dock. Phases can
overlap; they are not decode-only or end-to-end latency.
Values are local in-memory numbers/outcomes, not saved reports or uploaded
logs. Hiding developer tools leaves tracing active; disable it to clear values.
Tracing resets off on reload and is unavailable in releases.

The existing short-segment preview experiment also prepares a bounded window
within a long video group while paused. Playback of long groups returns to the
existing source; this does not yet prepare seamless joins between windows.
Its temporary CPU, memory and disk cost and picture/audio accuracy remain
unvalidated. The experiment is default-off and unavailable in releases.

Normal errors, recovery controls and local recording remain active when tools
are hidden. Recording failures remain visible. Loaded reports show a stable
follow-up ID, total count and up to five recent occurrence IDs/timestamps, engine
app versions and supplied diagnostic references. IDs distinguish a group, an
observation and its optional raw-log reference; none proves a root cause or fix.
Legacy entries keep their totals without reconstructing missing events. Exact
source build identifiers are not supplied. Include these IDs when cross-referencing
an investigation in an issue/PR.

Relaunch after engine/schema updates before loading reports. The first read/record
upgrades legacy inbox entries locally; older engines cannot read the enriched
inbox. See the [migration contract](./18-error-catalog-and-recovery.md#stable-ids-and-bounded-history-implemented-locally)
before switching builds. Saved project formats are unaffected.

Stored resolution cross-references and synchronization remain deferred, not
available actions. Manual reports use the separate user-facing workflow below.

Preview task guidance explains explicit retry/Play, Relink, optional original-video
optimization and status refresh before repeating uncertain preparation/cancellation.
Preview availability is not labelled as a rejected timeline edit or proof of export readiness.

Export guidance distinguishes initial rejection, unconfirmed start/progress/cancel,
and failed rendering or cleanup. Progress can be stale; status must identify the
same attempt. Wait for cancellation cleanup rather than treating acknowledgement
as success, and never assume leftover files are verified exports.
The export guide explains black video for audio-only MP4s and how to unmute
a populated audio track to enable Export. It also covers MP4/H.264 frame-rate, aspect-preserving resolution
and quality presets, their unchanged project timebase, fps/upscaling limitations,
frozen active-attempt settings and dialog-local defaults. Validation rejection
and rendered-settings mismatch have separate searchable catalog definitions.

The canonical structured guide/feature content is
[helpContent.ts](../apps/client/src/helpContent.ts). Reuse/update these entries
when capabilities change rather than maintaining a second complete help guide.
Detailed engineering/manual documentation remains linked through this index.
The local-profile guide explains the separate persistent production/alpha and
source-development profiles, absence of automatic data transfer/synchronization,
and project-folder/format compatibility. Updating/moving the alpha does not
intentionally reset its profile; deleting the app folder alone does not clear it.
The Windows ZIP guide labels the current build as a local-only preview, explains
whole-archive extraction, included media tools, unsigned-build caution and manual
updates into a separate folder. It does not announce a public release or certify
distribution rights.
The error tab reads the same
[executable catalog](../packages/schema/src/errorCatalog.ts) used by recovery UI;
the [error definitions document](./18-error-catalog-and-recovery.md) explains
matching, safety and the unknown-error lifecycle.

## Accuracy checks

When changing a user-facing control, verify its visible label, location, default,
commit action, build availability and failure path against the implementation.
Check both How to use and Current features. Keep developer samples separate
from regular Motion Lab effects. Reuse the shared error and preset catalogs.
Search tests guard discoverability. Confirm results in the application before
marking the [candidate Help row](28-release-review.md#local-candidate-checklist) passed.

## Interaction and acceptance

- Help uses the existing native modal, focus containment, Escape dismissal and
  opener-focus restoration. Arrow keys, Home and End navigate the six tabs.
- Only the selected tab panel is rendered. Long content scrolls within the window;
  search works locally by code, title, explanation, next action or operation.
- Editor shortcuts are suppressed while Help is open. Existing playback is not
  stopped or restarted; project mutations are blocked by the native modal.
- No engine requests are made by Help. About uses already available health data;
  client version is read from the package manifest.
- Manual acceptance: open Help from Projects with the engine unavailable; switch
  tabs with pointer/keyboard; search a known and unknown code; inspect feature
  status labels; close with Escape and verify focus returns. In an active project,
  open Help during playback and verify it continues; Space/Delete/Undo inside
  Help must not affect playback/timeline. Check the window at narrow app widths.
- Developer visibility acceptance: with no saved preference, the editor inbox
  is absent. Enable Show developer tools from either Help launcher, open a project
  and load local follow-ups. Close/reopen Help or the project and confirm the
  choice is remembered. Disable it and confirm the inbox disappears without
  deleting records. Verify ordinary error/recovery notices remain available.

Focused automated checks cover offline content, version/feature honesty, live catalog
search, keyboard tabs, dismissal/focus restoration, both Help launchers and editor
shortcut/playback isolation. A real browser check verified catalog search with no
engine connection, Escape/focus restoration and window fit at a 458x560 viewport.
This does not certify every desktop size or codec. Help content is client-only;
animation rendering and saved-schema changes require an app relaunch.

## Manual local report creation and sharing

1. Open Help > Report a problem from Projects or the editor. Fill the title,
   reproduction steps, expected behavior and actual behavior; description is
   optional. Character limits are displayed. You can manually include a safe
   follow-up/occurrence ID in the description if it is relevant.
2. Do not paste private paths/names, tokens, personal details, media URLs or raw
   logs. Free text is not automatically sanitized. The app adds only time, a
   report ID and version metadata already available; unavailable engine/build
   information remains unknown. Nothing is collected from the active project.
3. Choose Save report locally. **Saved locally - not sent** is not a submission
   receipt. Up to ten reports persist in this app/browser profile, separately
   from automatic engine follow-ups. Storage clearing removes them. Failed saves
   keep the draft; leaving the tab or closing Help discards unsaved changes.
4. Choose View report to reopen one. Review/redact the sharing text, select/copy
   it and manually paste into
   [GitHub Issues](https://github.com/tombeng027/video-editor-prototype/issues).
   No maintainer receives it until you submit it. Support is volunteer and
   best-effort, without guaranteed response/fix times or implementation promises.
   Sharing-text edits do not change the stored original and are not persisted.
5. To free a slot, select Delete selected report and Confirm deletion; Keep report
   cancels. No automatic eviction, deleting all reports, uploads or sync exists.
   Deletion changes only that saved local report, not external copies or the
   automatic inbox. Reload local reports rereads storage and clears selection.

Manual acceptance: without developer tools, create a synthetic report from Help,
close/reopen Help, view it and confirm the same ID/content. Review/edit sharing
text, reopen the saved report and confirm the original is unchanged. Check
cancelled/confirmed deletion using synthetic reports only. Storage-failure and
capacity tests run in isolated automation; do not clear a real profile or fill a
user's report storage for acceptance. This client-only slice needs no engine
relaunch.
