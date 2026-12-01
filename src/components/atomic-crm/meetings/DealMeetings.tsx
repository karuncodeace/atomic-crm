import { useState } from "react";
import { CalendarPlus } from "lucide-react";
import { useGetList } from "ra-core";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

import type { Deal, Meeting } from "../types";
import { BookMeetingDialog } from "./BookMeetingDialog";
import { MeetingItem } from "./MeetingItem";

/** Lead page: its meetings (coming up first, then past) and Book meeting. */
export const DealMeetings = ({ deal }: { deal: Deal }) => {
  const [isBooking, setBooking] = useState(false);
  const { data } = useGetList<Meeting>("meetings", {
    pagination: { page: 1, perPage: 50 },
    sort: { field: "starts_at", order: "DESC" },
    filter: { deal_id: deal.id },
  });
  const meetings = data ?? [];
  const now = Date.now();
  const upcoming = meetings
    .filter(
      (meeting) =>
        meeting.status === "scheduled" && Date.parse(meeting.ends_at) >= now,
    )
    .reverse();
  const past = meetings.filter((meeting) => !upcoming.includes(meeting));

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 border-b pb-1">
          <h2 className="text-sm font-medium">Meetings</h2>
          {!deal.archived_at && (
            <Button size="sm" onClick={() => setBooking(true)}>
              <CalendarPlus className="size-4" />
              Book meeting
            </Button>
          )}
        </div>
        {meetings.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No meetings yet. Book a discovery call or a demo.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {/* one keyed list: a meeting moving from upcoming to past keeps
                its row (and an open wrap-up dialog) instead of remounting */}
            {[
              ...upcoming.map((meeting) => (
                <MeetingItem key={meeting.id} meeting={meeting} />
              )),
              past.length > 0 ? (
                <p
                  key="past-label"
                  className="mt-1 text-xs font-medium tracking-wide text-muted-foreground uppercase"
                >
                  Past
                </p>
              ) : null,
              ...past.map((meeting) => (
                <MeetingItem key={meeting.id} meeting={meeting} />
              )),
            ]}
          </div>
        )}
      </CardContent>
      <BookMeetingDialog
        open={isBooking}
        onOpenChange={setBooking}
        deal={deal}
      />
    </Card>
  );
};
