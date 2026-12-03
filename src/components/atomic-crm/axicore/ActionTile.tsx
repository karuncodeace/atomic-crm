import type { LucideIcon } from "lucide-react";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

interface ActionTileProps {
  icon: LucideIcon;
  label: string;
  /** Shorter visible text (the accessible name stays the full label). */
  text?: string;
  starting: boolean;
  /** The main action of the panel gets the filled look. */
  primary?: boolean;
  onClick: () => void;
}

/** A start button of the AxiCore panel: quiet, icon + label, same height as its neighbour. */
export const ActionTile = ({
  icon: Icon,
  label,
  text,
  starting,
  primary,
  onClick,
}: ActionTileProps) => (
  <button
    type="button"
    aria-label={label}
    disabled={starting}
    onClick={onClick}
    className={cn(
      "inline-flex h-9 min-w-0 items-center justify-center gap-2 rounded-lg px-3 text-xs font-medium transition-colors",
      "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-60",
      primary
        ? "bg-foreground text-background hover:bg-foreground/90"
        : "border bg-transparent hover:bg-muted",
    )}
  >
    {starting ? (
      <Loader2 className="size-3.5 shrink-0 animate-spin" />
    ) : (
      <Icon className="size-3.5 shrink-0" />
    )}
    <span className="truncate">{text ?? label}</span>
  </button>
);
