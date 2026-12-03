import { useState } from "react";
import { useStore, useTranslate } from "ra-core";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import { DashboardCard, DashboardCardHeader } from "./DashboardCard";
import type { DashboardStats, DayStats } from "./dashboardStats";
import {
  ACTIVITY_RANGE_STORE_KEY,
  DEFAULT_ACTIVITY_RANGE,
  percent,
} from "./useDashboardStats";
import { DateRangeFilter } from "../misc/DateRangeFilter";
import type { DateRange } from "../misc/dateRange";
import { TodayOutcomes } from "./TodayOutcomes";
import { asDate, barStyle, chartPeople, longDay } from "./activityChart";
import { PersonDayColumn, PersonLegend } from "./ActivityByPerson";

const PLOT_HEIGHT = 200;
/** Most day labels under the chart before only every n-th day is labelled. */
const MAX_DAY_LABELS = 16;
/** The chart always shows a bounded period: no "all time". */
const CHART_PRESETS = ["7", "15", "30", "custom"] as const;

const shortDay = (day: string) =>
  asDate(day).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const TICKS = 4;

/** Axis top split into TICKS even, round steps (1 / 2 / 2.5 / 5 × 10ⁿ). */
const niceMax = (value: number): number => {
  const raw = Math.max(value, 1) / TICKS;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step =
    ([1, 2, 2.5, 5, 10].find((s) => s * magnitude >= raw) ?? 10) * magnitude;
  return step * TICKS;
};

const SERIES = [
  { key: "calls", color: "var(--stage-callback)" },
  { key: "connected", color: "var(--stage-interested)" },
] as const;

/**
 * Calls per day over the last 14 days, with a value axis with round ticks
 * and a hover card with the day's numbers. Every role sees the same chart:
 * each day has a bar per caller (calls, with the connected part solid
 * inside) and a legend with each caller's totals: the whole team for admins
 * and managers, the BDE alone for a BDE. 14-day totals sit in the header;
 * today's outcomes below.
 */
