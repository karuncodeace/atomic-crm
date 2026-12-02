import { useState } from "react";
import { CalendarCheck2, ChevronLeft, ChevronRight } from "lucide-react";
import { useGetIdentity, useGetList, useStore, type Identifier } from "ra-core";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

import { EmptyState, PageHeader } from "../misc/PageHeader";
import type { Meeting } from "../types";
import { MeetingItem } from "./MeetingItem";
import { startOfWeek, toDateInput } from "./meetingModel";
import {
  UpNextCard,
  WeekStats,
  WeekStrip,
  WrapUpCard,
} from "./MeetingsPageParts";
import { useNow } from "./useMeetingData";

type Scope = "mine" | "everyone";

const DAY = 24 * 60 * 60 * 1000;
/** Floor `now` to the minute so list queries keep a stable key. */
const minuteOf = (now: number) => new Date(now - (now % 60_000)).toISOString();

const scopeFilter = (scope: Scope, me: Identifier | undefined) =>
  scope === "mine" && me != null ? { host_sales_id: me } : {};

const shortDate = (date: Date, withYear = false) =>
  date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  });

/**
 * Meetings: the week as a calendar card (week navigation, a day strip and
 * an agenda grouped by day) next to a sidebar with what's next (countdown
 * and Join), the meetings still waiting for their outcome, and the week's
 * numbers. "My meetings" = the ones I host; "Everyone" = all the meetings
 * I can see. Cancelled meetings are hidden.
 */
export const MeetingsPage = () => {
  const { identity } = useGetIdentity();
  const now = useNow();
  const nowIso = minuteOf(now);
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [scope, setScope] = useStore<Scope>("meetings.scope", "mine");
  const weekEnd = new Date(weekStart.getTime() + 7 * DAY);
  const mine = scopeFilter(scope, identity?.id);
  const enabled = !!identity;

  const { data: week, isPending } = useGetList<Meeting>(
    "meetings",
    {
      pagination: { page: 1, perPage: 500 },
      sort: { field: "starts_at", order: "ASC" },
      filter: {
        "starts_at@gte": weekStart.toISOString(),
        "starts_at@lt": weekEnd.toISOString(),
        "status@neq": "cancelled",
        ...mine,
      },
    },
    { enabled },
  );
  const { data: next } = useGetList<Meeting>(
    "meetings",
    {
      pagination: { page: 1, perPage: 1 },
      sort: { field: "starts_at", order: "ASC" },
      filter: { status: "scheduled", "ends_at@gte": nowIso, ...mine },
    },
    { enabled },
  );
  const { data: toWrapUp, total: toWrapUpTotal } = useGetList<Meeting>(
    "meetings",
    {
      pagination: { page: 1, perPage: 5 },
      sort: { field: "starts_at", order: "DESC" },
      filter: { status: "scheduled", "ends_at@lt": nowIso, ...mine },
    },
    { enabled },
  );

  if (!identity) return null;

  const meetings = week ?? [];
  const days = Array.from(
    { length: 7 },
    (_, index) => new Date(weekStart.getTime() + index * DAY),
  );
  const today = toDateInput(new Date(now));
  const isCurrentWeek =
    weekStart.getTime() === startOfWeek(new Date(now)).getTime();
  const shiftWeek = (weeks: number) => {
    setSelectedDay(null);
    setWeekStart(new Date(weekStart.getTime() + weeks * 7 * DAY));
  };
  const onDay = (key: string) =>
    meetings.filter(
      (meeting) => toDateInput(new Date(meeting.starts_at)) === key,
    );
  const agendaDays = days
    .map((day) => toDateInput(day))
    .filter((key) =>
      selectedDay ? key === selectedDay : onDay(key).length > 0,
    );

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Meetings"
        description="Discovery calls, demos and follow-ups. Book one from a lead's page."
        actions={
          <ToggleGroup
            value={[scope]}
            onValueChange={(value: string[]) =>
              value[0] && setScope(value[0] as Scope)
            }
            variant="outline"
            size="sm"
          >
            <ToggleGroupItem value="mine">My meetings</ToggleGroupItem>
            <ToggleGroupItem value="everyone">Everyone</ToggleGroupItem>
          </ToggleGroup>
        }
      />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="overflow-hidden rounded-2xl border bg-card shadow-card">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
            <div className="flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Previous week"
                onClick={() => shiftWeek(-1)}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Next week"
                onClick={() => shiftWeek(1)}
              >
                <ChevronRight className="size-4" />
              </Button>
              <h2 className="ml-1 text-base font-semibold">
                {shortDate(weekStart)} – {shortDate(days[6], true)}
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted-foreground">
                {meetings.length} meeting{meetings.length === 1 ? "" : "s"}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={isCurrentWeek && !selectedDay}
                onClick={() => {
                  setSelectedDay(null);
                  setWeekStart(startOfWeek(new Date()));
                }}
              >
                Today
              </Button>
            </div>
          </header>

          <div className="border-b px-3 py-3">
            <WeekStrip
              days={days}
              meetings={meetings}
              selected={selectedDay}
              onSelect={setSelectedDay}
            />
          </div>

          <div className="p-4">
            {isPending ? (
              <div className="flex flex-col gap-3">
                <Skeleton className="h-20 w-full rounded-xl" />
                <Skeleton className="h-20 w-full rounded-xl" />
              </div>
            ) : agendaDays.length === 0 ? (
              <EmptyState
                icon={CalendarCheck2}
                title="No meetings this week"
                description="Book one from a lead's page, or look at another week."
              />
            ) : (
              <div className="flex flex-col divide-y">
                {agendaDays.map((key) => (
                  <AgendaDay
                    key={key}
                    date={new Date(`${key}T00:00:00`)}
                    isToday={key === today}
                    meetings={onDay(key)}
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        <aside className="flex flex-col gap-4">
          <UpNextCard meeting={next?.[0]} now={now} />
          {(toWrapUp ?? []).length > 0 && (
            <WrapUpCard meetings={toWrapUp ?? []} total={toWrapUpTotal ?? 0} />
          )}
          <WeekStats
            today={onDay(today).length}
            scheduled={meetings.length}
            completed={
              meetings.filter((meeting) => meeting.status === "completed")
                .length
            }
            outcomeNeeded={toWrapUpTotal ?? 0}
          />
        </aside>
      </div>
    </div>
  );
};

MeetingsPage.path = "/meetings";

/** One day of the agenda: a date column, then its meetings. */
const AgendaDay = ({
  date,
  isToday,
  meetings,
}: {
  date: Date;
  isToday: boolean;
  meetings: Meeting[];
}) => (
  <section className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:gap-5">
    <div className="flex shrink-0 items-center gap-3 sm:w-16 sm:flex-col sm:items-start sm:gap-0.5">
      <span
        className={cn(
          "text-[11px] font-semibold uppercase",
          isToday ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {isToday
          ? "Today"
          : date.toLocaleDateString("en-IN", { weekday: "short" })}
      </span>
      <span
        className={cn(
          "flex size-10 items-center justify-center rounded-full text-xl font-semibold tabular-nums",
          isToday && "bg-brand text-brand-foreground",
        )}
      >
        {date.getDate()}
      </span>
      <span className="text-xs text-muted-foreground">
        {date.toLocaleDateString("en-IN", { month: "short" })}
      </span>
    </div>
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      {meetings.length === 0 ? (
        <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          Nothing booked on this day.
        </p>
      ) : (
        meetings.map((meeting) => (
          <MeetingItem
            key={meeting.id}
            meeting={meeting}
            showDate={false}
            showLead
          />
        ))
      )}
    </div>
  </section>
);
