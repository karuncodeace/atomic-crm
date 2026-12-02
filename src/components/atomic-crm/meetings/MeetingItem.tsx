import { CheckCircle2, Clock, UserX, Users } from "lucide-react";
import { cn } from "@/lib/utils";

import type { Meeting } from "../types";
import {
  HostChip,
  JoinButton,
  LeadLink,
  MeetingActions,
} from "./MeetingActions";
import {
  dayLabel,
  durationMinutes,
  MEETING_STATUS_LABEL,
  MEETING_TYPE_LABEL,
  MEETING_TYPE_THEME,
  needsOutcome,
  startsIn,
  timeRange,
} from "./meetingModel";

/**
 * One meeting as a row: a colour bar for its type, the time column, the
 * title with the lead and host, and Join / Wrap up / ⋯ on the right. A done
 * meeting shows its outcome and notes.
 */
export const MeetingItem = ({
  meeting,
  showDate = true,
  showLead = false,
}: {
  meeting: Meeting;
  showDate?: boolean;
  showLead?: boolean;
}) => {
  const theme = MEETING_TYPE_THEME[meeting.type];
  const isUpcoming =
    meeting.status === "scheduled" && Date.parse(meeting.ends_at) >= Date.now();
  const isLive = isUpcoming && startsIn(meeting) === "Live now";

  return (
    <article
      className={cn(
        "group relative flex gap-3 overflow-hidden rounded-xl border bg-card py-3 pr-3 pl-4 transition-shadow hover:shadow-card",
        meeting.status === "cancelled" && "opacity-55",
        isLive && "ring-2 ring-emerald-500/60",
      )}
    >
      <span
        className={cn("absolute inset-y-0 left-0 w-1", theme.bar)}
        aria-hidden
      />

      {/* time column */}
      <div className="w-20 shrink-0 text-xs leading-tight">
        {showDate && (
          <p className="font-semibold text-foreground">
            {dayLabel(meeting.starts_at)}
          </p>
        )}
        <p
          className={cn(
            "tabular-nums",
            showDate
              ? "text-muted-foreground"
              : "font-semibold text-foreground",
          )}
        >
          {timeRange(meeting).split(" – ")[0]}
        </p>
        <p className="mt-0.5 flex items-center gap-1 text-muted-foreground">
          <Clock className="size-3" aria-hidden />
          {durationMinutes(meeting)} min
        </p>
      </div>

      {/* details */}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-semibold",
              theme.soft,
              theme.text,
            )}
          >
            {MEETING_TYPE_LABEL[meeting.type]}
          </span>
          <StatusPill meeting={meeting} isLive={isLive} />
          {isUpcoming && !isLive && (showDate || isWithinHalfDay(meeting)) && (
            <span className="text-[11px] text-muted-foreground">
              {startsIn(meeting)}
            </span>
          )}
        </div>
        <h3
          className="text-sm leading-snug font-semibold"
          title={meeting.title}
        >
          {meeting.title}
        </h3>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {showLead && (
            <LeadLink dealId={meeting.deal_id} className="text-primary" />
          )}
          <HostChip id={meeting.host_sales_id} />
          {meeting.attendee_emails.length > 0 && (
            <span
              className="inline-flex items-center gap-1 text-muted-foreground"
              title={meeting.attendee_emails.join(", ")}
            >
              <Users className="size-3.5" aria-hidden />
              {meeting.attendee_emails.length} guest
              {meeting.attendee_emails.length > 1 ? "s" : ""}
            </span>
          )}
        </div>
        {meeting.outcome_notes && (
          <p className="rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs whitespace-pre-line text-muted-foreground">
            {meeting.outcome_notes}
          </p>
        )}
      </div>

      {/* actions */}
      <div className="flex shrink-0 flex-col items-end gap-2">
        <MeetingActions meeting={meeting} />
        <JoinButton meeting={meeting} />
      </div>
    </article>
  );
};

const HALF_DAY_MS = 12 * 60 * 60 * 1000;

/** Under 12 h away, startsIn gives a countdown ("in 2 h"), not a date. */
const isWithinHalfDay = (meeting: Meeting) =>
  Date.parse(meeting.starts_at) - Date.now() < HALF_DAY_MS;

const StatusPill = ({
  meeting,
  isLive,
}: {
  meeting: Meeting;
  isLive: boolean;
}) => {
  if (isLive) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
        <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
        Live now
      </span>
    );
  }
  if (needsOutcome(meeting)) {
    return (
      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
        Outcome needed
      </span>
    );
  }
  if (meeting.status === "completed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="size-3" aria-hidden />
        Completed
      </span>
    );
  }
  if (meeting.status === "no_show") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
        <UserX className="size-3" aria-hidden />
        No-show
      </span>
    );
  }
  if (meeting.status === "cancelled") {
    return (
      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground line-through">
        {MEETING_STATUS_LABEL.cancelled}
      </span>
    );
  }
  return null;
};
