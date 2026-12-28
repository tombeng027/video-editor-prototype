import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { FolderOpen, Monitor, Smartphone, Square, X } from "lucide-react";
import type { ProjectResponse } from "@ve/schema";
import { getBridge } from "../desktop.js";
import type { EngineConfig } from "../engine.js";
import { createProject, getDefaultFolder } from "../projectApi.js";
import { useProjectOperation } from "../useProjectOperation.js";
import { Modal } from "./Modal.js";
import {
  DEFAULT_FPS_INDEX,
  FPS_PRESETS,
  RESOLUTION_PRESETS,
  projectFolderFor,
  validateNewProject,
  type NewProjectForm,
} from "../presets.js";

type Props = {
  config: EngineConfig;
  onCancel: () => void;
  onCreated: (response: ProjectResponse) => void;
};

const canvasShapes = [
  { label: "Landscape", ratio: "16:9", Icon: Monitor },
  { label: "Portrait", ratio: "9:16", Icon: Smartphone },
  { label: "Square", ratio: "1:1", Icon: Square },
] as const;
const shapeFor = ({ width, height }: typeof RESOLUTION_PRESETS[number]) =>
  width === height ? "Square" : width > height ? "Landscape" : "Portrait";

export function NewProjectDialog({ config, onCancel, onCreated }: Props) {
  const [form, setForm] = useState<NewProjectForm>({
    name: "Untitled project",
    folder: "",
    fpsIndex: DEFAULT_FPS_INDEX,
    matchFirstImport: false,
    resolutionIndex: 0,
  });
  const [error, setError] = useState<string | null>(null);
  const [locationWarning, setLocationWarning] = useState<string | null>(null);
  const [loadingLocation, setLoadingLocation] = useState(false);
  const operation = useProjectOperation(config, onCreated);
  const busy = operation.busy;
  const [picking, setPicking] = useState(false);
  const pending = useRef(false);
  const locationEdited = useRef(false);
  const locationRequest = useRef(0);
  const pickFolder = getBridge()?.pickFolder;
  const lastResolution = useRef(new Map<string, number>());
  const shape = shapeFor(RESOLUTION_PRESETS[form.resolutionIndex]!);

  // Start in the app's sample-projects folder unless the user already typed a location.
  const loadDefaultFolder = useCallback(async () => {
    const request = ++locationRequest.current;
    setLoadingLocation(true);
    const result = await getDefaultFolder(config);
    if (request !== locationRequest.current) return;
    setLoadingLocation(false);
    if (result.ok) {
      setLocationWarning(null);
      if (!pending.current && !operation.locked.current && !locationEdited.current) setForm((f) => (f.folder ? f : { ...f, folder: result.data.folder }));
    } else {
      setLocationWarning(`[${result.code}] Could not load the default location: ${result.message} Choose a location manually or retry.`);
    }
  }, [config, operation.locked]);

  useEffect(() => {
    void loadDefaultFolder();
    return () => { locationRequest.current++; };
  }, [loadDefaultFolder]);

  const update = <K extends keyof NewProjectForm>(key: K, value: NewProjectForm[K]) => {
    if (pending.current || operation.locked.current) return;
    if (key === "folder") locationEdited.current = true;
    setForm((f) => ({ ...f, [key]: value }));
  };

  const browse = async () => {
    if (pending.current || operation.locked.current || !pickFolder) return;
    pending.current = true;
    setPicking(true);
    setError(null);
    try {
      const parent = await pickFolder("Choose where to create the project");
      if (parent) {
        locationEdited.current = true;
        setForm((f) => ({ ...f, folder: parent }));
      }
    } catch (error) {
      setError(`[FOLDER_PICK_FAILED] ${error instanceof Error ? error.message : "Could not choose a folder."} Enter a location manually or retry.`);
    } finally {
      pending.current = false;
      setPicking(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (pending.current || operation.locked.current) return;
    const problem = validateNewProject(form);
    if (problem) return setError(problem);
    setError(null);
    const res = RESOLUTION_PRESETS[form.resolutionIndex]!;
    await operation.start((attemptId) => createProject(config, {
      attemptId,
      folder: projectFolderFor(form.folder, form.name),
      name: form.name.trim(),
      fps: FPS_PRESETS[form.fpsIndex]!.value,
      width: res.width,
      height: res.height,
      fpsFromFirstImport: form.matchFirstImport,
    }));
  };

  const cancel = () => {
    if (!pending.current && !operation.locked.current) onCancel();
  };

  const chooseShape = (label: string) => {
    if (shape === label) return;
    const index = lastResolution.current.get(label) ?? RESOLUTION_PRESETS.findIndex(r => shapeFor(r) === label);
    if (index >= 0) update("resolutionIndex", index);
  };

  return (
    <Modal label="New project" dismissible={!busy && !picking} onClose={cancel}>
      <form className="modal-form new-project" aria-busy={busy || picking} onSubmit={(e) => void submit(e)}>
        <header>
          <h2>New project</h2>
          <button type="button" disabled={busy || picking} onClick={cancel} aria-label="Close new project">
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <fieldset disabled={busy || picking}>
          <label>
            Name
            <input value={form.name} onChange={(e) => update("name", e.target.value)} data-modal-initial-focus />
          </label>
          <div className="project-location">
            <label htmlFor="project-location">Location</label>
            <div className="row">
              <input
                id="project-location"
                value={form.folder}
                placeholder="Parent folder, e.g. C:\Videos"
                onChange={(e) => update("folder", e.target.value)}
              />
              {pickFolder && <button type="button" onClick={() => void browse()}>
                <FolderOpen size={16} aria-hidden="true" /> Browse…
              </button>}
            </div>
            {form.folder.trim() && form.name.trim() &&
              <span className="muted">Project folder · {projectFolderFor(form.folder, form.name)}</span>}
          </div>
          {!form.folder.trim() && locationWarning && (
            <div role="status" className="error">
              {locationWarning}{" "}
              <button type="button" disabled={loadingLocation} onClick={() => void loadDefaultFolder()}>
                {loadingLocation ? "Retrying default location..." : "Retry default location"}
              </button>
            </div>
          )}
          <div role="group" aria-labelledby="project-canvas">
            <span id="project-canvas">Canvas</span>
            <div className="canvas-shapes">
              {canvasShapes.map(({ label, ratio, Icon }) => (
                <button key={label} type="button" aria-pressed={shape === label} onClick={() => chooseShape(label)}>
                  <Icon size={22} aria-hidden="true" />
                  <span>{label} <small>{ratio}</small></span>
                </button>
              ))}
            </div>
          </div>
          <div className="project-video-settings">
            <label>
              Resolution
              <select value={form.resolutionIndex} onChange={(e) => {
                const index = Number(e.target.value);
                lastResolution.current.set(shapeFor(RESOLUTION_PRESETS[index]!), index);
                update("resolutionIndex", index);
              }}>
                {RESOLUTION_PRESETS.map((r, i) => (
                  <option key={r.label} value={i}>{r.label}</option>
                ))}
              </select>
            </label>
            <label>
              Frame rate
              <select value={form.fpsIndex} onChange={(e) => update("fpsIndex", Number(e.target.value))}>
                {FPS_PRESETS.map((f, i) => (
                  <option key={f.label} value={i}>{f.label} fps</option>
                ))}
              </select>
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={form.matchFirstImport}
              onChange={(e) => update("matchFirstImport", e.target.checked)}
            />
            Match frame rate to the first imported video
          </label>
        </fieldset>
        {operation.phase === "pending" && <p role="status">Creating project... Please wait. Creation cannot be cancelled once submitted.</p>}
        {(operation.phase === "unknown" || operation.phase === "checking") && <p role="status">Creation outcome is unconfirmed. Check this attempt before retrying or leaving.</p>}
        {picking && <p role="status">Choosing a folder...</p>}
        {error && <p role="alert" className="error">{error}</p>}
        {operation.error && <p role="alert" className="error">{operation.error}</p>}
        <div className="actions">
          {(operation.phase === "unknown" || operation.phase === "checking") && <button type="button" disabled={operation.phase === "checking"} onClick={() => void operation.check()}>Check project operation</button>}
          <button type="button" onClick={cancel} disabled={busy || picking}>Cancel</button>
          <button type="submit" className="primary" disabled={busy || picking}>{busy ? "Creating..." : "Create"}</button>
        </div>
      </form>
    </Modal>
  );
}
