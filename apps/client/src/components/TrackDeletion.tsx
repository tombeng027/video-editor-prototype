import { useState } from "react";
import { createPortal } from "react-dom";
import type { Command, Project } from "@ve/schema";
import { Modal } from "./Modal.js";

type Deletion = Extract<Command, { type: "DeleteTimedTextTrack" }>;

export function useTrackDeletion(project: Project, disabled: boolean, submit: (command: Deletion) => void) {
  const [pending, setPending] = useState<{ name: string; command: Deletion; owner: Project }>();
  const close = () => setPending(undefined);
  function request(kind: Deletion["kind"], trackId: string, name: string, count: number) {
    if (disabled || !count) return;
    setPending({ name, owner: project, command: { type: "DeleteTimedTextTrack", kind, trackId, count,
      projectId: project.id, updatedAt: project.updatedAt } });
  }
  const dialog = pending && createPortal(<Modal label="Delete track" dismissible onClose={close}>
    <h2>Delete “{pending.name}”?</h2>
    <p>This removes the track and {pending.command.count} {pending.command.kind} {pending.command.count === 1 ? "clip" : "clips"}.
      Other tracks and source files stay intact. Undo restores the entire track.</p>
    {pending.owner !== project && <p role="alert">The project changed. Cancel and review the track again.</p>}
    <div className="modal-actions">
      <button type="button" data-modal-initial-focus onClick={close}>Cancel</button>
      <button type="button" className="delete-track" disabled={disabled || pending.owner !== project}
        onClick={() => { close(); submit(pending.command); }}>Delete track</button>
    </div>
  </Modal>, document.body);
  return { request, dialog };
}
