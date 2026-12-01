import { useState } from "react";
import { Link } from "react-router";
import {
  CalendarClock,
  CheckCircle2,
  MoreHorizontal,
  Sparkles,
  Video,
  XCircle,
} from "lucide-react";
import {
  useDataProvider,
  useGetOne,
  useNotify,
  type Identifier,
} from "ra-core";
import { Button, buttonVariants } from "@/components/ui/button";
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

import { PersonAvatar } from "../dashboard/PersonAvatar";
import type { CrmDataProvider } from "../providers/types";
import type { Company, Deal, Meeting, Sale } from "../types";
import { BookMeetingDialog } from "./BookMeetingDialog";
import { CompleteMeetingDialog } from "./CompleteMeetingDialog";
import { dayLabel, isWebLink, needsOutcome, timeRange } from "./meetingModel";
import { useRefreshMeetings } from "./useMeetingData";

/** Building blocks shared by the meeting rows (lead page, Meetings page). */

export const JoinButton = ({
  meeting,
  size = "sm",
  className,
}: {
  meeting: Meeting;
  size?: "sm" | "default" | "lg";
  className?: string;
}) => {
  if (meeting.status !== "scheduled" || !isWebLink(meeting.meet_link)) {
    return null;
  }
  // a real link (it opens the meeting), styled as a button
  return (
    <a
      href={meeting.meet_link}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        buttonVariants({
          size,
          variant: needsOutcome(meeting) ? "outline" : "default",
        }),
        "w-fit",
        className,
      )}
    >
      <Video className="size-4" />
      Join
    </a>
  );
};

type MeetingDialog = "reschedule" | "complete" | "cancel" | null;

/**
 * The ⋯ menu of a scheduled meeting (record outcome, reschedule, cancel),
 * plus a "Wrap up" button once the meeting is over, with their dialogs.
 */
export const MeetingActions = ({ meeting }: { meeting: Meeting }) => {
  const [dialog, setDialog] = useState<MeetingDialog>(null);
  const isScheduled = meeting.status === "scheduled";
  const isOver = needsOutcome(meeting);

  // The dialogs stay mounted after the meeting stops being "scheduled":
  // saving the outcome refreshes it, and the success screen must survive.
  return (
    <div className="flex shrink-0 items-center gap-1">
      {isOver && (
        <Button
          size="sm"
          className="bg-amber-500 text-white hover:bg-amber-600"
          onClick={() => setDialog("complete")}
        >
          <Sparkles className="size-4" />
          Wrap up
        </Button>
      )}
      {isScheduled && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label="Meeting actions"
              />
            }
          >
            <MoreHorizontal className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem
              className="gap-2"
              onClick={() => setDialog("complete")}
            >
              <CheckCircle2 className="size-4" />
              Record outcome
            </DropdownMenuItem>
            <DropdownMenuItem
              className="gap-2"
              onClick={() => setDialog("reschedule")}
            >
              <CalendarClock className="size-4" />
              Reschedule
            </DropdownMenuItem>
            <DropdownMenuItem
              className="gap-2 text-destructive"
              onClick={() => setDialog("cancel")}
            >
              <XCircle className="size-4" />
              Cancel meeting
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {dialog === "reschedule" && (
        <RescheduleDialog meeting={meeting} onClose={() => setDialog(null)} />
      )}
      {dialog === "complete" && (
        <CompleteMeetingDialog
          open
          onOpenChange={(open) => !open && setDialog(null)}
          meeting={meeting}
        />
      )}
      <CancelMeetingDialog
        open={dialog === "cancel"}
        onOpenChange={(open) => !open && setDialog(null)}
        meeting={meeting}
      />
    </div>
  );
};

/** Host avatar and name. */
export const HostChip = ({ id }: { id: Identifier }) => {
  const { data } = useGetOne<Sale>("sales", { id });
  if (!data) return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <PersonAvatar
        firstName={data.first_name}
        lastName={data.last_name}
        avatar={data.avatar}
        className="size-5"
      />
      <span>
        {data.first_name} {data.last_name}
      </span>
    </span>
  );
};

/** The lead's company (or lead name), linking to the lead page. */
export const LeadLink = ({
  dealId,
  className,
}: {
  dealId: Identifier;
  className?: string;
}) => {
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
      className={cn("truncate font-medium hover:underline", className)}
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
