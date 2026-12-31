import type { ComponentPropsWithoutRef } from "react";

type Props = Omit<ComponentPropsWithoutRef<"button">, "aria-label" | "title"> & {
  label: string;
  description: string;
  disabledReason: string;
};

// Preserve a focusable explanation even for a disabled native button.
export function TooltipButton({ label, description, disabledReason, disabled = false, ...props }: Props) {
  const hint = disabled ? disabledReason : description;
  return <span className="tooltip-anchor" data-hint={hint} role={disabled ? "group" : undefined}
    tabIndex={disabled ? 0 : undefined} aria-label={disabled ? `${label} unavailable` : undefined}
    aria-description={disabled ? hint : undefined}>
    <button {...props} type="button" disabled={disabled} aria-label={label}
      aria-description={disabled ? undefined : hint} />
  </span>;
}
