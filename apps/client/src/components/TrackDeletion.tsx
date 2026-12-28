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
  const dialog = pending && <TrackDeletionDialog name={pending.name} count={pending.command.count}
    kind={pending.command.kind} stale={pending.owner !== project} disabled={disabled}
    close={close} confirm={() => submit(pending.command)} />;
  return { request, dialog };
}

export function TrackDeletionDialog({ name, count, kind, stale, disabled, close, confirm, links = [] }: {
  links?: { name: string; count: number; blocked: boolean }[];
  name: string; count: number; kind: string; stale: boolean; disabled: boolean;
  close: () => void; confirm: () => void;
}) {
  return createPortal(<Modal label="Delete track" dismissible onClose={close}>
    <h2>Delete “{name}”?</h2>
    <p>This removes the track and {count} {kind} {count === 1 ? "clip" : "clips"}.
      Source files stay intact. Undo restores the entire track.</p>
    {links.length > 0 && <>
      <p>These clips will stay in place and lose their links to the deleted track. Undo restores the links.</p>
      <ul>{links.map(({ name, count, blocked }, index) => <li key={index}>{name} — {count} {count === 1 ? "clip" : "clips"}
        {blocked && <strong> (locked, unlock before deleting)</strong>}</li>)}</ul>
    </>}
    {stale && <p role="alert">The project changed. Cancel and review the track again.</p>}
    <div className="modal-actions">
      <button type="button" data-modal-initial-focus onClick={close}>Cancel</button>
      <button type="button" className="delete-track" disabled={disabled || stale || links.some(link => link.blocked)}
        onClick={() => { close(); confirm(); }}>Delete track</button>
    </div>
  </Modal>, document.body);
}
