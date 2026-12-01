import { useEffect, useState } from "react";
import { AlertTriangle, CalendarCheck2, Video } from "lucide-react";
import {
  useDataProvider,
  useGetIdentity,
  useGetMany,
  useGetOne,
  useNotify,
  type Identifier,
} from "ra-core";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import type { CrmDataProvider } from "../providers/types";
import type { Company, Contact, Deal, Meeting, MeetingType } from "../types";
import {
  DURATIONS_MINUTES,
  fromInputs,
  isEmail,
  MEETING_TYPE_LABEL,
  MEETING_TYPES,
  nextHalfHour,
  overlapping,
  parseEmails,
  timeRange,
  toDateInput,
  toTimeInput,
} from "./meetingModel";
import {
  useGoogleBusy,
  useGoogleConnections,
  useHostMeetings,
  useHosts,
  useRefreshMeetings,
} from "./useMeetingData";

interface BookMeetingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deal: Deal;
  /** Given: reschedule this meeting instead of booking a new one. */
  meeting?: Meeting;
  /** Type picked when the dialog opens (e.g. "demo" after a discovery). */
  initialType?: MeetingType;
}

/**
 * Book (or reschedule) a meeting on a lead. When the host has connected
 * Google Calendar the event is created there with a Meet link and Google
 * emails the invites; otherwise a link can be pasted.
 */
export const BookMeetingDialog = ({
  open,
  onOpenChange,
  deal,
  meeting,
  initialType,
}: BookMeetingDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-lg">
      {open ? (
        <BookMeetingForm
          deal={deal}
          meeting={meeting}
          initialType={initialType}
          onDone={() => onOpenChange(false)}
        />
      ) : null}
    </DialogContent>
  </Dialog>
);

const contactEmails = (contacts: Contact[] | undefined) =>
  (contacts ?? [])
    .flatMap((contact) => contact.email_jsonb ?? [])
    .map((entry) => entry.email)
    .filter(Boolean);

