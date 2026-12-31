import { useState } from "react";
import { regionalDurationError, regionalAnimationFromDesign, type AnimationLibrary, type CreatorDesign, type Project } from "@ve/schema";
import { clipDuration, findClip } from "@ve/timeline-core";
import type { PlayheadClock } from "../clock.js";
import type { EngineConfig } from "../engine.js";
import { getAnimationLibrary } from "../projectApi.js";
import { useClockState } from "../useClock.js";
import type { RegionalPreview } from "./RegionalClipPreview.js";

export function RegionalPreviewControls({ config, project, clock, selectedClipId, preview, onPreview, onClear }: {
  config: EngineConfig;
  project: Project;
  clock: PlayheadClock;
  selectedClipId: string | null;
  preview: RegionalPreview | null;
  onPreview: (clipId: string, design: CreatorDesign) => void;
  onClear: () => void;
}) {
  const [library, setLibrary] = useState<AnimationLibrary | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { playing } = useClockState(clock);
  const selected = library?.designs.find((design) => design.id === selectedId);
  const found = selectedClipId ? findClip(project, selectedClipId) : undefined;
  const asset = found && project.assets.find((item) => item.id === found.clip.assetId);
  const visual = found && found.track.kind !== "audio" && asset && asset.kind !== "audio" ? found.clip : undefined;
  const tooShort = visual && Math.round(clipDuration(visual) / 6) < 2;
  const timingError = selected && visual && regionalDurationError(
    regionalAnimationFromDesign(selected, 100 / 6, 100 / 6), clipDuration(visual));
  const load = async () => {
    setLoading(true);
    setError(null);
    const result = await getAnimationLibrary(config);
    setLoading(false);
    if (!result.ok) {
      setLibrary(null);
      setSelectedId("");
      setError(`Could not load saved designs. ${result.message}`);
      return;
    }
    setLibrary(result.data);
    setSelectedId((id) => result.data.designs.some((design) => design.id === id) ? id : "");
  };
  return <section aria-label="Regional animation experiment">
    <h2>Regional animation experiment</h2>
    <p>Temporarily previews one saved design on a selected visual clip. Each entrance or exit lasts one-sixth
      of the clip. Existing clip animations are replaced only in this preview; the project and export stay unchanged.</p>
    <button type="button" disabled={loading} onClick={() => void load()}>{loading ? "Loading designs..." : "Load saved designs"}</button>
    {error && <p role="alert" className="error">{error}</p>}
    {library && <label>Design for regional preview
      <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
        <option value="">Choose a saved design</option>
        {library.designs.map((design) => <option key={design.id} value={design.id}>{design.name}</option>)}
      </select>
    </label>}
    {library && !library.designs.length && <p>Save a design in Motion Lab first.</p>}
    {!visual && <p>Select a video or image clip on the timeline.</p>}
    {tooShort && <p>The selected clip is too short to show a one-sixth animation over at least two frames.</p>}
    {!tooShort && timingError && <p>{timingError}</p>}
    {playing && <p>Pause playback before starting a regional preview.</p>}
    <button type="button" disabled={!selected || !visual || Boolean(tooShort || timingError) || playing}
      onClick={() => { if (selected && visual) onPreview(visual.id, selected); }}>Preview on selected clip</button>
    {preview && <button type="button" onClick={onClear}>Clear regional preview</button>}
  </section>;
}
