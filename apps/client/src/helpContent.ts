import metadata from "../package.json";
import { STORAGE_VERSION } from "@ve/schema";

export const APP_VERSION = metadata.version;
export const CREDIT_NAME = "Tombeng027";
export const FEEDBACK_URL = "https://github.com/tombeng027/video-editor-prototype/issues";
export const SUPPORT_LINKS = [
  { label: "Report an ordinary bug: GitHub Issues", url: FEEDBACK_URL },
  { label: "GitHub: tombeng027 (follow, star and send feedback)", url: "https://github.com/tombeng027" },
] as const;
export const OPEN_SOURCE_CREDITS = ["React", "Vite", "Electron", "Fastify", "Lucide icons", "FFmpeg"] as const;
export const GUIDE_CATEGORIES = [
  "Getting started",
  "Workspace",
  "Timeline",
  "Video & audio",
  "Text & subtitles",
  "Animations",
  "Export",
  "Troubleshooting",
  "Advanced",
] as const;
export type GuideCategory = typeof GUIDE_CATEGORIES[number];
export type HelpGuide = { id: string; category: GuideCategory; title: string; steps: readonly string[] };

export const HELP_GUIDES: readonly HelpGuide[] = [
  { id: "first", category: "Getting started", title: "Your first video", steps: [
    "Choose Create new project. Name it, check the folder and choose a canvas size.",
    "Import a short video in Assets. Right-click it and choose Add to timeline to create the first track.",
    "Press Play to check the picture and sound. Drag a clip edge to trim it.",
    "Wait for autosave. Open Export, keep Include MP4 on and check Selected output.",
    "Choose Start export. When it finishes, use Show in folder and play the MP4.",
  ] },
  { id: "new-project", category: "Getting started", title: "Create or reopen a project", steps: [
    "Create a project with a frame rate and canvas size, or open an existing project folder.",
    "Settings → Storage changes the default folder for new projects only. Existing projects stay in place. Service details separates required tools from optional AI services.",
    "In New project, choose a parent folder under Location and check the project folder shown below it. Landscape, Portrait and Square select a resolution preset. Switching back restores the last resolution you chose for that shape in this dialog.",
    "Match frame rate to the first imported video adjusts the frame rate only. Your selected canvas dimensions stay the same.",
    "Recent projects shows the folder and last opened time. The artwork is decorative. If a project is unavailable, choose Open project and select its current folder to check it.",
    "Use Projects to close the active project gracefully. Reopen it from the project list when needed.",
  ] },
  { id: "import", category: "Getting started", title: "Import media and add it to the timeline", steps: [
    "Import video, audio or still images in Assets. Reference mode uses the original file in place; copy mode copies it into the project and may take longer.",
    "Set the default for new imports in Settings > Media. You can change the Assets choice before importing without changing the saved default.",
    "Right-click an asset and add it at the playhead, or drag it to a compatible timeline row. Importing alone does not place it on the timeline.",
  ] },
  { id: "windows", category: "Getting started", title: "Run or update the Windows preview", steps: [
    "The current packaged build is a local preview, not approved for public distribution. Read its READ-ME-FIRST.txt, extract the entire ZIP, then run VideoEditorAlpha.exe. Keep the adjacent files and resources folder; do not run it inside the ZIP or copy only the executable.",
    "The packaged preview includes FFmpeg and ffprobe. It does not need separate Node, pnpm, Python or Ollama installations for manual editing. Source-development setup is different. Unsigned builds may trigger Windows warnings; do not run untrusted downloads.",
    "Updates are manual. Close the app fully, extract a newer compatible build into a separate folder and open it there. The alpha profile stays separate from the application folder. Back up important projects and check format compatibility before changing builds.",
  ] },
  { id: "profiles", category: "Getting started", title: "Find your projects and local preferences", steps: [
    "Production/alpha mode keeps a separate persistent profile from source-development mode. Manual reports, settings, recent projects and automatic follow-ups are not automatically copied or synchronized between them.",
    "Moving the alpha application or updating it keeps the same alpha profile. Deleting the extracted application alone does not delete that profile. Clearing profile storage removes saved manual reports and preferences.",
    "Project folders and media stay where you saved them and can be opened from either mode, subject to project-format compatibility. Use copies for testing; older app builds may not safely open newer project formats.",
    `New saves use project format ${STORAGE_VERSION}. Opening an older supported project leaves its files untouched. The next edit can autosave in the new format. Copy the project first if you need to use an older build. The automatic backup holds only the previous save.`,
  ] },
  { id: "settings", category: "Workspace", title: "Change settings and tooltips", steps: [
    "Open Settings from Projects or the editor. With a section button focused, use the arrow keys, Home or End to switch sections. Settings > Developer and Help > Errors & troubleshooting share the same Show developer tools switch.",
    "In Settings > Appearance, choose Ube Dark, Ube Light or Follow system. Pick an Accent color. These choices affect the interface and leave the exported picture unchanged.",
    "In Settings > Appearance, turn Show tooltips off to hide editing hints. Hover for one second or focus a control with the keyboard to see a hint. Escape dismisses it.",
    "Settings > Appearance > Next launch controls the startup window. Remember last window restores your size, position and maximized state. Choose Automatic, Maximized or Custom size to override it. Custom dimensions stay editable when you switch settings sections. Choose Save custom size before closing or the draft is discarded. These settings never change video resolution.",
  ] },
  { id: "workspace", category: "Workspace", title: "Arrange panels and resize the window", steps: [
    "On Windows, drag empty space in the top bar to move the window. Tap Alt to open the native menu for editing text, zoom, developer tools and window controls.",
    "Use Assets and Properties above Preview to show or hide either panel. Compact windows share a side panel. Narrow windows open one drawer over Preview without resizing the picture.",
    "In a drawer, adjust Opacity from 40% to 100%. Hold Peek with the mouse, Space or Enter to check the original picture and colors. Release to restore the drawer. These controls never change your video.",
    "Each drawer remembers its background opacity on this device. Reset layout restores panel sizes and opacity defaults. In compact mode use the controls above the right panel to switch between Assets and Properties or collapse it.",
    "When space is limited, open the Application menu beside Export for Tools, View, Settings and Help. Use arrow keys to select a command and Escape to return. Projects, Undo, Redo and Export stay visible. The timeline toolbar can scroll sideways.",
  ] },
  { id: "tracks", category: "Timeline", title: "Add, reorder or delete tracks", steps: [
    "Choose Add track for Visual, Audio or Text. Use the arrow keys to navigate the menu and Escape to dismiss it.",
    "Use the three-dot menu to reorder visual or text tracks, or remove an unlocked track. Audio rows stay in their current order. The speaker button controls sound and keeps the picture visible.",
    "Deleting a populated track asks for confirmation. Linked clips on other tracks stay in place and lose their links. Unlock any track that needs to change first. Undo restores the track and links.",
  ] },
  { id: "trim", category: "Timeline", title: "Move and trim clips", steps: [
    "Drag a media clip across others into a gap to keep them in place. On overlap the preview uses the closest fitting edge, preferring the earlier edge on ties. If neither side fits, the move is cancelled. Use trim handles to change duration.",
    "Select a clip to inspect it. Drag it to move or drag either edge to trim. Playback pauses when an editing drag starts. Press Escape during a trim to cancel it. Clicking empty timeline space keeps the selection. Press Escape outside a drag to deselect.",
    "Narrow media clips hide their trim handles to leave room for moving. Zoom in to reveal the handles. At maximum zoom even the shortest clips show both handles.",
  ] },
  { id: "split", category: "Timeline", title: "Split or delete a clip", steps: [
    "Place the playhead inside a clip and choose Split (scissors) in the timeline toolbar. Both parts keep the original clip volume. Use Delete to remove a selected clip. Undo/Redo applies to confirmed edits in this session.",
  ] },
  { id: "navigate", category: "Timeline", title: "Navigate the playhead and zoom the timeline", steps: [
    "Hover or use keyboard focus on the timeline Split, Delete, Copy and Paste controls for brief descriptions. Unavailable controls explain what is needed; Escape dismisses an open description.",
    "Use Previous frame / Next frame beside Play, or the Left / Right arrow keys, for precise positioning. Each step pauses playback and moves one project frame, regardless of playback or clip speed, stopping at the first/last frame. Text fields, sliders and dropdowns keep their arrow keys; modified arrows do not step.",
    "Use zoom controls or Fit timeline for long videos. Horizontal scrolling suspends Follow playhead; turn Follow playhead on to resume following. Settings > Timeline chooses whether follow starts on when a project opens; the timeline button changes only the current session.",
    "When preview media loads or starts, the playhead waits. Pause or seek while loading to change your intent. Preview prepares one upcoming video during playback, but a gap or cut can still load.",
  ] },
  { id: "history", category: "Timeline", title: "Undo or redo an edit", steps: [
    "Choose Undo (Ctrl+Z) to reverse the last confirmed timeline edit. Choose Redo (Ctrl+Y) to restore it. Finish any pending edit first.",
    "History lasts for the current session. Loading a saved project for review after an uncertain edit clears history. Check the timeline before editing again.",
  ] },
  { id: "locks", category: "Timeline", title: "Lock tracks and mute audio", steps: [
    "Track locks prevent edits. Audio and visual rows accept compatible media. Ordinary media drags leave neighboring clips in place. Check the timeline after ripple edits such as speed changes.",
    "Videos with sound can play together even when one picture covers another. Split audio moves the sound to a separate clip. Use a track's Mute button to silence it; on video and overlay tracks Mute silences the sound only and the picture stays visible. Preview and export match.",
  ] },
  { id: "paste", category: "Timeline", title: "Copy and paste a clip", steps: [
    "Ctrl+C copies highlighted text first. Otherwise select one clip and press Ctrl+C (Command+C on Mac), use Copy clip in the toolbar, or right-click the clip and choose Copy clip. Move the playhead, then use Ctrl+V / Command+V, Paste clip or right-click > Paste at playhead. Right-clicking does not move the playhead.",
    "Paste targets the selected track, or the original if none is selected. Choose a matching row for audio, Text or visual media. It creates a new clip at the playhead with the saved trim, speed, volume, appearance, crop, animations and zoom captured when copied. Media is shared, not duplicated; unsaved drafts are not copied. A split video's copy stays silent; its separate audio clip is not copied with it.",
    "If clips overlap, you can cancel or paste on a new track. Text also offers Paste on this track. Existing clips stay in place. A new track inherits the destination’s mute or Text visibility setting.",
    "The pasted clip becomes selected without moving the playhead. Paste, including a new track when needed, is one Undo/Redo step. Locking a track protects it from edits. You can copy from a locked track and paste onto a compatible unlocked one. Resolve pending edits/imports first.",
    "The internal clipboard holds one clip for this open project only and clears when leaving it. It does not use the system clipboard or support multiple clips, cross-project paste or ripple paste. Text fields keep normal copy/paste.",
  ] },
  { id: "audio", category: "Video & audio", title: "Split audio from a video clip", steps: [
    "Select a video clip that has sound and choose Split audio in the timeline toolbar. The button is disabled for images, silent videos, audio clips, locked tracks or clips already split.",
    "The video clip goes silent and a matching audio clip appears on the first free audio track, or on a new audio track if none is free. It is one Undo step.",
    "Afterwards the two clips are independent: move, trim, mute or delete the audio clip without affecting the video. Hover a split video clip to see 'sound on audio track'.",
    "Export uses the audio-track copy and silences the original video's sound, matching Preview.",
  ] },
  { id: "speed", category: "Video & audio", title: "Adjust speed, volume and trim points", steps: [
    "Select a timeline clip and open Properties.",
    "For a clip with sound, adjust Volume > Clip volume (%). Use 100% for the original level or 0% to silence just this clip. Release the slider, leave the box or press Enter to save one Undo step. This affects Preview and export.",
    "Trim clips by dragging their edges on the timeline. Expand Appearance when needed; it controls fitted zoom, center and opacity on visual clips.",
    "Video/audio Clip speed accepts 0.25x to 4x and preserves audio pitch. Use the slider (saves on release), − / + (0.05x; quick clicks combine into one edit) or type a value and press Enter. Speed changes duration and shifts later clips on that track only; other tracks stay fixed. Images remain 1x.",
    "Slow-motion splits sometimes cannot preserve whole source-frame timing. Move the playhead to a nearby frame when prompted.",
  ] },
  { id: "appearance", category: "Video & audio", title: "Resize and position a clip", steps: [
    "Expand Appearance in Properties. Zoom, Center X/Y and Opacity each have a slider, − / + buttons that change by 1%, and a box for exact values.",
    "Preview updates while you drag. Releasing a slider, leaving a box or pressing Enter saves one Undo step; quick − / + clicks combine into one step.",
    "Sliders cover common ranges (zoom 10–400%, center −100–200%). Type in the box for the full range. Reset appearance restores the fitted, centered default.",
  ] },
  { id: "canvas", category: "Video & audio", title: "Fit and arrange pictures in Preview", steps: [
    "Preview is the export canvas: what you see positioned there is what Export renders. Click a picture to select it (the top-most one under the pointer); its Properties open, just like clicking it on the timeline.",
    "Use the preview view − / + controls to inspect the frame at 25–400% of its fitted size. Scroll inside the preview viewport when enlarged; Fit preview restores the fitted view. This changes neither the project nor export and is separate from clip Zoom and Fit to canvas.",
    "Drag the selected picture to move it, or drag a white corner handle to resize it around its center (proportions are kept). Properties' Appearance sliders follow while you drag; releasing saves one Undo step.",
    "Pink guide lines show when an edge or center snaps to the canvas edges, the canvas center or another visible picture. Hold Alt to move freely, or turn Snap off below the Preview.",
    "Clicking or dragging on the canvas pauses playback first; the outline is hidden while playing. The outline shows the clip's resting position, so entrance/exit animations and zoom still play on top of it.",
    "Right-click a picture for Bring forward, Bring to front, Send backward and Send to back. These move the clip to another visual track at the same time, inserting a new track when needed; the timeline shows the result and it is one Undo step. Locked tracks can be selected but not changed.",
  ] },
  { id: "crop", category: "Video & audio", title: "Crop a picture or reset its edges", steps: [
    "Select a video or image. Choose Crop beside Preview or right-click the picture. Drag an edge or corner. Release to save or press Escape to cancel.",
    "For an exact crop, open Properties > Crop. Choose Free-form or Project aspect locked. A locked crop adjusts the other dimension as you edit.",
    "Tab between edge percentages. Press Enter or leave the section to save them together. Cancel crop draft discards unsaved changes. Reset crop removes the crop.",
    "Cropping keeps the picture in place. To select a title over the cropped picture, exit Crop or select the title on the timeline.",
  ] },
  { id: "zoom-range", category: "Video & audio", title: "Add and adjust a zoom range", steps: [
    "Select a video or image clip, expand Zoom in Properties and choose Add zoom range. It adds a 100% to 150% range at the playhead, fitting it into an available gap. Each clip can have multiple non-overlapping ranges.",
    "Select a range in Properties or click its bar/markers on the timeline. The start handle begins the scale transition and the end handle finishes it. Move the playhead and choose Set transition start/end at playhead for exact placement. Ranges cannot overlap, and each later range starts at the previous range's ending scale.",
    "Set Start scale and End scale (25–400%) to choose how far to zoom. Before the first range it holds that range's start scale with centered focus; between ranges the previous end scale/focus holds; after the last range its end state holds.",
    "Open Advanced options to choose easing or set a focus target. Choose Pick focus in Preview, then click the target. Focus is measured in the original uncropped source and pans relative to the clip's saved Appearance position. Crop does not clamp the target.",
  ] },
  { id: "zoom-trim", category: "Video & audio", title: "Zoom ranges after trimming or splitting", steps: [
    "After a split, each clip keeps independent zoom settings. Completed and After clip ranges fall outside the visible interval. Partially visible ranges cross a clip edge. Open Show transition timing for their original timing relative to this clip.",
    "Preview updates while editing; committing a range edit saves one Undo step. Trim and speed keep ranges clip-relative, and splitting preserves the same scale/focus motion across both halves. Export matches Preview.",
    "Zoomed clips show selectable range bars and start/end markers on the timeline. Their position updates while dragging; locked tracks and audio clips cannot be zoom-edited.",
  ] },
  { id: "titles", category: "Text & subtitles", title: "Add a title and edit it in Properties", steps: [
    "Choose Add track > Text, then + Text on that row to create a three-second text clip at the playhead. Text tracks sit above pictures. Use the three-dot menu to reorder texts among themselves or remove an empty text track. Rename, visibility and lock controls stay on the row.",
    "Select a text clip. Text properties edits multiline content, one of the common system fonts, size, color, bold/italic and alignment. Valid edits appear in Preview. Leave the text and formatting controls or press Ctrl+Enter (Command+Enter on Mac) to save a typing session as one Undo step. Escape in the editor discards unfinished typing. Exact start/duration frames, destination Text track, center, scale, opacity and box width are also available.",
    "Font, alignment, track and effect switches save when changed. Finish a color selection to save it. Press Enter or leave a number field to save. Start and duration can be adjusted together before leaving the timing controls. Correct invalid values or discard the unsaved changes before switching clips. If a save fails, check the message before retrying.",
    "Drag text in Preview to position it or drag its corner handle horizontally to resize. Drag a timeline block to move it or drag an edge to trim. Simultaneous Text clips share a track in separate timeline lanes. Their positions in Preview stay where you set them. Escape cancels an unfinished drag.",
  ] },
  { id: "typography", category: "Text & subtitles", title: "Format words and add a background", steps: [
    "Double-click an unlocked Preview textbox to type directly at a blinking caret. Enter adds a line; Ctrl+Enter (or Command+Enter) or clicking outside saves one Undo step, and Escape discards the edit. Invalid text stays editable with guidance. While typing, selection and copy/paste/Undo keys belong to the textbox, and Properties editing is temporarily disabled. Seeking outside the clip or changing/locking the project cancels an unfinished inline edit.",
    "Highlight words in the canvas editor or Properties text editor, then use its Bold/Italic buttons (or Ctrl+B/Ctrl+I). With no highlighted text, these toggle the style for what you type next. Select all text first to format the entire object. Mixed selections have a dashed button state. Text paste retains supported bold/italic only; font, size, color and alignment still apply to the entire object. Formatting saves with the text edit in both editors.",
    "In Text properties, enable Background for a content-fitted rectangular box behind each text line, with color, opacity (0-1) and padding (0-80 project pixels). It wraps each line, not the whole Text box width. Outline has color/width controls; Shadow has color, opacity, blur and signed offsets. Preview updates as you edit. Use Undo to restore the previous saved setting.",
  ] },
  { id: "title-timing", category: "Text & subtitles", title: "Split, copy or export Text clips", steps: [
    "Split, Delete, Copy clip and Paste clip work on selected Text clips. Copy captures saved settings. Paste on this track keeps both clips. Paste on a new track creates another Text track with the destination’s visibility. Undo reverses either paste in one step.",
    "Visible saved Text clips export by default, including content-fitted text backgrounds, outlines/shadows and text-only projects over black. Choose Include in SRT in the Export dialog to include a Text track. Burn in captions controls subtitles drawn above visible text. Native font fallback, wrapping and effect edges/blur may differ slightly; review a short export. Text animations are not included yet.",
  ] },
  { id: "subtitles", category: "Text & subtitles", title: "Find and select subtitle cues", steps: [
    "Choose Text & Subtitles in the top bar or the Application menu under View to browse text clips and subtitles in time order. Select an entry to seek to it or select it on the timeline. Edit in Properties. Close list keeps the current selection. Typography, Background, Outline, Shadow, Timing and Placement expand independently for text clips.",
    "Switching between a Text clip and a saved caption waits for the current edit to save. If a change is invalid or cannot be saved, correct it or discard the draft before switching. To finish a new line, choose Add subtitle on a Subtitle track or Add caption on an older single lane. Cancel draft discards the new line.",
    "On projects with multiple subtitle rows, cue times include milliseconds. A ? beside a speaker name means the assignment is unconfirmed. It stays separate from your caption text.",
    "Reselect the current cue to seek to its saved start without losing your edits. For existing captions, Tab between text and timing fields. Enter adds a line in the text box. Switch cues, close the list or leave Properties to save one Undo step. Cancel draft discards the edit. Finish editing before dragging.",
    "For a saved line on a Subtitle track, open Properties > Typography > Text color. Reset color returns to the track color or white. Color appears in Preview and burned-in video. SRT keeps plain text and timing.",
  ] },
  { id: "overlaps", category: "Text & subtitles", title: "Move overlapping cues and manage tracks", steps: [
    "A ⇄ marks cues that overlap another line by at least 100 ms. Select a cue to see every overlap, including shorter ones. Hide both in Settings > Timeline > Editing aids > Show subtitle overlaps. This leaves timing, locks and speaker labels unchanged.",
    "Drag a subtitle to move it. Drag either edge to trim, or zoom in if the handles are hidden. Escape cancels a drag. Overlapping subtitles stack on the same track. Edit words and frame values in Properties. Changing words preserves timing. Trimming snaps only the edited edge to a frame. Short cues may be available only in SRT.",
    "Use the track menu to delete a populated Text or Subtitle track. Check the track name and clip count before confirming. Undo restores the whole track. Locked tracks must be unlocked first. Original SRT files stay in Assets.",
    "Rename and lock Text and Subtitle tracks directly on their rows. The three dots manage only that row. Choose + Subtitle to add a line at the playhead on that track. Edit the words in Properties and expand Timing for exact frame values. Selecting a subtitle also selects its track in the Text & Subtitles destination picker.",
  ] },
  { id: "legacy", category: "Text & subtitles", title: "Edit older single-lane captions", steps: [
    "For older single-lane captions, open Text & Subtitles and choose New caption at playhead in a gap. Enter plain text and whole-frame start and end values, then choose Add caption. The end is exclusive.",
    "On older single-lane tracks, cues cannot overlap. Adjacent cues are allowed. Drag a saved block to move it or either edge to retime it. Release saves one Undo step. Escape or pointer cancellation discards the gesture.",
    "Split caption uses the playhead inside the selected cue and keeps its text on both halves for editing. Merge with next joins the next chronological cue, including any gap, with a newline between texts. Each split/merge/delete is one confirmed Undo step.",
    "Saved cues draw in Preview as bottom-centered white multiline subtitles. Editor playback includes cues after the media ends. Enable Burn in captions in Export to render them into the video, including later cues over black. Styling controls and speech generation come later.",
  ] },
  { id: "srt", category: "Text & subtitles", title: "Import an SRT file", steps: [
    "For reuse, choose Add SRT in Assets. This saves a project copy and requires a compatible editor version. Keep the subtitles folder with your project. Click the file, right-click and choose Add to timeline, or drag to the ruler for new tracks. Drop on an unlocked Text row to propose that row. The drop position preserves file timing. Removing an asset keeps placed text and the stored copy for recovery.",
    "For one-time placement, open the three dots beside Add SRT in Assets and choose Import once without saving a copy. Select a UTF-8 file up to 2 MiB. Text is the default. New tracks as needed keeps existing clips intact and spreads overlapping entries across new rows. Review track names, clip counts and rounding before Add text. Visible text appears in video even with Burn in captions off. Choose Subtitles (optional burn-in) for independent video inclusion, speaker grouping or sub-frame timing. Cancel leaves the project unchanged.",
    "On single-lane projects, Replace from SRT uses the earlier whole-frame importer. It asks before replacing existing captions. Each import is one Undo step.",
  ] },
  { id: "animate", category: "Animations", title: "Add an entrance or exit", steps: [
    "Select a video or image clip and expand Animations in Properties. Choose Regular animations for an entrance or exit preset, or None, then set lengths on the shared bar: the entrance handle grows from the left, the exit handle from the right, and they cannot cross. Where they meet, drag left to move the entrance or right to move the exit. Arrow keys, − / + and boxes give exact values. Browse Help's Animation catalog for definitions.",
    "For Bounce, set Drop height to choose how far the picture falls. Set Bounciness to 0 for a single landing. Raise it for higher rebounds and, at higher settings, more bounces. If the phase is too short, increase its length.",
    "For Zoom in, Starting scale (%) sets the first size. For Zoom out, Ending scale (%) sets the last size. Use 0% to start or finish invisible, 80% for a subtle change or 100% to keep the edited size.",
    "Apply animations saves the draft; Cancel animation draft restores the applied choices; Remove animations clears both ends. Animations support autosave and Undo/Redo, respect track locks and preserve static appearance, clip speed and audio.",
    "Speed, Appearance and Zoom save when you release a slider, leave a box or press Enter. Open sections stay open after saving until you select another clip. The transport playback speed is preview-only and is not exported.",
  ] },
  { id: "timing", category: "Animations", title: "Set animation length and easing", steps: [
    "Length is a percentage of the clip, so it rescales when you trim or change speed. Entrance plus exit can use up to 100%; each slider stops where the other leaves off. Regular animations default to about 0.5 seconds; custom animations default to one-sixth of the clip per phase. Properties shows the resulting seconds and frames; very short results are flagged and not shown. Zoom and Pop scale relative to the edited clip. Slide at 100% clears the canvas in the chosen direction. Fade is relative to the edited opacity. Easing controls timing within a phase. Bounce has its own physical curve.",
    "When you split a timeline clip, the first part keeps the entrance and the second keeps the exit. Each effect keeps its duration where it fits. Older projects with fixed-length animations still open; applying them again saves a percentage.",
    "Preview scrubbing and original-source export use the same clip-local timing. Animations finish on the last included frame. Animations stay per clip: when one clip ends with an exit, the next simply plays its own entrance (or appears). In Properties → Animations, choose Custom animations and a saved design. Preview entrance or Preview exit pauses at the start of that phase. Play or scrub to see it over the other tracks. End preview restores the saved animation. Only Apply animations changes the project. Between-clip crossfades are not available yet.",
  ] },
  { id: "lab", category: "Animations", title: "Create and save a Motion Lab design", steps: [
    "Open Motion Lab with or without a selected clip. Its built-in sample is independent of your footage. Choose a layout, select a region and choose entrance and exit effects, then play the preview. Scrub or step through the preview, loop it or change preview speed. Undo and Redo inside Motion Lab affect layout and region edits only. Open Library on smaller screens to save a design.",
    "In Motion Lab, choose an entrance or exit, then + Add effect. Shake and Tint can run together. The percentage controls how much of the phase uses the effect. Save the design and apply it in Properties to include the effects in playback and export. A phase needs at least two frames. Removing the phase also removes its effects.",
    "To reuse the design in the creator, enter a name and choose Save as new. Select a saved design and choose Load design; edit its name or effects and choose Save changes. Changing layouts with assigned effects and deleting a design require confirmation. If a save is unconfirmed, reload the library to reconcile it while keeping the draft. The library stays in local engine data; clearing that data deletes it.",
  ] },
  { id: "custom", category: "Animations", title: "Apply a saved design to a clip", steps: [
    "Choose Custom animations and select a design from the automatically loaded list. Refresh designs checks for library updates. Use the same shared bar, buttons or boxes to set entrance and exit percentages across regions, then choose Apply animations. Only phases used by the design have handles. The project stores its own snapshot, so changing or deleting the library design does not change the clip. Switching type is only a draft until Apply; applying replaces the previous animation, and Undo restores it.",
    "Custom animations divide the project canvas after clip crop, placement, opacity and zoom. Transparent areas reveal lower tracks; audio is unchanged. Preview uses a canvas capped at 960 pixels on its longest side and may be slower or less frame-accurate than export. If it cannot draw, an error is shown and the normal clip preview is used. Other playback experiments are paused while the project contains custom animations.",
  ] },
  { id: "presets", category: "Animations", title: "Share and import animation presets", steps: [
    "To export an editable preset in the desktop app, select a saved design in Motion Lab’s Library and choose Export preset. If the selected design has unsaved edits, choose Save first to include them or Export saved version to leave your draft alone. Keep the .ubeanim extension. The file contains animation settings without source media or project timing.",
    "Choose Import preset in the desktop Library to review a .ubeanim file. Play or scrub the sample, inspect the region settings and check for naming conflicts. Close review to cancel or choose Add to library to save a separate design. Open design switches away from your draft after any discard prompt. If saving is unconfirmed, use Check library before trying again.",
  ] },
  { id: "outputs", category: "Export", title: "Choose video and subtitle output", steps: [
    "When Include MP4 is selected, Export uses original sources, saved clip speed and appearance, and sound from unmuted video and audio tracks. Proxies do not lower final export quality.",
    "Check Selected output (Next export after an attempt) for file count, video duration, burned subtitle cues and separate SRT files. Files go into the project’s exports folder. Visible Text titles stay in the video even when Burn in captions is off. For subtitles alone, choose a subtitle file option and clear Include MP4.",
    "An audio-only timeline exports as an MP4 with a black picture, not a standalone audio file. If all audio tracks with clips are muted, select Unmute on one of those tracks in the timeline to enable Export.",
  ] },
  { id: "burn", category: "Export", title: "Burn in subtitles or save SRT files", steps: [
    "In Export, choose Combined SRT or One SRT per track and review each track. Clear Include MP4 for subtitles alone. The separate single-lane Export SRT shortcut downloads saved cues. Check your downloads; requesting a download is not proof the file was saved. SRT uses millisecond times, so extreme frame rates may not round-trip every frame. Blank lines inside a cue cannot be preserved in SRT; edit them before exporting.",
    "For a separate file, check Include in SRT for each track you want. Including a Text track in SRT leaves its visible titles in the video.",
    "With Include MP4 on, enable Burn in captions to draw subtitles permanently above visible Text. It starts off. Where track choices appear, check Burn into MP4 for each subtitle track you want. These choices are independent of Include in SRT.",
    "Leave Burn in captions off to keep subtitles out of the picture. Visible Text still appears. Burned cues can extend the video over black with silence. To export video, include media or visible Text as well.",
    "Use the desktop app to burn in Subtitle tracks. Saved text colors carry over. Older single-lane captions use white, bottom-centered text with a dark shadow.",
    "Check a short export for font fallback and wrapping. Custom FFmpeg installations need the ass filter for legacy captions and Text rendering.",
    "When burning in captions, a lower frame rate can skip short cues. Expand Affected captions to see their project times. Use project rate keeps them without changing the timeline. Export with warnings continues at the chosen rate. If review expires, check the refreshed settings before starting again.",
  ] },
  { id: "quality", category: "Export", title: "Choose resolution, frame rate and quality", steps: [
    "Choose MP4/H.264 output frame rate (including 60 fps), project size or aspect-preserving 720p/1080p/4K, and Smaller file/Standard/High quality. The summary shows actual even-pixel dimensions. Defaults keep the project rate/size and Standard quality.",
    "Output settings do not change saved edits. Higher fps repeats/drops frames, not motion interpolation; upscaling adds pixels, not source detail. Portrait and square projects retain their shape. Quality affects file size but is not a size guarantee.",
    "Settings freeze while export is starting, running or unconfirmed. Recovered status shows that attempt's actual output settings. After completion, form changes apply only to your next explicit export; reopening Export resets the form.",
  ] },
  { id: "results", category: "Export", title: "Find files and check export status", steps: [
    "Last attempt describes the previous job. Next export shows your new choices. For a recovered job without confirmed output choices, check the completed file list before starting another export.",
    "Resolve uncertain saves and missing media before exporting. Use a short export to check timing, pitch and appearance before rendering a long project.",
    "If the start reply is lost, Check export status rather than starting again. If progress updates fail, Retry status check; the displayed percentage is only the last confirmed value.",
  ] },
  { id: "cancel", category: "Export", title: "Cancel or recover a failed export", steps: [
    "Cancel export requests cancellation; wait for the matching cancelled result and cleanup. If its reply is lost, check status before repeating cancellation. A finished render may win a cancellation race.",
    "Failed-render notices explain causes where known and keep technical details collapsed. Cleanup leftovers are not verified exports. Unknown failures create local development follow-ups without paths or raw messages.",
  ] },
  { id: "save", category: "Troubleshooting", title: "Check whether your edit is saved", steps: [
    "Project format information names a project loaded from an older save format; it is not an edit failure. Dismiss migration notice hides it for this open session only, without saving or changing compatibility. Reopening a still-older-format project shows the notice again.",
    "Confirmed changes autosave. Wait for Autosaved; Save unconfirmed is not proof of success or failure.",
    "Editing properties means a Speed, Volume, Appearance or Zoom value is still a draft. Editing text, Editing crop or Editing caption indicates an unfinished edit. Change not applied means a value needs correction or the edit was not confirmed. Check the Properties warning and correct the value before leaving the clip. Save and recovery messages take priority in the header.",
  ] },
  { id: "recover", category: "Troubleshooting", title: "Recover a missing save confirmation", steps: [
    "If confirmation is lost, use Check whether edit saved. Do not send the same edit again while its result is unknown.",
    "If the receipt cannot be recovered, Load saved project for review. Inspect your last edit, then explicitly continue editing. This clears session Undo/Redo history.",
    "Retry edit is only offered after a confirmed save failure. Check disk space and folder permissions first. Error details contains technical information.",
    "A recovered backup may omit recent edits. Review it before editing; the next successful edit repairs the main project file.",
  ] },
  { id: "offline", category: "Troubleshooting", title: "Recover missing files or a partial import", steps: [
    "If only some files import, keep the successful assets and retry only failed files. If confirmation is lost, Check import result; Load Assets for review only if needed, then explicitly continue after checking which files are already present.",
    "Keep referenced original files available. If an asset is offline, right-click it and choose Relink, then select the matching original rather than another encode.",
  ] },
  { id: "playback", category: "Troubleshooting", title: "Recover preview playback", steps: [
    "Preview notices distinguish offline media, blocked playback, unsupported formats, decode/network failures and a five-second media readiness or playback-start timeout. Error details stays collapsed until needed.",
    "Use Refresh preview status to check the engine and original files. Relink offline media from Assets. Retry preview or Retry audio reloads playback; press Play yourself afterward.",
    "Unknown playback and optimization failures create local development follow-ups without file paths or raw error text. A preview failure is not proof of export success or failure.",
  ] },
  { id: "proxy", category: "Troubleshooting", title: "Prepare an optimized preview", steps: [
    "Supported originals can play without full-video conversion. Prepare optimized preview is optional; unsupported originals may need it before they can play.",
    "Right-click a video in Assets to prepare, cancel or retry an optimized preview. Its badge shows progress. If preparation finishes during playback, pause to switch. Supported originals play without preparation. Export uses the originals.",
    "If preparation or cancellation confirmation is lost, new job requests pause until status refresh succeeds. Refreshing never resends the job or locks timeline editing by itself.",
  ] },
  { id: "report", category: "Troubleshooting", title: "Create and share a problem report", steps: [
    "Open Help > Report a problem from Projects or the editor. Developer tools and an engine connection are not required. Describe the issue with a title, steps to reproduce, expected behavior and actual behavior; description is optional.",
    "Do not paste tokens, private paths, filenames, personal details, raw logs or media URLs. Your text is not automatically sanitized. Only client/available engine versions, time and a new manual report ID are added; unknown engine/build metadata stays unknown. No project data or attachments are collected.",
    "Choose Save report locally. Saved locally - not sent means it stays in this app/browser profile; nobody has received it. Up to ten reports are kept, with no automatic eviction. Clearing profile storage removes them. Leaving the tab or closing Help discards unsaved drafts.",
    "Choose View report to reopen a saved report. Review/redact the sharing text, select and copy it, then manually paste it into this project's GitHub Issues, linked in Help > About. Sharing-text edits are not saved and do not alter the original report. Support is volunteer and best-effort, with no guaranteed response time, fix deadline or commitment to implement requests.",
    "To free a slot, choose Delete selected report and Confirm deletion, or Keep report to cancel. Deletion affects only that local report, not any shared copies, projects or automatic follow-ups. A manual report ID is separate from an automatic follow-up or external issue ID.",
  ] },
  { id: "tools", category: "Advanced", title: "Enable developer tools and timing traces", steps: [
    "Regular users can leave developer tools off. In Help > Errors & troubleshooting, enable Show developer tools, then close Help. The preference is remembered in this browser profile; it does not change a project.",
    "In the editor, choose Developer tools in the status bar to open the bottom dock. Development builds include Experiments and Console tabs: enable Preview timing trace in Experiments to see local per-player durations and boundary events in Console. Phases can overlap and nothing is saved or uploaded. There is no Network tab yet.",
    ...(import.meta.env.DEV ? ["In Developer tools > Recorder, choose Start recording, then Add marker at the frame you want to flag. Closing the dock keeps capture running. Stop in the status bar or hide developer tools to stop. Reopen Recorder to review and copy the summary. Capture includes starting settings, clip selections, submitted animations and results, playback, completed timeline scrubs, waits, timeouts and retries. It omits other edits and custom design contents. Reloading or quitting loses the recording."] : []),
    "The conservative final-frame candidate prepares at most one upcoming and one final-frame player, including while paused. It can be combined with short segments, but not experimental final-frame preparation. Optional playback-source preparation adds at most one more player and may use more resources; it is not a hardware recommendation. Preparation may still require buffering. Closing the dock or hiding developer tools does not turn enabled experiments or tracing off; they reset on reload and are unavailable in release builds.",
    "Turn Show developer tools off in Help to hide the section. Normal errors, recovery controls and local recording remain active; hiding does not resolve or delete reports. For a known error with confusing guidance, use Help > Report a problem. Stored fix references and synchronization are planned, not available yet.",
  ] },
  { id: "followups", category: "Advanced", title: "Inspect local follow-ups", steps: [
    "Choose Follow-ups in the dock, then Load local follow-ups. These are historical investigation reports for maintainers/contributors, not proof that a bug is still present. A failed load is not an empty inbox.",
    "Select and copy the sanitized task report. Review what you share, add reproduction steps and expected/actual behavior, then manually paste it into this project's GitHub Issues, linked in Help > About. This does not send anything automatically.",
    "Use the follow-up ID to reference a context group, not a confirmed root cause. Each of the latest five recorded occurrences has its own ID, time, engine app version and optional diagnostic reference. Older reports keep their totals without inventing lost history. Exact source builds are not supplied.",
  ] },
  { id: "experiments", category: "Advanced", title: "Try experimental animation samples", steps: [
    "In source development builds, enable Show developer tools to try Preview transparent regions on a selected clip still. The checkerboard represents transparency, not actual tracks. The experiment resets when the creator closes and does not change the project or saved design.",
    "With developer tools enabled in a source development build, choose Developer tools → Experiments → Open Shake and Tint sample. For each region, use the shared Shake and Tint bars: the left handle sets the entrance and the right handle sets the exit, each as a percentage of its own phase. Drag or use arrow keys; 0% turns that effect off. Only phases with a base animation have handles. Shake moves vertically for horizontal slides and horizontally for other presets. Shake and tint can be combined; short durations use at least two frames and may be hard to see, especially while the picture is offscreen. Entrance effects start at the beginning, exit effects end at the end. Export synthetic sample downloads a three-second MP4 of the geometric sample only. These choices reset when the creator closes or a design is loaded, and are never saved in a project or design. Use regular Motion Lab to save and apply effects to a project.",
  ] },
  { id: "regional", category: "Advanced", title: "Preview a regional design on a clip", steps: [
    "To test a saved design over real tracks in a source development build, select a visual timeline clip, open Developer tools > Experiments, load saved designs and choose Preview on selected clip while paused. Each entrance or exit lasts one-sixth of the clip. This temporarily replaces the clip's applied animation in the preview only; Clear regional preview restores the normal preview. Other playback experiments are switched off while it is active.",
    "The regional preview resets on reload, never edits the project or library and is not included in export. It uses a reduced-resolution canvas and may be slower or less frame-accurate than normal playback. Preview errors restore the normal view and report the failure. Production builds do not offer the experiment.",
  ] },
];

