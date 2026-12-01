import { useState } from "react";
import { Link } from "react-router";
import {
  CalendarClock,
  CheckCircle2,
  MoreHorizontal,
  Video,
  XCircle,
} from "lucide-react";
import {
  useDataProvider,
  useGetOne,
  useNotify,
  type Identifier,
} from "ra-core";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import type { CrmDataProvider } from "../providers/types";
import type { Company, Deal, Meeting, Sale } from "../types";
import { BookMeetingDialog } from "./BookMeetingDialog";
import { CompleteMeetingDialog } from "./CompleteMeetingDialog";
import {
  dayLabel,
  MEETING_STATUS_CLASSES,
  MEETING_STATUS_LABEL,
  MEETING_TYPE_LABEL,
  timeRange,
} from "./meetingModel";
import { useRefreshMeetings } from "./useMeetingData";

/** Never render a javascript: (or other non-web) link. */
const isWebLink = (value?: string | null): value is string =>
  !!value && /^https?:\/\//i.test(value);

/**
 * One meeting: when, what, who hosts, a Join button, and the follow-up
 * actions (reschedule, record the outcome, cancel) while it is scheduled.
 */
export const MeetingItem = ({
  meeting,
  showDate = true,
  showLead = false,
  compact = false,
}: {
  meeting: Meeting;
  showDate?: boolean;
  showLead?: boolean;
  compact?: boolean;
}) => {
  const [dialog, setDialog] = useState<
    "reschedule" | "complete" | "cancel" | null
  >(null);
  const isScheduled = meeting.status === "scheduled";
  const isOver = Date.parse(meeting.ends_at) < Date.now();

  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 rounded-xl border bg-card px-3 py-2.5",
        meeting.status === "cancelled" && "opacity-60",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground tabular-nums">
            {showDate ? `${dayLabel(meeting.starts_at)} · ` : ""}
            {timeRange(meeting)}
          </p>
          <p className="truncate text-sm font-medium" title={meeting.title}>
            {meeting.title}
          </p>
        </div>
        {isScheduled ? (
          <MeetingActions onPick={setDialog} needsOutcome={isOver} />
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <Badge variant="secondary">{MEETING_TYPE_LABEL[meeting.type]}</Badge>
        <Badge
          variant="outline"
          className={MEETING_STATUS_CLASSES[meeting.status]}
        >
          {isScheduled && isOver
            ? "Outcome needed"
            : MEETING_STATUS_LABEL[meeting.status]}
        </Badge>
        {!compact && <HostName id={meeting.host_sales_id} />}
        {showLead && <LeadLink dealId={meeting.deal_id} />}
      </div>

      {isScheduled && isWebLink(meeting.meet_link) && (
        <Button
          size="sm"
          variant={isOver ? "outline" : "default"}
          className="w-fit"
          render={
            <a
              href={meeting.meet_link}
              target="_blank"
              rel="noopener noreferrer"
            />
          }
        >
          <Video className="size-4" />
          Join
        </Button>
      )}

      {!compact && meeting.outcome_notes && (
        <p className="text-xs whitespace-pre-line text-muted-foreground">
          {meeting.outcome_notes}
        </p>
      )}

      {dialog === "reschedule" && (
        <RescheduleDialog meeting={meeting} onClose={() => setDialog(null)} />
      )}
      <CompleteMeetingDialog
        open={dialog === "complete"}
        onOpenChange={(open) => !open && setDialog(null)}
        meeting={meeting}
      />
      <CancelMeetingDialog
        open={dialog === "cancel"}
        onOpenChange={(open) => !open && setDialog(null)}
        meeting={meeting}
      />
    </div>
  );
};

const MeetingActions = ({
  onPick,
  needsOutcome,
}: {
  onPick: (dialog: "reschedule" | "complete" | "cancel") => void;
  needsOutcome: boolean;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={
        <Button
          variant={needsOutcome ? "outline" : "ghost"}
          size="icon"
          className="size-7 shrink-0"
          aria-label="Meeting actions"
        />
      }
    >
      <MoreHorizontal className="size-4" />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-48">
      <DropdownMenuItem className="gap-2" onClick={() => onPick("complete")}>
        <CheckCircle2 className="size-4" />
        Record outcome
      </DropdownMenuItem>
      <DropdownMenuItem className="gap-2" onClick={() => onPick("reschedule")}>
        <CalendarClock className="size-4" />
        Reschedule
      </DropdownMenuItem>
      <DropdownMenuItem
        className="gap-2 text-destructive"
        onClick={() => onPick("cancel")}
      >
        <XCircle className="size-4" />
        Cancel meeting
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

const HostName = ({ id }: { id: Identifier }) => {
  const { data } = useGetOne<Sale>("sales", { id });
  if (!data) return null;
  return (
    <span className="text-muted-foreground">
      Host: {data.first_name} {data.last_name}
    </span>
  );
};

const LeadLink = ({ dealId }: { dealId: Identifier }) => {
  const { data: deal } = useGetOne<Deal>("deals", { id: dealId });
  const { data: company } = useGetOne<Company>(
    "companies",
    { id: deal?.company_id },
    { enabled: deal?.company_id != null },
  );
  if (!deal) return null;
  return (
    <Link
      to={`/deals/${dealId}/show`}
      className="truncate font-medium text-primary hover:underline"
    >
      {company?.name ?? deal.name}
    </Link>
  );
};

/** The booking dialog needs the lead: fetched when rescheduling. */
const RescheduleDialog = ({
  meeting,
  onClose,
}: {
  meeting: Meeting;
  onClose: () => void;
}) => {
  const { data: deal } = useGetOne<Deal>("deals", { id: meeting.deal_id });
  if (!deal) return null;
  return (
    <BookMeetingDialog
      open
      onOpenChange={(open) => !open && onClose()}
      deal={deal}
      meeting={meeting}
    />
  );
};

const CancelMeetingDialog = ({
  open,
  onOpenChange,
  meeting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  meeting: Meeting;
}) => {
  const dataProvider = useDataProvider<CrmDataProvider>();
  const notify = useNotify();
  const refreshMeetings = useRefreshMeetings();
  const [saving, setSaving] = useState(false);

  const cancel = async () => {
    setSaving(true);
    try {
      await dataProvider.cancelMeeting(meeting.id);
      await refreshMeetings();
      notify(
        meeting.google_event_id
          ? "Meeting cancelled. Google notified the guests."
          : "Meeting cancelled.",
        { type: "success" },
      );
      onOpenChange(false);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not cancel", {
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Cancel this meeting?</DialogTitle>
          <DialogDescription>
            {meeting.title} · {dayLabel(meeting.starts_at)},{" "}
            {timeRange(meeting)}
            {meeting.google_event_id
              ? ". It is removed from Google Calendar and the guests are told."
              : "."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Keep it
          </Button>
          <Button variant="destructive" onClick={cancel} disabled={saving}>
            {saving ? "Cancelling…" : "Cancel meeting"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