const BookMeetingForm = ({
  deal,
  meeting,
  initialType,
  onDone,
}: {
  deal: Deal;
  meeting?: Meeting;
  initialType?: MeetingType;
  onDone: () => void;
}) => {
  const isReschedule = !!meeting;
  const dataProvider = useDataProvider<CrmDataProvider>();
  const notify = useNotify();
  const refreshMeetings = useRefreshMeetings();
  const { identity } = useGetIdentity();
  const { data: hosts } = useHosts();
  const { emailOf } = useGoogleConnections();
  const { data: company } = useGetOne<Company>(
    "companies",
    { id: deal.company_id },
    { enabled: deal.company_id != null },
  );
  const { data: contacts } = useGetMany<Contact>("contacts_summary", {
    ids: deal.contact_ids ?? [],
  });

  const start = meeting ? new Date(meeting.starts_at) : nextHalfHour();
  const [type, setType] = useState<MeetingType>(
    meeting?.type ?? initialType ?? "discovery",
  );
  const [title, setTitle] = useState(meeting?.title ?? "");
  const [titleEdited, setTitleEdited] = useState(isReschedule);
  const [day, setDay] = useState(toDateInput(start));
  const [time, setTime] = useState(toTimeInput(start));
  const [duration, setDuration] = useState(
    meeting
      ? Math.round(
          (Date.parse(meeting.ends_at) - Date.parse(meeting.starts_at)) /
            60_000,
        )
      : 30,
  );
  const [hostId, setHostId] = useState<Identifier | undefined>(
    meeting?.host_sales_id,
  );
  const [guests, setGuests] = useState(
    meeting ? meeting.attendee_emails.join(", ") : "",
  );
  const [guestsEdited, setGuestsEdited] = useState(isReschedule);
  const [agenda, setAgenda] = useState(meeting?.agenda ?? "");
  const [link, setLink] = useState(meeting?.meet_link ?? "");
  const [saving, setSaving] = useState(false);

  // defaults that arrive asynchronously, unless the user already typed
  useEffect(() => {
    if (hostId == null && identity?.id != null) setHostId(identity.id);
  }, [hostId, identity?.id]);
  useEffect(() => {
    if (!titleEdited) {
      setTitle(
        `${MEETING_TYPE_LABEL[type]} – ${company?.name ?? deal.name}`.trim(),
      );
    }
  }, [type, company?.name, deal.name, titleEdited]);
  useEffect(() => {
    if (!guestsEdited && contacts) {
      setGuests(contactEmails(contacts).join(", "));
    }
  }, [contacts, guestsEdited]);

  const startsAt = fromInputs(day, time);
  const endsAt = startsAt
    ? new Date(Date.parse(startsAt) + duration * 60_000).toISOString()
    : null;
  const dayStart = fromInputs(day, "00:00");
  const dayEnd = dayStart
    ? new Date(Date.parse(dayStart) + 24 * 60 * 60_000).toISOString()
    : null;
  const hostGoogleEmail = emailOf(hostId);
  const usesGoogle = isReschedule
    ? !!meeting?.google_event_id
    : !!hostGoogleEmail;

  const { data: hostMeetings } = useHostMeetings(hostId, dayStart, dayEnd);
  const { data: googleBusy } = useGoogleBusy(
    hostId,
    dayStart,
    dayEnd,
    !!hostGoogleEmail,
  );
  const crmBusy = (hostMeetings ?? [])
    .filter((other) => other.id !== meeting?.id)
    .map((other) => ({
      start: other.starts_at,
      end: other.ends_at,
      label: other.title,
    }));
  // Google also lists the CRM meetings booked there: keep each slot once
  const busy = [
    ...crmBusy,
    ...(googleBusy?.busy ?? [])
      .filter(
        (slot) =>
          !crmBusy.some(
            (crm) =>
              Date.parse(crm.start) === Date.parse(slot.start) &&
              Date.parse(crm.end) === Date.parse(slot.end),
          ),
      )
      .filter(
        (slot) =>
          !meeting ||
          Date.parse(slot.start) !== Date.parse(meeting.starts_at) ||
          Date.parse(slot.end) !== Date.parse(meeting.ends_at),
      )
      .map((slot) => ({ ...slot, label: "Busy (Google Calendar)" })),
  ].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const clashes = startsAt && endsAt ? overlapping(busy, startsAt, endsAt) : [];

  const emails = parseEmails(guests);
  const badEmail = emails.find((email) => !isEmail(email));
  const isPast = startsAt != null && Date.parse(startsAt) < Date.now();
  const canSave =
    !!startsAt && !!title.trim() && hostId != null && !badEmail && !saving;

  const submit = async () => {
    if (!canSave || !startsAt) return;
    setSaving(true);
    try {
      const common = {
        title: title.trim(),
        starts_at: startsAt,
        duration_minutes: duration,
        attendee_emails: emails,
        agenda: agenda.trim() || null,
        meet_link: usesGoogle ? null : link.trim() || null,
      };
      const result = meeting
        ? await dataProvider.rescheduleMeeting({ id: meeting.id, ...common })
        : await dataProvider.bookMeeting({
            ...common,
            deal_id: deal.id,
            contact_id: deal.contact_ids?.[0] ?? null,
            host_sales_id: hostId as Identifier,
            type,
          });
      await refreshMeetings();
      notify(
        result.google
          ? "Meeting saved on Google Calendar. Invites sent."
          : "Meeting saved.",
        { type: "success" },
      );
      onDone();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save", {
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {isReschedule ? "Reschedule meeting" : "Book a meeting"}
        </DialogTitle>
        <DialogDescription>{company?.name ?? deal.name}</DialogDescription>
      </DialogHeader>

      <div className="flex max-h-[65vh] flex-col gap-4 overflow-y-auto px-0.5">
        {!isReschedule && (
          <Field label="Type">
            <Select
              value={type}
              onValueChange={(value) => value && setType(value as MeetingType)}
            >
              <SelectTrigger className="w-full">
                <SelectValue>
                  {MEETING_TYPES.find((option) => option.value === type)?.label}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {MEETING_TYPES.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}

        <Field label="Title" htmlFor="meeting-title">
          <Input
            id="meeting-title"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setTitleEdited(true);
            }}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_auto_auto]">
          <Field label="Date" htmlFor="meeting-day">
            <Input
              id="meeting-day"
              type="date"
              value={day}
              onChange={(event) => setDay(event.target.value)}
            />
          </Field>
          <Field label="Time" htmlFor="meeting-time">
            <Input
              id="meeting-time"
              type="time"
              step={300}
              value={time}
              onChange={(event) => setTime(event.target.value)}
            />
          </Field>
          <Field label="Duration">
            <Select
              value={String(duration)}
              onValueChange={(value) => value && setDuration(Number(value))}
            >
              <SelectTrigger className="w-full">
                <SelectValue>{duration} min</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {DURATIONS_MINUTES.map((minutes) => (
                  <SelectItem key={minutes} value={String(minutes)}>
                    {minutes} min
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        {isPast && (
          <p className="-mt-2 text-xs text-amber-600 dark:text-amber-400">
            This time is in the past.
          </p>
        )}

        {!isReschedule && (
          <Field label="Host">
            <Select
              value={hostId != null ? String(hostId) : ""}
              onValueChange={(value) => value && setHostId(value)}
            >
              <SelectTrigger className="w-full">
                <SelectValue>
                  {(() => {
                    const host = hosts?.find(
                      (sale) => String(sale.id) === String(hostId),
                    );
                    return host
                      ? `${host.first_name} ${host.last_name}`
                      : "Choose a host";
                  })()}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(hosts ?? []).map((sale) => (
                  <SelectItem key={sale.id} value={String(sale.id)}>
                    {sale.first_name} {sale.last_name}
                    {emailOf(sale.id) ? " · Google" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}

        <BusyList busy={busy} clashes={clashes} />

        <Field
          label="Guests"
          htmlFor="meeting-guests"
          hint="Client and teammate emails, separated by commas"
        >
          <Textarea
            id="meeting-guests"
            rows={2}
            value={guests}
            onChange={(event) => {
              setGuests(event.target.value);
              setGuestsEdited(true);
            }}
          />
          {badEmail && (
            <p className="text-xs text-destructive">
              Not a valid email: {badEmail}
            </p>
          )}
        </Field>

        {usesGoogle ? (
          <p className="flex items-start gap-2 rounded-lg border bg-muted/50 px-3 py-2 text-sm">
            <Video className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>
              {isReschedule
                ? "Google Calendar will be updated and guests notified."
                : `A Google Meet link will be created on ${hostGoogleEmail}'s calendar and Google will email the invites.`}
            </span>
          </p>
        ) : (
          <Field
            label="Meeting link"
            htmlFor="meeting-link"
            hint={
              isReschedule
                ? undefined
                : "The host has not connected Google Calendar (Profile page): paste a Meet / Zoom link, or leave empty."
            }
          >
            <Input
              id="meeting-link"
              type="url"
              placeholder="https://meet.google.com/..."
              value={link}
              onChange={(event) => setLink(event.target.value)}
            />
          </Field>
        )}

        <Field label="Agenda" htmlFor="meeting-agenda">
          <Textarea
            id="meeting-agenda"
            rows={3}
            value={agenda}
            onChange={(event) => setAgenda(event.target.value)}
          />
        </Field>
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={saving}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={!canSave}>
          <CalendarCheck2 className="size-4" />
          {saving ? "Saving…" : isReschedule ? "Save new time" : "Book meeting"}
        </Button>
      </DialogFooter>
    </>
  );
};

const Field = ({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  children: React.ReactNode;
}) => (
  <div className="flex flex-col gap-1.5">
    <Label htmlFor={htmlFor}>{label}</Label>
    {children}
    {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
  </div>
);

/** The host's busy slots that day, the clashing ones highlighted. */
const BusyList = ({
  busy,
  clashes,
}: {
  busy: { start: string; end: string; label: string }[];
  clashes: { start: string; end: string }[];
}) => {
  if (busy.length === 0) return null;
  return (
    <div className="rounded-lg border px-3 py-2 text-sm">
      {clashes.length > 0 ? (
        <p className="mb-1 flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
          <AlertTriangle className="size-4" />
          The host is busy at this time
        </p>
      ) : (
        <p className="mb-1 text-xs text-muted-foreground">
          Host already busy that day:
        </p>
      )}
      <ul className="flex flex-col gap-0.5">
        {busy.map((slot) => {
          const clash = clashes.some(
            (other) => other.start === slot.start && other.end === slot.end,
          );
          return (
            <li
              key={`${slot.start}-${slot.end}-${slot.label}`}
              className={
                clash
                  ? "font-medium text-amber-700 dark:text-amber-300"
                  : "text-muted-foreground"
              }
            >
              {timeRange({ starts_at: slot.start, ends_at: slot.end })} ·{" "}
              {slot.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
};
