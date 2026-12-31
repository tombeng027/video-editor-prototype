import { useRef, useState } from "react";
import { Clapperboard, Film, PanelsTopLeft, ListVideo, Captions, WandSparkles, FileOutput,
  LifeBuoy, Wrench, Scissors, Play, FolderPlus, Import, Search } from "lucide-react";
import { GUIDE_CATEGORIES, HELP_GUIDES, type GuideCategory } from "../helpContent.js";

const icons = {
  "Getting started": Clapperboard, Workspace: PanelsTopLeft, Timeline: ListVideo,
  "Video & audio": Film, "Text & subtitles": Captions, Animations: WandSparkles,
  Export: FileOutput, Troubleshooting: LifeBuoy, Advanced: Wrench,
};

function GuideVisual({ id }: { id: string }) {
  if (id === "first") return <div className="guide-start">
    <span className="guide-pao" aria-hidden="true" />
    <div><strong>From a clip to your first MP4</strong>
      <div className="guide-flow" aria-hidden="true">
        <span><FolderPlus />Create</span><span><Import />Import</span>
        <span><Play />Preview</span><span><FileOutput />Export</span>
      </div>
    </div>
  </div>;
  if (id === "split") return <figure className="guide-split">
    <div aria-hidden="true"><span>Clip</span><Scissors size={18} /><span>Left</span><span>Right</span></div>
    <figcaption>Split at the playhead to make two adjacent clips.</figcaption>
  </figure>;
  if (id === "burn" || id === "srt") return <p className="guide-note">
    <strong>Check the track type.</strong> Visible Text stays in the picture. Subtitles can be burned in or delivered separately.</p>;
  if (id === "recover") return <p className="guide-note">Check the previous edit’s status before sending it again.</p>;
  return null;
}

export function HelpGuides() {
  const [category, setCategory] = useState<GuideCategory>("Getting started");
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const searching = terms.length > 0;
  const guides = HELP_GUIDES.filter(guide => {
    if (!searching) return guide.category === category;
    const text = [guide.title, guide.category, ...guide.steps].join(" ").toLowerCase();
    return terms.every(term => text.includes(term));
  });
  return <div className="guide-browser">
    <div className="guide-search">
      <Search size={17} aria-hidden="true" />
      <input ref={search} type="search" aria-label="Search guides" placeholder="Search all guides, e.g. split or SRT"
        value={query} onChange={event => setQuery(event.target.value)} />
      {query && <button type="button" onClick={() => { setQuery(""); search.current?.focus(); }}>Clear</button>}
    </div>
    <nav className="guide-nav" aria-label="Guide categories">
      {GUIDE_CATEGORIES.map(name => {
        const Icon = icons[name];
        return <button key={name} aria-current={!searching && name === category ? "page" : undefined}
          onClick={() => { setCategory(name); setQuery(""); }}>
          <Icon aria-hidden="true" size={16} />{name}
        </button>;
      })}
    </nav>
    <select className="guide-select" aria-label="Guide category" value={searching ? "" : category}
      onChange={event => { setCategory(event.target.value as GuideCategory); setQuery(""); }}>
      {searching && <option value="" disabled>Search results</option>}
      {GUIDE_CATEGORIES.map(name => <option key={name}>{name}</option>)}
    </select>
    <div className="guide-results" key={searching ? "results" : category}>
      <h2>{searching ? "Search results" : category}</h2>
      <p role="status">{guides.length} {guides.length === 1 ? "guide" : "guides"}{searching ? " across all categories" : ""}</p>
      {!guides.length && <p>Try a shorter term, such as “trim”, “zoom” or “captions”.</p>}
      {guides.map(guide => <details key={guide.id} open={!searching && guide.id === "first"}>
        <summary tabIndex={0}>{guide.title}{searching && <small>{guide.category}</small>}</summary>
        <GuideVisual id={guide.id} />
        <ol>{guide.steps.map(step => <li key={step}>{step}</li>)}</ol>
      </details>)}
    </div>
  </div>;
}
