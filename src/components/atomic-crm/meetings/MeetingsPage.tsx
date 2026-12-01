import { useState } from "react";
import {
  AlertCircle,
  CalendarCheck2,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useGetIdentity, useGetList, useStore, type Identifier } from "ra-core";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

import { PageHeader } from "../misc/PageHeader";
import type { Meeting } from "../types";
import { MeetingItem } from "./MeetingItem";
import { startOfWeek, toDateInput } from "./meetingModel";
import { StatTile, UpNextCard, WeekStrip } from "./MeetingsPageParts";
import { useNow } from "./useMeetingData";

type Scope = "mine" | "everyone";

const DAY = 24 * 60 * 60 * 1000;
/** Floor `now` to the minute so list queries keep a stable key. */
const minuteOf = (now: number) => new Date(now - (now % 60_000)).toISOString();

const scopeFilter = (scope: Scope, me: Identifier | undefined) =>
  scope === "mine" && me != null ? { host_sales_id: me } : {};

/**
 * Meetings: what's next (with a countdown and Join), the meetings still
 * waiting for their outcome, and the week as an agenda (day strip + one
 * row per meeting). "My meetings" = the ones I host; "Everyone" = all the
 * meetings I can see. Cancelled meetings are hidden.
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
  const weekLabel = `${weekStart.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  })} – ${days[6].toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}`;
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
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Meetings"
        description="Discovery calls, demos and follow-ups. Book one from a lead's page."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Today"
          value={onDay(today).length}
          icon={<CalendarDays className="size-5" />}
        />
        <StatTile
          label="This week"
          value={meetings.length}
          icon={<CalendarRange className="size-5" />}
        />
        <StatTile
          label="Completed this week"
          value={
            meetings.filter((meeting) => meeting.status === "completed").length
          }
          icon={<CheckCircle2 className="size-5" />}
          tone="emerald"
        />
        <StatTile
          label="Outcome needed"
          value={toWrapUpTotal ?? 0}
          icon={<AlertCircle className="size-5" />}
          tone="amber"
        />
      </div>

      <UpNextCard meeting={next?.[0]} now={now} />

      {(toWrapUp ?? []).length > 0 && (
        <section className="flex flex-col gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/5 p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-300">
            <AlertCircle className="size-4" />
            Wrap these up: how did they go?
          </h2>
          {(toWrapUp ?? []).map((meeting) => (
            <MeetingItem key={meeting.id} meeting={meeting} showLead />
          ))}
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous week"
            onClick={() => shiftWeek(-1)}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setSelectedDay(null);
              setWeekStart(startOfWeek(new Date()));
            }}
          >
            This week
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Next week"
            onClick={() => shiftWeek(1)}
          >
            <ChevronRight className="size-4" />
          </Button>
          <span className="ml-2 text-sm font-semibold">{weekLabel}</span>
        </div>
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
      </div>

      <WeekStrip
        days={days}
        meetings={meetings}
        selected={selectedDay}
        onSelect={setSelectedDay}
      />

      {isPending ? (
        <Skeleton className="h-48 w-full rounded-2xl" />
      ) : agendaDays.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed py-12 text-center">
          <CalendarCheck2 className="size-8 text-muted-foreground" />
          <p className="text-sm font-medium">No meetings this week</p>
          <p className="text-xs text-muted-foreground">
            Book one from a lead's page, or look at another week.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {agendaDays.map((key) => {
            const dayMeetings = onDay(key);
            const date = new Date(`${key}T00:00:00`);
            return (
              <section key={key} className="flex flex-col gap-2">
                <h2 className="flex flex-wrap items-baseline gap-2 text-sm font-semibold">
                  {key === today ? (
                    <span className="text-primary">Today</span>
                  ) : null}
                  <span
                    className={key === today ? "text-muted-foreground" : ""}
                  >
                    {date.toLocaleDateString("en-IN", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })}
                  </span>
                  <span className="text-xs font-normal text-muted-foreground">
                    · {dayMeetings.length} meeting
                    {dayMeetings.length === 1 ? "" : "s"}
                  </span>
                </h2>
                {dayMeetings.length === 0 ? (
                  <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                    Free day.
                  </p>
                ) : (
                  dayMeetings.map((meeting) => (
                    <MeetingItem
                      key={meeting.id}
                      meeting={meeting}
                      showDate={false}
                      showLead
                    />
                  ))
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};

MeetingsPage.path = "/meetings";
