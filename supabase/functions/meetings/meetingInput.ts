import { MEETING_TYPES, type MeetingType } from "./meetingStages.ts";

/**
 * Validation of the meetings function's requests. Everything comes from the
 * browser, so nothing is trusted: each field is checked and normalized.
 */

export const DURATIONS_MINUTES = [15, 30, 45, 60, 90, 120];
const MAX_ATTENDEES = 20;
const MAX_TITLE = 200;
const MAX_TEXT = 5000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class InputError extends Error {}

const asObject = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new InputError("Invalid request body");
  }
  return value as Record<string, unknown>;
};

const positiveId = (value: unknown, field: string): number => {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new InputError(`Invalid ${field}`);
  }
  return id;
};

const optionalText = (value: unknown, field: string, max = MAX_TEXT) => {
  if (value == null || value === "") return null;
  if (typeof value !== "string") throw new InputError(`Invalid ${field}`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw new InputError(`${field} is too long`);
  return trimmed || null;
};

/** An http(s) link, or null. */
export const optionalLink = (value: unknown, field: string) => {
  const text = optionalText(value, field, 2000);
  if (!text) return null;
  try {
    const { protocol } = new URL(text);
    if (protocol === "https:" || protocol === "http:") return text;
  } catch {
    // falls through
  }
  throw new InputError(`${field} must be a full http(s) link`);
};

const emails = (value: unknown): string[] => {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new InputError("Invalid attendees");
  const list = [
    ...new Set(
      value.map((email) => {
        if (typeof email !== "string" || !EMAIL.test(email.trim())) {
          throw new InputError(`Invalid attendee email: ${String(email)}`);
        }
        return email.trim().toLowerCase();
      }),
    ),
  ];
  if (list.length > MAX_ATTENDEES) throw new InputError("Too many attendees");
  return list;
};

/** Start time and length: a valid date, and one of the offered durations. */
const schedule = (raw: Record<string, unknown>) => {
  const startsAt = new Date(String(raw.starts_at ?? ""));
  if (Number.isNaN(startsAt.getTime())) {
    throw new InputError("Invalid start time");
  }
  const duration = Number(raw.duration_minutes);
  if (!DURATIONS_MINUTES.includes(duration)) {
    throw new InputError("Invalid duration");
  }
  const endsAt = new Date(startsAt.getTime() + duration * 60_000);
  return { starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString() };
};

export interface BookInput {
  deal_id: number;
  contact_id: number | null;
  host_sales_id: number;
  type: MeetingType;
  title: string;
  starts_at: string;
  ends_at: string;
  attendee_emails: string[];
  agenda: string | null;
  meet_link: string | null;
}

export const parseBook = (body: unknown): BookInput => {
  const raw = asObject(body);
  if (!MEETING_TYPES.includes(raw.type as MeetingType)) {
    throw new InputError("Invalid meeting type");
  }
  const title = optionalText(raw.title, "Title", MAX_TITLE);
  if (!title) throw new InputError("Title is required");
  return {
    deal_id: positiveId(raw.deal_id, "lead"),
    contact_id:
      raw.contact_id == null ? null : positiveId(raw.contact_id, "contact"),
    host_sales_id: positiveId(raw.host_sales_id, "host"),
    type: raw.type as MeetingType,
    title,
    ...schedule(raw),
    attendee_emails: emails(raw.attendee_emails),
    agenda: optionalText(raw.agenda, "Agenda"),
    meet_link: optionalLink(raw.meet_link, "Meeting link"),
  };
};

export interface RescheduleInput {
  id: number;
  title: string;
  starts_at: string;
  ends_at: string;
  attendee_emails: string[];
  agenda: string | null;
  meet_link: string | null;
}

export const parseReschedule = (body: unknown): RescheduleInput => {
  const raw = asObject(body);
  const title = optionalText(raw.title, "Title", MAX_TITLE);
  if (!title) throw new InputError("Title is required");
  return {
    id: positiveId(raw.id, "meeting"),
    title,
    ...schedule(raw),
    attendee_emails: emails(raw.attendee_emails),
    agenda: optionalText(raw.agenda, "Agenda"),
    meet_link: optionalLink(raw.meet_link, "Meeting link"),
  };
};

export interface CompleteInput {
  id: number;
  status: "completed" | "no_show";
  outcome_notes: string | null;
  recording_url: string | null;
}

export const parseComplete = (body: unknown): CompleteInput => {
  const raw = asObject(body);
  if (raw.status !== "completed" && raw.status !== "no_show") {
    throw new InputError("Invalid status");
  }
  return {
    id: positiveId(raw.id, "meeting"),
    status: raw.status,
    outcome_notes: optionalText(raw.outcome_notes, "Notes"),
    recording_url: optionalLink(raw.recording_url, "Recording link"),
  };
};

export const parseId = (body: unknown): number =>
  positiveId(asObject(body).id, "meeting");

export const parseBusy = (body: unknown) => {
  const raw = asObject(body);
  const from = new Date(String(raw.from ?? ""));
  const to = new Date(String(raw.to ?? ""));
  if (
    Number.isNaN(from.getTime()) ||
    Number.isNaN(to.getTime()) ||
    to <= from
  ) {
    throw new InputError("Invalid time range");
  }
  if (to.getTime() - from.getTime() > 31 * 24 * 60 * 60 * 1000) {
    throw new InputError("Time range too long");
  }
  return {
    host_sales_id: positiveId(raw.host_sales_id, "host"),
    from: from.toISOString(),
    to: to.toISOString(),
  };
};
