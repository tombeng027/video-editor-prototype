import type { MenuAction } from "./CommandMenu.js";
import { CommandMenu } from "./CommandMenu.js";
import { ChevronDown, Ellipsis } from "lucide-react";

export function TrackMenu({ disabled, manage, actions }: { disabled?: boolean; manage?: string; actions: MenuAction[] }) {
  return <CommandMenu disabled={!!disabled} label={manage ?? "Add track"} actions={actions}
    className={manage ? "track-icon" : ""}>
    {manage ? <Ellipsis size={16} aria-hidden="true" /> : <><span>Add track</span> <ChevronDown size={12} aria-hidden="true" /></>}
  </CommandMenu>;
}