export const FEATURE_GROUPS = [
  { title: "Available", items: [
    "Project creation/opening, autosave, backup recovery, media import and matching-original relinking.",
    "Video, still-image and independent audio rows; clip insertion, movement, trimming, splitting, deletion and session Undo/Redo.",
    "Track names, locks, muting on audio and visual tracks (stacked videos can mix sound), visual compositing, snapping, timeline zoom/Fit and optional playhead following.",
    "Selected-clip static zoom/position/opacity and pitch-preserving 0.25x-4x video/audio speed.",
    "Canvas editing in Preview: select, move and proportional resize with snapping guides, and right-click layer order; Preview placement matches export. Paused handles follow the displayed zoom/animation. Move inside a slide animation before editing its fully offscreen endpoint.",
    "Fit to canvas beside Preview or in the picture's right-click menu centers the original source and resets its base scale to 100%, preserving proportions, crop, opacity and effects. Asymmetric crop stays offset inside that original footprint. Active zoom can still enlarge the picture. Exit Crop mode first. Playback pauses; autosave and Undo/Redo apply.",
    "Canvas aspect ratio above Preview: 16:9, 9:16, 1:1 or 4:3 changes the saved project and export shape, with Undo/Redo. Playback pauses; clips keep their edits and refit. The long edge is retained where possible, rounding down to even exact-ratio dimensions.",
    "Crop: toggle handles beside Preview or from the picture's right-click menu. Drag an edge/corner to preview, release to save one Undo step, or press Escape to cancel. In Properties > Crop, Tab between percentages to preview several edges together. Enter or leaving Crop saves one Undo step. Escape or Cancel crop draft restores the saved crop. Reset crop removes it. Free-form and Project aspect locked modes are shared with the right-click menu; aspect lock applies on the next crop edit and adjusts the other dimension around its center. Crop preserves effects, timing and sound.",
    "While Crop is active, the selected picture and its handles take priority inside the crop rectangle. To select an overlapping title, exit Crop or choose the title on the timeline.",
    "Configurable entrance and exit animations for video/images, duration controls, Undo/Redo and a shared Help animation catalog.",
    "Motion Lab can save local designs with Shake and Tint effects. Apply a copy to a visual clip for preview and export. The desktop Library can import and export editable .ubeanim presets.",
    "Subtitle tracks support overlapping lines, text color, optional MP4 burn-in and separate SRT delivery. Visible Text titles stay in the picture.",
    "Appearance settings include dark, light and system themes, accent colors and tooltips.",
    "Multiple non-overlapping zoom ranges per visual clip, with four easing modes, source-relative Preview focus picking, live timeline editing and matching export.",
    "Split audio: move a video clip's sound onto an independent audio-track clip in one undoable step.",
    "Direct supported-original preview, optional optimized previews with prepare/cancel/retry, and original-source MP4 export.",
    "Previous/Next frame transport buttons and Left/Right arrow shortcuts: pause and step one project frame without changing saved edits.",
    "MP4/H.264 export settings: selectable output fps including 60 and fractional rates, aspect-preserving resolution presets and three quality levels.",
    "Context-aware edit/save, import, preview and export help, partial-import summaries, and temporary local unknown-error development follow-ups.",
    "Offline manual problem reports in Help: save up to ten in the local app/browser profile, review/redact/copy for manual sharing, and explicitly delete. No automatic uploads or synchronization.",
  ] },
  { title: "Available with limitations", items: [
    "Select a saved line on a Subtitle track and open Typography in Properties. Text color affects Preview and burned-in video. Reset color restores the track color or white. SRT files keep plain text and timestamps. The original single caption lane retains its default appearance. New subtitle tracks support simultaneous cues.",
    "Crop trims edges in place without automatically refitting, enlarging or recentering the picture. Enter Crop to enable constraint choices; the menu radio dot and Properties status indicate the selected mode. Move/resize, Appearance and Fit controls are unavailable while Crop mode is active. Pixel rounding can slightly change the locked ratio. Extreme source/project ratios outside the crop limits cannot be locked.",
    "This is a development prototype, not a fully certified editor. Test important edits on copies and check short exports.",
    "Browser codec support, long-video responsiveness and audio drift vary. Preview is not sample-accurate or broad codec/color certification.",
    "Slow-motion splits must fit the whole-frame grid. Clip speed ripples one track only and does not synchronize detached audio.",
    "Undo/Redo is session-local and is cleared by uncertain-edit project review. Error catalog covers edit/save, imports, preview and export, but generic unexpected failures still require investigation.",
  ] },
  { title: "Experimental", items: [
    "Source-development builds offer an off-by-default short-segment preview experiment. It prepares nearby short video groups and, while paused, a small window around the playhead in longer groups. It can be combined with the conservative final-frame candidate; that combination keeps one upcoming and one final-frame player. Long groups return to the existing preview source for playback; unavailable segments also fall back. Preparation consumes temporary disk, memory and CPU. Playback, picture accuracy and audio sync are not certified; export still uses originals. This experiment is unavailable in production.",
    "Source development builds also offer regional playback tests and a separate Shake and Tint sample in Developer tools. Regular Motion Lab effects are available without these experiments.",
  ] },
  { title: "On the roadmap", items: [
    "These features are unavailable. Scope and timing may change.",
    "Between-clip transitions and arbitrary custom keyframe animations.",
    "Free (non-proportional) resize, rotation and animated crop.",
    "Conversational Ollama assistant, confirmed AI action proposals and AI jump-cut candidates.",
    "Reverse playback, speed ramps, automatic caption generation, additional subtitle styling and wider availability of preview segments.",
    "Additional export codecs, hardware encoding, custom dimensions/bitrates and motion interpolation.",
  ] },
] as const;
