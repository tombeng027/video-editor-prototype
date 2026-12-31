import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Menu } from "lucide-react";
import type { HealthResult } from "../engine.js";
import { CommandMenu, type MenuAction } from "./CommandMenu.js";
import { HelpDialog } from "./HelpDialog.js";
import { SettingsDialog } from "./SettingsDialog.js";

export type ShellCommand = MenuAction & { id: string; group: "Tools" | "View" | "Application" };

// Workspace owners supply their own guarded actions. Only secondary commands
// move into the menu, so navigation and export keep their draft handling.
export function ApplicationHeader({ health, locked = false, commands = [], navigation, identity, primary, output }: {
  health: HealthResult | null; locked?: boolean; commands?: ShellCommand[];
  navigation?: ReactNode; identity: ReactNode; primary?: ReactNode; output?: ReactNode;
}) {
  const [dialog, setDialog] = useState<"help" | "settings" | null>(null);
  const actions: ShellCommand[] = [
    ...commands,
    { id: "settings", group: "Application", label: "Settings", disabled: locked, run: () => setDialog("settings") },
    { id: "help", group: "Application", label: "Help", disabled: locked, run: () => setDialog("help") },
  ];
  const space = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  useLayoutEffect(() => {
    const slot = space.current!, labels = measure.current!;
    if (typeof ResizeObserver === "undefined") return;
    const fit = () => setOverflow(labels.offsetWidth > slot.clientWidth);
    const observer = new ResizeObserver(fit);
    observer.observe(slot);
    observer.observe(labels);
    fit();
    return () => observer.disconnect();
  }, []);
  return <>
    <header className="topbar">
      {navigation}
      <div className="shell-identity">{identity}</div>
      {primary}
      <div className="shell-secondary" ref={space}>
        <div className="shell-labels" ref={measure} aria-hidden="true">
          {actions.map(action => <span key={action.id} data-label={action.label} />)}
        </div>
        {overflow
          ? <CommandMenu label="Application menu" className="shell-menu" actions={actions}>
            <Menu size={17} aria-hidden="true" />
          </CommandMenu>
          : actions.map(action => <button type="button" key={action.id} id={`toggle-${action.id}`}
            data-group={action.group} data-hint={action.title} disabled={action.disabled} onClick={action.run}>
            {action.label}
          </button>)}
      </div>
      {output}
    </header>
    {dialog === "help" && <HelpDialog health={health} onClose={() => setDialog(null)} />}
    {dialog === "settings" && <SettingsDialog onClose={() => setDialog(null)} />}
  </>;
}
