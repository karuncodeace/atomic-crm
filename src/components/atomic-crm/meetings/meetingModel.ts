import type { Meeting, MeetingStatus, MeetingType } from "../types";

/** Shared labels and time helpers of the meetings screens. */

export const MEETING_TYPES: { value: MeetingType; label: string }[] = [
  { value: "discovery", label: "Discovery meeting" },
  { value: "demo", label: "Demo" },
  { value: "follow_up", label: "Follow-up" },
  { value: "other", label: "Other" },
];

export const MEETING_TYPE_LABEL: Record<MeetingType, string> = {
  discovery: "Discovery",
  demo: "Demo",
  follow_up: "Follow-up",
  other: "Meeting",
};

/** Must match DURATIONS_MINUTES in the meetings edge function. */
export const DURATIONS_MINUTES = [15, 30, 45, 60, 90, 120];

export const MEETING_STATUS_LABEL: Record<MeetingStatus, string> = {
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No-show",
};

export const MEETING_STATUS_CLASSES: Record<MeetingStatus, string> = {
  scheduled:
    "border-sky-300 text-sky-700 dark:border-sky-700 dark:text-sky-300",
  completed:
    "border-emerald-300 text-emerald-700 dark:border-emerald-700 dark:text-emerald-300",
  cancelled:
    "border-zinc-300 text-zinc-500 line-through dark:border-zinc-600 dark:text-zinc-400",
  no_show:
    "border-rose-300 text-rose-700 dark:border-rose-700 dark:text-rose-300",
};

const TIME: Intl.DateTimeFormatOptions = {
  hour: "numeric",
  minute: "2-digit",
};

/** "10:30 am – 11:15 am" */
export const timeRange = (meeting: Pick<Meeting, "starts_at" | "ends_at">) =>
  `${new Date(meeting.starts_at).toLocaleTimeString("en-IN", TIME)} – ${new Date(
    meeting.ends_at,
  ).toLocaleTimeString("en-IN", TIME)}`;

/** "Wed, 3 Dec" */
export const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

const pad = (value: number) => String(value).padStart(2, "0");

/** YYYY-MM-DD of a date, local time. */
export const toDateInput = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** HH:MM of a date, local time. */
export const toTimeInput = (date: Date) =>
  `${pad(date.getHours())}:${pad(date.getMinutes())}`;

/** Local date + time inputs as an ISO instant, or null if incomplete. */
export const fromInputs = (day: string, time: string): string | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) {
    return null;
  }
  const date = new Date(`${day}T${time}`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

/** Next half hour from now: a sensible default start. */
export const nextHalfHour = (now = new Date()) => {
  const date = new Date(now);
  date.setSeconds(0, 0);
  date.setMinutes(date.getMinutes() < 30 ? 30 : 60);
  return date;
};

export interface TimeSpan {
  start: string;
  end: string;
}

/** The spans overlapping [start, end). */
export const overlapping = (
  spans: TimeSpan[],
  start: string,
  end: string,
): TimeSpan[] => {
  const from = Date.parse(start);
  const to = Date.parse(end);
  return spans.filter(
    (span) => Date.parse(span.start) < to && Date.parse(span.end) > from,
  );
};

/** Emails typed as "a@x.com, b@y.com" (commas, spaces or new lines). */
export const parseEmails = (text: string): string[] => [
  ...new Set(
    text
      .split(/[\s,;]+/)
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  ),
];

export const isEmail = (email: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

/** Monday 00:00 of the week holding `date`, local time. */
export const startOfWeek = (date: Date) => {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - offset);
  return start;
};

/** Colour of each meeting type: accent bar, soft background, text. */
export const MEETING_TYPE_THEME: Record<
  MeetingType,
  { bar: string; soft: string; text: string }
> = {
  discovery: {
    bar: "bg-violet-500",
    soft: "bg-violet-500/10",
    text: "text-violet-700 dark:text-violet-300",
  },
  demo: {
    bar: "bg-pink-500",
    soft: "bg-pink-500/10",
    text: "text-pink-700 dark:text-pink-300",
  },
  follow_up: {
    bar: "bg-sky-500",
    soft: "bg-sky-500/10",
    text: "text-sky-700 dark:text-sky-300",
  },
  other: {
    bar: "bg-slate-400",
    soft: "bg-slate-500/10",
    text: "text-slate-700 dark:text-slate-300",
  },
};

/** "Live now", "in 25 min", "in 3 h 10 min", "tomorrow 10:30 am"... */
export const startsIn = (
  meeting: Pick<Meeting, "starts_at" | "ends_at">,
  now = Date.now(),
): string => {
  const start = Date.parse(meeting.starts_at);
  const end = Date.parse(meeting.ends_at);
  if (start <= now && now < end) return "Live now";
  const minutes = Math.round((start - now) / 60_000);
  if (minutes < 60) return `in ${Math.max(minutes, 1)} min`;
  if (minutes < 12 * 60) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest ? `in ${hours} h ${rest} min` : `in ${hours} h`;
  }
  return `${dayLabel(meeting.starts_at)}, ${new Date(
    meeting.starts_at,
  ).toLocaleTimeString("en-IN", TIME)}`;
};

/** Length in minutes. */
export const durationMinutes = (
  meeting: Pick<Meeting, "starts_at" | "ends_at">,
) =>
  Math.round(
    (Date.parse(meeting.ends_at) - Date.parse(meeting.starts_at)) / 60_000,
  );

/** Never render a javascript: (or other non-web) link. */
export const isWebLink = (value?: string | null): value is string =>
  !!value && /^https?:\/\//i.test(value);

/** A scheduled meeting that has ended: its outcome is still to record. */
export const needsOutcome = (meeting: Meeting, now = Date.now()) =>
  meeting.status === "scheduled" && Date.parse(meeting.ends_at) < now;
