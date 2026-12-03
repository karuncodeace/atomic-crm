import type { LucideIcon } from "lucide-react";
import { ArrowUpRight, Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

interface ActionTileProps {
  icon: LucideIcon;
  label: string;
  caption: string;
  starting: boolean;
  /** Tailwind classes for the icon chip (colour per document kind). */
  tone: string;
  onClick: () => void;
}

/**
 * One start button of the AxiCore panel, drawn as a tile: icon chip, label, a short caption and an arrow that moves
 * on hover. Its accessible name is the label alone.
 */
export const ActionTile = ({
  icon: Icon,
  label,
  caption,
  starting,
  tone,
  onClick,
}: ActionTileProps) => (
  <button
    type="button"
    aria-label={label}
    disabled={starting}
    onClick={onClick}
    className={cn(
      "group relative flex min-w-0 flex-col items-start gap-2 overflow-hidden rounded-xl border bg-background/70 p-3 text-left",
      "transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      "disabled:pointer-events-none disabled:opacity-70",
    )}
  >
    <span className="flex w-full items-center justify-between">
      <span
        className={cn(
          "grid size-8 place-items-center rounded-lg ring-1 ring-inset transition-transform duration-200 group-hover:scale-110",
          tone,
        )}
      >
        {starting ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Icon className="size-4" />
        )}
      </span>
      <ArrowUpRight className="size-3.5 text-muted-foreground transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
    </span>
    <span className="w-full min-w-0">
      <span className="block truncate text-xs leading-4 font-semibold">
        {label}
      </span>
      <span className="block truncate text-[11px] leading-4 text-muted-foreground">
        {caption}
      </span>
    </span>
  </button>
);
