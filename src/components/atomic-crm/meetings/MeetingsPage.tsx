import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useGetIdentity, useGetList, useStore } from "ra-core";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

import { PageHeader } from "../misc/PageHeader";
import type { Meeting } from "../types";
import { MeetingItem } from "./MeetingItem";
import { startOfWeek, toDateInput } from "./meetingModel";

type Scope = "mine" | "everyone";

const DAY = 24 * 60 * 60 * 1000;

/**
 * Week calendar of meetings, Monday to Sunday, one column per day. "My
 * meetings" = the ones I host; "Everyone" = all the meetings I can see
 * (admins: the whole team). Cancelled meetings are hidden.
 */
export const MeetingsPage = () => {
  const { identity } = useGetIdentity();
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [scope, setScope] = useStore<Scope>("meetings.scope", "mine");
  const weekEnd = new Date(weekStart.getTime() + 7 * DAY);

  const { data, isPending } = useGetList<Meeting>(
    "meetings",
    {
      pagination: { page: 1, perPage: 500 },
      sort: { field: "starts_at", order: "ASC" },
      filter: {
        "starts_at@gte": weekStart.toISOString(),
        "starts_at@lt": weekEnd.toISOString(),
        "status@neq": "cancelled",
        ...(scope === "mine" && identity ? { host_sales_id: identity.id } : {}),
      },
    },
    { enabled: !!identity },
  );

  if (!identity) return null;

  const days = Array.from(
    { length: 7 },
    (_, index) => new Date(weekStart.getTime() + index * DAY),
  );
  const today = toDateInput(new Date());
  const lastDay = days[6];
  const weekLabel = `${weekStart.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  })} – ${lastDay.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}`;
  const shiftWeek = (weeks: number) =>
    setWeekStart(new Date(weekStart.getTime() + weeks * 7 * DAY));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Meetings"
        description="Discovery calls, demos and follow-ups booked on leads. Book one from a lead's page."
      />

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
            onClick={() => setWeekStart(startOfWeek(new Date()))}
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
          <span className="ml-2 text-sm font-medium">{weekLabel}</span>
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

      {isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
          {days.map((day) => {
            const key = toDateInput(day);
            const dayMeetings = (data ?? []).filter(
              (meeting) => toDateInput(new Date(meeting.starts_at)) === key,
            );
            const isToday = key === today;
            return (
              <section
                key={key}
                aria-label={day.toLocaleDateString("en-IN", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
                className={cn(
                  "flex min-h-28 min-w-0 flex-col gap-2 rounded-xl border p-2",
                  isToday ? "border-primary bg-primary/5" : "bg-muted/30",
                )}
              >
                <h2
                  className={cn(
                    "text-xs font-semibold",
                    isToday ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  {day.toLocaleDateString("en-IN", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  })}
                </h2>
                {dayMeetings.length === 0 ? (
                  <p className="text-xs text-muted-foreground/60">—</p>
                ) : (
                  dayMeetings.map((meeting) => (
                    <MeetingItem
                      key={meeting.id}
                      meeting={meeting}
                      showDate={false}
                      showLead
                      compact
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
