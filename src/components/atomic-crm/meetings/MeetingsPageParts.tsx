import type { ReactNode } from "react";
import { CalendarDays, Clock, Users } from "lucide-react";
import { cn } from "@/lib/utils";

import type { Meeting } from "../types";
import {
  HostChip,
  JoinButton,
  LeadLink,
  MeetingActions,
} from "./MeetingActions";
import {
  MEETING_TYPE_LABEL,
  MEETING_TYPE_THEME,
  startsIn,
  timeRange,
  toDateInput,
  dayLabel,
} from "./meetingModel";

/** Pieces of the Meetings page: week stats, Up next, wrap-ups, week strip. */

const SideCard = ({
  title,
  icon,
  children,
  className,
}: {
  title: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) => (
  <section
    className={cn("rounded-2xl border bg-card p-4 shadow-card", className)}
  >
    <h2 className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
      {icon}
      {title}
    </h2>
    {children}
  </section>
);

const Stat = ({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: number;
  tone?: "default" | "amber" | "emerald";
}) => (
  <div className="rounded-xl bg-muted/50 px-3 py-2.5">
    <p
      className={cn(
        "text-2xl leading-none font-semibold tabular-nums",
        tone === "amber" && value > 0 && "text-amber-600 dark:text-amber-400",
        tone === "emerald" &&
          value > 0 &&
          "text-emerald-600 dark:text-emerald-400",
      )}
    >
      {value}
    </p>
    <p className="mt-1.5 text-xs text-muted-foreground">{label}</p>
  </div>
);

/** Four numbers about the shown week in one compact card. */
export const WeekStats = ({
  today,
  scheduled,
  completed,
  outcomeNeeded,
}: {
  today: number;
  scheduled: number;
  completed: number;
  outcomeNeeded: number;
}) => (
  <SideCard title="At a glance">
    <div className="grid grid-cols-2 gap-2">
      <Stat label="Today" value={today} />
      <Stat label="This week" value={scheduled} />
      <Stat label="Completed" value={completed} tone="emerald" />
      <Stat label="Need outcome" value={outcomeNeeded} tone="amber" />
    </div>
  </SideCard>
);

/** The next meeting: countdown, lead, time, host, guests and Join. */
export const UpNextCard = ({
  meeting,
  now,
}: {
  meeting: Meeting | undefined;
  now: number;
}) => {
  if (!meeting) {
    return (
      <SideCard title="Up next">
        <div className="flex flex-col items-center gap-2 py-4 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-brand-soft">
            <CalendarDays className="size-5" aria-hidden />
          </span>
          <p className="text-sm font-medium">Nothing coming up</p>
          <p className="text-xs text-muted-foreground">
            Open a lead and use Book meeting to schedule a call or a demo.
          </p>
        </div>
      </SideCard>
    );
  }
  const theme = MEETING_TYPE_THEME[meeting.type];
  const countdown = startsIn(meeting, now);
  const isLive = countdown === "Live now";
  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-2xl border bg-card p-4 shadow-card",
        isLive && "border-emerald-500/50",
      )}
    >
      <span
        className={cn("absolute inset-x-0 top-0 h-1", theme.bar)}
        aria-hidden
      />
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Up next
        </h2>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums",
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
      <span
        className={cn(
          "inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold",
          theme.soft,
          theme.text,
        )}
      >
        {MEETING_TYPE_LABEL[meeting.type]}
      </span>
      <h3 className="mt-2 text-base leading-snug font-semibold">
        {meeting.title}
      </h3>
      <LeadLink
        dealId={meeting.deal_id}
        className="mt-0.5 block text-sm text-primary"
      />
      <dl className="mt-3 flex flex-col gap-2 text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <Clock className="size-4 shrink-0" aria-hidden />
          <span>
            {dayLabel(meeting.starts_at)} · {timeRange(meeting)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <HostChip id={meeting.host_sales_id} />
          {meeting.attendee_emails.length > 0 && (
            <span
              className="inline-flex items-center gap-1"
              title={meeting.attendee_emails.join(", ")}
            >
              <Users className="size-3.5" aria-hidden />
              {meeting.attendee_emails.length} guest
              {meeting.attendee_emails.length > 1 ? "s" : ""}
            </span>
          )}
        </div>
      </dl>
      <JoinButton meeting={meeting} className="mt-4 w-full" />
    </section>
  );
};

/** Past meetings still missing their outcome, compact, with Wrap up. */
export const WrapUpCard = ({
  meetings,
  total,
}: {
  meetings: Meeting[];
  total: number;
}) => (
  <SideCard
    title={
      <>
        Wrap these up
        <span className="ml-auto rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-700 tabular-nums dark:text-amber-300">
          {total}
        </span>
      </>
    }
    className="border-amber-500/40"
  >
    <ul className="flex flex-col divide-y">
      {meetings.map((meeting) => (
        <li key={meeting.id} className="flex flex-col gap-2 py-2.5 first:pt-0">
          <div className="flex min-w-0 items-start gap-2.5">
            <span
              className={cn(
                "mt-1 size-2 shrink-0 rounded-full",
                MEETING_TYPE_THEME[meeting.type].bar,
              )}
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium" title={meeting.title}>
                {meeting.title}
              </p>
              <p className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                <span className="shrink-0">
                  {dayLabel(meeting.starts_at)} ·
                </span>
                <LeadLink dealId={meeting.deal_id} />
              </p>
            </div>
          </div>
          <div className="flex justify-end">
            <MeetingActions meeting={meeting} />
          </div>
        </li>
      ))}
    </ul>
  </SideCard>
);

/**
 * Monday–Sunday cells: weekday, date (today in a brand disc), a coloured
 * dot per meeting (its type) and the count. Picking a day focuses the
 * agenda on it; picking it again shows the whole week.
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
        const count = dayMeetings.length;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onSelect(isSelected ? null : key)}
            aria-pressed={isSelected}
            aria-label={`${day.toLocaleDateString("en-IN", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}, ${count} meeting${count === 1 ? "" : "s"}`}
            className={cn(
              "flex flex-col items-center gap-1.5 rounded-xl border px-1 py-2.5 transition-colors",
              isSelected
                ? "border-foreground/70 bg-secondary"
                : "border-transparent hover:bg-secondary/70",
            )}
          >
            <span className="text-[11px] font-medium text-muted-foreground uppercase">
              {day.toLocaleDateString("en-IN", { weekday: "short" })}
            </span>
            <span
              className={cn(
                "flex size-8 items-center justify-center rounded-full text-base font-semibold tabular-nums",
                isToday && "bg-brand text-brand-foreground",
              )}
            >
              {day.getDate()}
            </span>
            <span className="flex h-1.5 items-center gap-0.5">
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
            <span
              className={cn(
                "hidden text-[11px] sm:block",
                count ? "text-foreground" : "text-muted-foreground/60",
              )}
            >
              {count ? `${count} meeting${count === 1 ? "" : "s"}` : "Free"}
            </span>
          </button>
        );
      })}
    </div>
  );
};
