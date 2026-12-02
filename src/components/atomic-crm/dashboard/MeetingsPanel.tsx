import { Link } from "react-router";
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock,
  type LucideIcon,
} from "lucide-react";
import { useGetList } from "ra-core";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import { JoinButton, LeadLink } from "../meetings/MeetingActions";
import {
  MEETING_TYPE_LABEL,
  MEETING_TYPE_THEME,
  startOfWeek,
  startsIn,
  timeRange,
  toDateInput,
  dayLabel,
} from "../meetings/meetingModel";
import { useNow } from "../meetings/useMeetingData";
import type { Meeting } from "../types";
import { DashboardCard, DashboardCardHeader } from "./DashboardCard";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** Floor `now` to the minute so list queries keep a stable key. */
const minuteOf = (now: number) => new Date(now - (now % 60_000)).toISOString();

interface MeetingStat {
  key: string;
  label: string;
  value: number;
  icon: LucideIcon;
  tone: "default" | "emerald" | "amber";
}

const TONE_CLASSES: Record<MeetingStat["tone"], string> = {
  default: "bg-primary/10 text-primary",
  emerald: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  amber: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
};

/**
 * Meetings at a glance: today, this week, completed this week and the ones
 * still waiting for their outcome, next to the next meeting with its
 * countdown and Join. Scoped like the rest of the dashboard by the meetings'
 * read permissions (admins: everyone's; others: their own and their leads').
 */
export const MeetingsPanel = () => {
  const now = useNow();
  const nowIso = minuteOf(now);
  const weekStart = startOfWeek(new Date(now));
  const weekEnd = new Date(weekStart.getTime() + WEEK_MS);

  const { data: week, isPending } = useGetList<Meeting>("meetings", {
    pagination: { page: 1, perPage: 500 },
    sort: { field: "starts_at", order: "ASC" },
    filter: {
      "starts_at@gte": weekStart.toISOString(),
      "starts_at@lt": weekEnd.toISOString(),
      "status@neq": "cancelled",
    },
  });
  const { data: next, isPending: isNextPending } = useGetList<Meeting>(
    "meetings",
    {
      pagination: { page: 1, perPage: 1 },
      sort: { field: "starts_at", order: "ASC" },
      filter: { status: "scheduled", "ends_at@gte": nowIso },
    },
  );
  const { total: outcomeNeeded = 0, isPending: isOutcomePending } =
    useGetList<Meeting>("meetings", {
      pagination: { page: 1, perPage: 1 },
      sort: { field: "starts_at", order: "DESC" },
      filter: { status: "scheduled", "ends_at@lt": nowIso },
    });

  if (isPending || isNextPending || isOutcomePending) {
    return (
      <DashboardCard className="flex flex-col gap-5">
        <Skeleton className="h-5 w-40" />
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-[88px] rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-[88px] rounded-xl" />
        </div>
      </DashboardCard>
    );
  }

  const meetings = week ?? [];
  const today = toDateInput(new Date(now));
  const stats: MeetingStat[] = [
    {
      key: "today",
      label: "Today",
      value: meetings.filter(
        (meeting) => toDateInput(new Date(meeting.starts_at)) === today,
      ).length,
      icon: CalendarDays,
      tone: "default",
    },
    {
      key: "week",
      label: "This week",
      value: meetings.length,
      icon: CalendarRange,
      tone: "default",
    },
    {
      key: "completed",
      label: "Completed this week",
      value: meetings.filter((meeting) => meeting.status === "completed")
        .length,
      icon: CheckCircle2,
      tone: "emerald",
    },
    {
      key: "outcome",
      label: "Need outcome",
      value: outcomeNeeded,
      icon: AlertCircle,
      tone: "amber",
    },
  ];

  return (
    <DashboardCard className="flex flex-col gap-5" id="meetings">
      <DashboardCardHeader
        title="Meetings"
        description="Discovery calls, demos and follow-ups this week"
        aside={
          <Link
            to="/meetings"
            className="inline-flex items-center gap-1 text-sm font-medium text-foreground hover:underline"
          >
            Open meetings
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        }
      />
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((stat) => (
            <div
              key={stat.key}
              className={cn(
                "flex flex-col justify-between gap-3 rounded-xl border bg-muted/30 p-3.5",
                stat.tone === "amber" &&
                  stat.value > 0 &&
                  "border-amber-500/40 bg-amber-500/5",
              )}
            >
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-lg",
                  TONE_CLASSES[stat.tone],
                )}
                aria-hidden
              >
                <stat.icon className="size-4" />
              </span>
              <div>
                <p className="text-2xl leading-none font-semibold tabular-nums">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {stat.label}
                </p>
              </div>
            </div>
          ))}
        </div>
        <NextMeeting meeting={next?.[0]} now={now} />
      </div>
    </DashboardCard>
  );
};

const NextMeeting = ({
  meeting,
  now,
}: {
  meeting: Meeting | undefined;
  now: number;
}) => {
  if (!meeting) {
    return (
      <div className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed p-4 text-center">
        <p className="text-sm font-medium">Nothing coming up</p>
        <p className="text-xs text-muted-foreground">
          Book one from a lead's page.
        </p>
      </div>
    );
  }
  const theme = MEETING_TYPE_THEME[meeting.type];
  const countdown = startsIn(meeting, now);
  const isLive = countdown === "Live now";
  return (
    <div
      className={cn(
        "relative flex flex-col gap-2 overflow-hidden rounded-xl border p-3.5 pl-4",
        isLive && "border-emerald-500/50",
      )}
    >
      <span
        className={cn("absolute inset-y-0 left-0 w-1", theme.bar)}
        aria-hidden
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          Up next · {MEETING_TYPE_LABEL[meeting.type]}
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
            isLive
              ? "bg-emerald-500 text-white"
              : "bg-brand text-brand-foreground",
          )}
        >
          {isLive && (
            <span className="size-1.5 animate-pulse rounded-full bg-white" />
          )}
          {countdown}
        </span>
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold" title={meeting.title}>
            {meeting.title}
          </p>
          <LeadLink
            dealId={meeting.deal_id}
            className="block text-xs text-primary"
          />
          <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="size-3.5" aria-hidden />
            {dayLabel(meeting.starts_at)} · {timeRange(meeting)}
          </p>
        </div>
        <JoinButton meeting={meeting} />
      </div>
    </div>
  );
};
