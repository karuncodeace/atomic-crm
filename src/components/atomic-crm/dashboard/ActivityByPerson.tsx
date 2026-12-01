import { cn } from "@/lib/utils";

import { barStyle, longDay, type ChartPerson } from "./activityChart";
import type { DayStats, PersonDayStats } from "./dashboardStats";
import { percent } from "./useDashboardStats";

const EMPTY: PersonDayStats = { id: 0, calls: 0, connected: 0, interested: 0 };

const statsOf = (day: DayStats, person: ChartPerson): PersonDayStats =>
  day.people?.find((entry) => String(entry.id) === String(person.id)) ?? EMPTY;

/**
 * One day with a bar per caller: the faded bar is their calls, the solid
 * part inside it the calls that connected. Hover card lists everyone.
 */
export const PersonDayColumn = ({
  day,
  people,
  axisTop,
  isToday,
  isHovered,
  onHover,
  alignRight,
  index,
  labels,
}: {
  day: DayStats;
  people: ChartPerson[];
  axisTop: number;
  isToday: boolean;
  isHovered: boolean;
  onHover: (day: string | null) => void;
  alignRight: boolean;
  index: number;
  labels: { calls: string; connected: string };
}) => (
  <div
    className={cn(
      "relative flex h-full flex-1 items-end justify-center gap-[3px] rounded-md px-[3px] transition-colors",
      isHovered ? "bg-secondary/80" : isToday ? "bg-brand-soft/60" : "",
    )}
    onMouseEnter={() => onHover(day.day)}
    onMouseLeave={() => onHover(null)}
    tabIndex={0}
    onFocus={() => onHover(day.day)}
    onBlur={() => onHover(null)}
    aria-label={`${longDay(day.day)}: ${people
      .map((person) => {
        const stats = statsOf(day, person);
        return `${person.name} ${stats.calls} ${labels.calls}, ${stats.connected} ${labels.connected}`;
      })
      .join("; ")}`}
  >
    {people.map((person) => {
      const stats = statsOf(day, person);
      const height = (stats.calls / axisTop) * 100;
      const connectedShare =
        stats.calls > 0 ? (stats.connected / stats.calls) * 100 : 0;
      return (
        <div
          key={String(person.id)}
          className="relative flex h-full max-w-[18px] flex-1 items-end"
        >
          <div
            className="relative w-full"
            style={{ height: `${stats.calls > 0 ? Math.max(height, 2) : 0}%` }}
          >
            {stats.calls > 0 ? (
              <span className="absolute bottom-full left-1/2 mb-0.5 hidden -translate-x-1/2 text-[10px] font-medium text-muted-foreground tabular-nums md:block">
                {stats.calls}
              </span>
            ) : null}
            {/* calls: faded */}
            <div
              className="chart-grow-y absolute inset-0 rounded-t-[4px]"
              style={{
                background: `color-mix(in oklab, ${person.color} 30%, transparent)`,
                animationDelay: `${index * 30}ms`,
              }}
            />
            {/* connected: solid, inside the calls bar */}
            <div
              className="chart-grow-y absolute inset-x-0 bottom-0 rounded-t-[4px]"
              style={{
                ...barStyle(person.color, connectedShare),
                animationDelay: `${index * 30}ms`,
              }}
            />
          </div>
        </div>
      );
    })}

    {isHovered ? (
      <div
        className={cn(
          "pointer-events-none absolute bottom-full z-10 mb-2 w-56 rounded-xl border border-border bg-popover p-3 text-xs shadow-float",
          alignRight ? "right-0" : "left-0",
        )}
        role="tooltip"
      >
        <p className="mb-2 font-semibold text-foreground">{longDay(day.day)}</p>
        {people.map((person) => {
          const stats = statsOf(day, person);
          return (
            <p
              key={String(person.id)}
              className="flex items-center gap-2 py-0.5"
            >
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ background: person.color }}
              />
              <span className="truncate text-muted-foreground">
                {person.name}
              </span>
              <span className="ml-auto font-semibold whitespace-nowrap text-foreground tabular-nums">
                {stats.calls} · {stats.connected}{" "}
                <span className="font-normal text-muted-foreground">
                  ({percent(stats.connected, stats.calls)}%)
                </span>
              </span>
            </p>
          );
        })}
        <p className="mt-1.5 text-[10px] text-muted-foreground">
          {labels.calls} · {labels.connected}
        </p>
      </div>
    ) : null}
  </div>
);

/** Legend: each caller with their 14-day totals, plus how to read a bar. */
export const PersonLegend = ({
  people,
  days,
  labels,
  roleLabel,
  readingHint,
}: {
  people: ChartPerson[];
  days: DayStats[];
  labels: { calls: string; connected: string };
  roleLabel: (role: string) => string;
  readingHint: string;
}) => (
  <div className="mt-4 flex flex-col items-center gap-2">
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs">
      {people.map((person) => {
        const totals = days.reduce(
          (acc, day) => {
            const stats = statsOf(day, person);
            return {
              calls: acc.calls + stats.calls,
              connected: acc.connected + stats.connected,
            };
          },
          { calls: 0, connected: 0 },
        );
        return (
          <span key={String(person.id)} className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-[3px]"
              style={{ background: person.color }}
            />
            <span className="font-medium text-foreground">{person.name}</span>
            <span className="text-muted-foreground">
              ({roleLabel(person.role)}) · {totals.calls} {labels.calls} ·{" "}
              {totals.connected} {labels.connected}
            </span>
          </span>
        );
      })}
    </div>
    <p className="text-[11px] text-muted-foreground">{readingHint}</p>
  </div>
);