export const ActivityPanel = ({
  stats,
}: {
  stats: DashboardStats | undefined;
}) => {
  const translate = useTranslate();
  const [hovered, setHovered] = useState<string | null>(null);
  const [range, setRange] = useStore<DateRange>(
    ACTIVITY_RANGE_STORE_KEY,
    DEFAULT_ACTIVITY_RANGE,
  );

  if (!stats) {
    return (
      <DashboardCard className="flex flex-col gap-5">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-[240px] w-full" />
      </DashboardCard>
    );
  }

  const days = stats.days ?? [];
  const totals = days.reduce(
    (acc, day) => ({
      calls: acc.calls + day.calls,
      connected: acc.connected + day.connected,
      interested: acc.interested + day.interested,
    }),
    { calls: 0, connected: 0, interested: 0 },
  );
  const people = chartPeople(stats.team ?? []);
  // Per-person bars need `days[].people`, which an older dashboard_stats
  // (migration not applied yet) does not return: keep the team chart then.
  const isPerPerson =
    people.length >= 1 && days.some((day) => day.people !== undefined);
  const highestBar = Math.max(
    ...days.map((day) =>
      isPerPerson
        ? Math.max(0, ...(day.people ?? []).map((person) => person.calls))
        : day.calls,
    ),
    1,
  );
  const axisTop = niceMax(highestBar);
  const ticks = Array.from(
    { length: TICKS + 1 },
    (_, i) => (axisTop / TICKS) * (TICKS - i),
  );
  // Long ranges: label every n-th day (always the last one) so labels fit
  const labelEvery = Math.ceil(days.length / MAX_DAY_LABELS);
  const rangeText =
    range.preset === "custom" && days.length > 0
      ? `${shortDay(days[0].day)} – ${shortDay(days[days.length - 1].day)}`
      : translate(`crm.date_range.${range.preset}`, {
          _: `Last ${range.preset} days`,
        });
  const seriesLabel = {
    calls: translate("crm.dashboard.home.calls", { _: "Calls" }),
    connected: translate("crm.dashboard.home.connected", {
      _: "Connected",
    }),
  };

  return (
    <DashboardCard className="flex flex-col gap-6">
      <DashboardCardHeader
        title={translate("crm.dashboard.home.activity", {
          _: "Call activity",
        })}
        description={rangeText}
        aside={
          <dl className="flex gap-6 text-right">
            <Total label={seriesLabel.calls} value={totals.calls} />
            <Total
              label={seriesLabel.connected}
              value={totals.connected}
              hint={`${percent(totals.connected, totals.calls)}%`}
            />
            <Total
              label={translate("crm.dashboard.home.interested", {
                _: "Interested",
              })}
              value={totals.interested}
            />
          </dl>
        }
      />

      <DateRangeFilter
        className="-mt-3"
        value={range}
        onChange={setRange}
        presets={CHART_PRESETS}
        label={translate("crm.dashboard.home.period", { _: "Period" })}
      />

      {totals.calls === 0 ? (
        <p className="py-14 text-center text-sm text-muted-foreground">
          {translate("crm.dashboard.home.no_activity_period", {
            _: "No calls in this period.",
          })}
        </p>
      ) : (
        <div>
          <div className="flex gap-3">
            {/* value axis */}
            <div
              className="relative w-7 shrink-0 text-right text-[11px] text-muted-foreground tabular-nums"
              style={{ height: PLOT_HEIGHT }}
            >
              {ticks.map((tick, i) => (
                <span
                  key={tick}
                  className="absolute right-0 -translate-y-1/2"
                  style={{ top: `${(i / TICKS) * 100}%` }}
                >
                  {tick}
                </span>
              ))}
            </div>

            {/* plot */}
            <div className="relative min-w-0 flex-1">
              <div
                className="pointer-events-none absolute inset-x-0 top-0"
                style={{ height: PLOT_HEIGHT }}
              >
                {ticks.map((tick, i) => (
                  <div
                    key={tick}
                    className={cn(
                      "absolute inset-x-0 border-t",
                      i === TICKS
                        ? "border-border"
                        : "border-dashed border-border/70",
                    )}
                    style={{ top: `${(i / TICKS) * 100}%` }}
                  />
                ))}
              </div>

              <div className="relative flex" style={{ height: PLOT_HEIGHT }}>
                {days.map((day, index) =>
                  isPerPerson ? (
                    <PersonDayColumn
                      key={day.day}
                      day={day}
                      people={people}
                      axisTop={axisTop}
                      isToday={day.day === stats.today}
                      isHovered={hovered === day.day}
                      onHover={setHovered}
                      alignRight={index > days.length / 2}
                      index={index}
                      labels={seriesLabel}
                    />
                  ) : (
                    <DayColumn
                      key={day.day}
                      day={day}
                      axisTop={axisTop}
                      isToday={day.day === stats.today}
                      isHovered={hovered === day.day}
                      onHover={setHovered}
                      labels={seriesLabel}
                      interestedLabel={translate(
                        "crm.dashboard.home.interested",
                        { _: "Interested" },
                      )}
                      alignRight={index > days.length / 2}
                      index={index}
                    />
                  ),
                )}
              </div>

              {/* day axis */}
              <div className="mt-2 flex">
                {days.map((day, index) => {
                  const date = asDate(day.day);
                  const isToday = day.day === stats.today;
                  const showLabel =
                    (days.length - 1 - index) % labelEvery === 0;
                  return (
                    <div
                      key={day.day}
                      className={cn(
                        "flex min-w-0 flex-1 flex-col items-center text-[10px] leading-tight whitespace-nowrap",
                        isToday
                          ? "font-semibold text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      {showLabel ? (
                        <>
                          <span>
                            {labelEvery > 1
                              ? date.toLocaleDateString("en-IN", {
                                  month: "short",
                                })
                              : date.toLocaleDateString("en-IN", {
                                  weekday: "narrow",
                                })}
                          </span>
                          <span className="tabular-nums">{date.getDate()}</span>
                        </>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {isPerPerson ? (
            <PersonLegend
              people={people}
              days={days}
              labels={seriesLabel}
              roleLabel={(role) =>
                translate(`crm.dashboard.home.roles.${role}`, {
                  _: role === "bde" ? "BDE" : "Manager",
                })
              }
              readingHint={translate("crm.dashboard.home.per_person_hint", {
                _: "Faded bar = calls, solid part = connected",
              })}
            />
          ) : (
            <div className="mt-4 flex items-center justify-center gap-5 text-xs text-muted-foreground">
              {SERIES.map(({ key, color }) => (
                <span key={key} className="flex items-center gap-1.5">
                  <span
                    className="size-2.5 rounded-[3px]"
                    style={{ background: color }}
                  />
                  {seriesLabel[key]}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <TodayOutcomes outcomes={stats.outcomes_today} />
    </DashboardCard>
  );
};

const Total = ({
  label,
  value,
  hint,
}: {
  label: string;
  value: number;
  hint?: string;
}) => (
  <div>
    <dt className="text-[11px] text-muted-foreground">{label}</dt>
    <dd className="text-xl leading-tight font-semibold tracking-tight text-foreground tabular-nums">
      {value.toLocaleString()}
      {hint ? (
        <span className="ml-1 text-xs font-normal text-muted-foreground">
          {hint}
        </span>
      ) : null}
    </dd>
  </div>
);

/** One day: calls and connected bars side by side, value on top, hover card. */
const DayColumn = ({
  day,
  axisTop,
  isToday,
  isHovered,
  onHover,
  labels,
  interestedLabel,
  alignRight,
  index,
}: {
  day: DayStats;
  axisTop: number;
  isToday: boolean;
  isHovered: boolean;
  onHover: (day: string | null) => void;
  labels: Record<(typeof SERIES)[number]["key"], string>;
  interestedLabel: string;
  alignRight: boolean;
  index: number;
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
    aria-label={`${longDay(day.day)}: ${day.calls} ${labels.calls}, ${day.connected} ${labels.connected}, ${day.interested} ${interestedLabel}`}
  >
    {SERIES.map(({ key, color }) => {
      const value = day[key];
      const height = (value / axisTop) * 100;
      return (
        <div
          key={key}
          className="relative flex h-full max-w-[18px] flex-1 items-end"
        >
          <div
            className="relative w-full"
            style={{ height: `${value > 0 ? Math.max(height, 2) : 0}%` }}
          >
            {value > 0 ? (
              <span className="absolute bottom-full left-1/2 mb-0.5 hidden -translate-x-1/2 text-[10px] font-medium text-muted-foreground tabular-nums md:block">
                {value}
              </span>
            ) : null}
            <div
              className="chart-grow-y size-full rounded-t-[4px]"
              style={{
                ...barStyle(color, 100),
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
          "pointer-events-none absolute bottom-full z-10 mb-2 w-44 rounded-xl border border-border bg-popover p-3 text-xs shadow-float",
          alignRight ? "right-0" : "left-0",
        )}
        role="tooltip"
      >
        <p className="mb-2 font-semibold text-foreground">{longDay(day.day)}</p>
        <TooltipRow
          color="var(--stage-callback)"
          label={labels.calls}
          value={`${day.calls}`}
        />
        <TooltipRow
          color="var(--stage-interested)"
          label={labels.connected}
          value={`${day.connected} · ${percent(day.connected, day.calls)}%`}
        />
        <TooltipRow
          color="var(--stage-new)"
          label={interestedLabel}
          value={`${day.interested}`}
        />
      </div>
    ) : null}
  </div>
);

const TooltipRow = ({
  color,
  label,
  value,
}: {
  color: string;
  label: string;
  value: string;
}) => (
  <p className="flex items-center gap-2 py-0.5">
    <span
      className="size-2 shrink-0 rounded-full"
      style={{ background: color }}
    />
    <span className="text-muted-foreground">{label}</span>
    <span className="ml-auto font-semibold text-foreground tabular-nums">
      {value}
    </span>
  </p>
);
