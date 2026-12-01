import type { ReactNode } from "react";
import { CalendarDays, Clock, Users } from "lucide-react";
import { cn } from "@/lib/utils";

import type { Meeting } from "../types";
import { HostChip, JoinButton, LeadLink } from "./MeetingActions";
import {
  MEETING_TYPE_LABEL,
  MEETING_TYPE_THEME,
  startsIn,
  timeRange,
  toDateInput,
  dayLabel,
} from "./meetingModel";

/** Pieces of the Meetings page: stats, the Up next card, the week strip. */

export const StatTile = ({
  label,
  value,
  icon,
  tone = "default",
}: {
  label: string;
  value: number;
  icon: ReactNode;
  tone?: "default" | "amber" | "emerald";
}) => (
  <div
    className={cn(
      "flex items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-card",
      tone === "amber" && value > 0 && "border-amber-500/40 bg-amber-500/5",
    )}
  >
    <span
      className={cn(
        "flex size-10 items-center justify-center rounded-xl",
        tone === "amber"
          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
          : tone === "emerald"
            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
            : "bg-primary/10 text-primary",
      )}
      aria-hidden
    >
      {icon}
    </span>
    <div>
      <p className="text-2xl leading-none font-semibold tabular-nums">
        {value}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{label}</p>
    </div>
  </div>
);

/** The next meeting, big: countdown, lead, guests and a Join button. */
export const UpNextCard = ({
  meeting,
  now,
}: {
  meeting: Meeting | undefined;
  now: number;
}) => {
  if (!meeting) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed p-6 text-center">
        <CalendarDays className="size-8 text-muted-foreground" />
        <p className="text-sm font-medium">Nothing coming up</p>
        <p className="text-xs text-muted-foreground">
          Open a lead and use Book meeting to schedule a discovery call or a
          demo.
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
        "relative overflow-hidden rounded-2xl border p-5 shadow-card",
        isLive
          ? "border-emerald-500/50 bg-gradient-to-br from-emerald-500/15 via-card to-card"
          : "bg-gradient-to-br from-primary/10 via-card to-card",
      )}
    >
      <span
        className={cn("absolute inset-y-0 left-0 w-1.5", theme.bar)}
        aria-hidden
      />
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Up next
            </span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                theme.soft,
                theme.text,
              )}
            >
              {MEETING_TYPE_LABEL[meeting.type]}
            </span>
          </div>
          <h2 className="text-xl leading-tight font-semibold">
            {meeting.title}
          </h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <LeadLink dealId={meeting.deal_id} className="text-primary" />
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <Clock className="size-4" aria-hidden />
              {dayLabel(meeting.starts_at)}, {timeRange(meeting)}
            </span>
            <HostChip id={meeting.host_sales_id} />
            {meeting.attendee_emails.length > 0 && (
              <span
                className="inline-flex items-center gap-1 text-muted-foreground"
                title={meeting.attendee_emails.join(", ")}
              >
                <Users className="size-4" aria-hidden />
                {meeting.attendee_emails.length}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold tabular-nums",
              isLive
                ? "bg-emerald-500 text-white"
                : "bg-secondary text-foreground",
            )}
          >
            {isLive && (
              <span className="size-2 animate-pulse rounded-full bg-white" />
            )}
            {countdown}
          </span>
          <JoinButton meeting={meeting} size="lg" />
        </div>
      </div>
    </div>
  );
};

/**
 * Monday–Sunday buttons with a coloured dot per meeting (its type), the
 * count, and today ringed. Picking a day focuses the agenda on it; picking
 * it again shows the whole week.
 */
export const WeekStrip = ({
  days,
  meetings,
  selected,
  onSelect,
}: {
  days: Date[];
  meetings: Meeting[];
  selected: string | null;
  onSelect: (day: string | null) => void;
}) => {
  const today = toDateInput(new Date());
  return (
    <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
      {days.map((day) => {
        const key = toDateInput(day);
        const dayMeetings = meetings.filter(
          (meeting) => toDateInput(new Date(meeting.starts_at)) === key,
        );
        const isSelected = selected === key;
        const isToday = key === today;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onSelect(isSelected ? null : key)}
            aria-pressed={isSelected}
            className={cn(
              "flex flex-col items-center gap-1 rounded-xl border px-1 py-2 transition-colors",
              isSelected
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card hover:bg-secondary",
              !isSelected && isToday && "border-primary/60",
            )}
          >
            <span
              className={cn(
                "text-[11px] font-medium uppercase",
                isSelected ? "opacity-90" : "text-muted-foreground",
              )}
            >
              {day.toLocaleDateString("en-IN", { weekday: "short" })}
            </span>
            <span className="text-lg leading-none font-semibold tabular-nums">
              {day.getDate()}
            </span>
            <span className="flex h-2 items-center gap-0.5">
              {dayMeetings.slice(0, 4).map((meeting) => (
                <span
                  key={meeting.id}
                  className={cn(
                    "size-1.5 rounded-full",
                    MEETING_TYPE_THEME[meeting.type].bar,
                    meeting.status !== "scheduled" && "opacity-40",
                  )}
                />
              ))}
            </span>
            {isToday && (
              <span
                className={cn(
                  "text-[10px] font-semibold",
                  isSelected ? "" : "text-primary",
                )}
              >
                Today
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
