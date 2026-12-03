import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Where one step of the track stands. */
export type StationState = "done" | "working" | "failed" | "empty";

const NODE: Record<StationState, string> = {
  done: "bg-teal-600 ring-4 ring-teal-600/15 dark:bg-teal-300 dark:ring-teal-300/15",
  working:
    "border-2 border-indigo-500 border-t-transparent animate-spin dark:border-indigo-300 dark:border-t-transparent",
  failed:
    "bg-rose-500 ring-4 ring-rose-500/15 dark:bg-rose-400 dark:ring-rose-400/15",
  empty: "border border-muted-foreground/40 bg-card",
};

interface StationProps {
  state: StationState;
  /** The line down to the next step lights up when this step and the next one are both done. */
  lineLit?: boolean;
  last?: boolean;
  title: string;
  /** Short state text beside the title ("Ready, 9 Nov"). */
  meta: ReactNode;
  /** Small actions on the right of the title line. */
  actions?: ReactNode;
  /** Detail under the title line: progress, review, failure. */
  children?: ReactNode;
}

/**
 * One step of the AxiCore document track (research, SWOT, brochure, proposal): a node on a thin vertical line,
 * the step name, its state and its actions. The steps feed each other, so they are drawn as one sequence.
 */
export const Station = ({
  state,
  lineLit,
  last,
  title,
  meta,
  actions,
  children,
}: StationProps) => (
  <li className="relative grid grid-cols-[20px_1fr] gap-x-3">
    {!last ? (
      <span
        aria-hidden
        className={cn(
          "absolute top-5 bottom-0",
          lineLit
            ? "left-[9px] w-0.5 bg-teal-600 dark:bg-teal-300"
            : "left-[9.5px] w-px bg-border",
        )}
      />
    ) : null}
    <span className="relative flex h-5 items-center justify-center">
      <span className={cn("block size-2.5 rounded-full", NODE[state])} />
    </span>
    <div className={cn("min-w-0", !last && "pb-5")}>
      <div className="flex min-h-5 items-center gap-2">
        <span className="text-sm leading-5 font-medium">{title}</span>
        <span className="min-w-0 grow truncate text-xs leading-5 text-muted-foreground tabular-nums">
          {meta}
        </span>
        {actions ? (
          <span className="flex shrink-0 items-center gap-1">{actions}</span>
        ) : null}
      </div>
      {children ? <div className="mt-2">{children}</div> : null}
    </div>
  </li>
);

/** A small text action inside a station ("PDF", "Open", "Approve"). */
export const StationLink = ({
  children,
  className,
  ...props
}: React.ComponentProps<"a">) => (
  <a
    {...props}
    className={cn(
      "rounded px-1.5 py-0.5 text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline",
      className,
    )}
  >
    {children}
  </a>
);

/** The station's main action button: outlined, squared-off, quiet until hovered. */
export const STATION_BUTTON =
  "inline-flex h-7 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium text-foreground transition-colors hover:border-foreground/50 hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50";
