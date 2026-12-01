import { useState } from "react";
import { useDataProvider, useNotify } from "ra-core";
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
import { Textarea } from "@/components/ui/textarea";

import type { CrmDataProvider } from "../providers/types";
import type { Meeting } from "../types";
import { useRefreshMeetings } from "./useMeetingData";

/**
 * After the meeting: Completed (moves a discovery / demo lead to its
 * "Completed" stage) or No-show, with notes and an optional recording link
 * that is added to the lead's meeting links.
 */
export const CompleteMeetingDialog = ({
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
  const [status, setStatus] = useState<"completed" | "no_show">("completed");
  const [notes, setNotes] = useState("");
  const [recording, setRecording] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    try {
      await dataProvider.completeMeeting({
        id: meeting.id,
        status,
        outcome_notes: notes.trim() || null,
        recording_url: status === "completed" ? recording.trim() || null : null,
      });
      await refreshMeetings();
      notify(status === "completed" ? "Meeting completed" : "Marked no-show", {
        type: "success",
      });
      onOpenChange(false);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save", {
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>How did it go?</DialogTitle>
          <DialogDescription>{meeting.title}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={status === "completed" ? "default" : "outline"}
              onClick={() => setStatus("completed")}
            >
              Completed
            </Button>
            <Button
              type="button"
              variant={status === "no_show" ? "default" : "outline"}
              onClick={() => setStatus("no_show")}
            >
              No-show
            </Button>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="meeting-notes">Notes</Label>
            <Textarea
              id="meeting-notes"
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>
          {status === "completed" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="meeting-recording">
                Recording link (optional)
              </Label>
              <Input
                id="meeting-recording"
                type="url"
                placeholder="https://drive.google.com/..."
                value={recording}
                onChange={(event) => setRecording(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Added to the lead's meeting links.
              </p>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
