import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type AsideSectionProps = {
  title: string;
  children?: ReactNode;
  noGap?: boolean;
  /** Small icon beside the title. */
  icon?: LucideIcon;
};

/** One block of a record's side panel, drawn as a soft card with a small caps title. */
export function AsideSection({
  title,
  children,
  noGap,
  icon: Icon,
}: AsideSectionProps) {
  return (
    <section className="mb-3 rounded-2xl border bg-card p-4 text-sm shadow-xs">
      <h3 className="mb-3 flex items-center gap-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
        {Icon ? (
          <span className="grid size-6 place-items-center rounded-lg bg-muted text-foreground/70">
            <Icon className="size-3.5" />
          </span>
        ) : null}
        {title}
      </h3>
      <div className={cn("flex flex-col", { "gap-1": !noGap })}>{children}</div>
    </section>
  );
}

/** A label / value row inside an AsideSection (labels in one column, values aligned in the next). */
export function InfoRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[96px_1fr] items-baseline gap-x-3 border-b border-dashed py-1.5 last:border-0 last:pb-0 first:pt-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm break-words">{children}</dd>
    </div>
  );
}
