import { useState, type CSSProperties } from "react";
import {
  ArrowRight,
  CalendarPlus,
  Check,
  FileText,
  PartyPopper,
  UserX,
} from "lucide-react";
import { useDataProvider, useGetOne, useNotify } from "ra-core";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import { findDealLabel } from "../deals/dealUtils";
import type { CrmDataProvider } from "../providers/types";
import { useConfigurationContext } from "../root/ConfigurationContext";
import type { Deal, Meeting, MeetingType } from "../types";
import { BookMeetingDialog } from "./BookMeetingDialog";
import { MEETING_TYPE_LABEL, MEETING_TYPE_THEME } from "./meetingModel";
import { useRefreshMeetings } from "./useMeetingData";

type Outcome = "completed" | "no_show";

/** One-tap notes, appended to the notes box. */
const QUICK_NOTES = [
  "Very interested",
  "Asked about pricing",
  "Wants a demo",
  "Needs a proposal",
  "Decision maker joined",
  "Follow up next week",
];

/** Stage the "Start the proposal" step moves a lead to. */
const PROPOSAL_STAGE = "proposal_preparation";

/**
 * Wrap up a meeting: Completed or No-show, quick notes, a recording link.
 * Then a short celebration with where the lead moved and the obvious next
 * step (book the demo after a discovery call, start the proposal after a
 * demo, book again after a no-show).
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
  const [result, setResult] = useState<{
    outcome: Outcome;
    stage: string | null;
  } | null>(null);
  const [bookNext, setBookNext] = useState<MeetingType | null>(null);
  const { data: deal } = useGetOne<Deal>("deals", { id: meeting.deal_id });

  if (bookNext && deal) {
    return (
      <BookMeetingDialog
        open
        onOpenChange={(isOpen) => !isOpen && onOpenChange(false)}
        deal={deal}
        initialType={bookNext}
      />
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden sm:max-w-md">
        {result ? (
          <SuccessView
            meeting={meeting}
            deal={deal}
            outcome={result.outcome}
            stage={result.stage}
            onBook={setBookNext}
            onClose={() => onOpenChange(false)}
          />
        ) : (
          <OutcomeForm
            meeting={meeting}
            onSaved={setResult}
            onCancel={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};

const OutcomeForm = ({
  meeting,
  onSaved,
  onCancel,
}: {
  meeting: Meeting;
  onSaved: (result: { outcome: Outcome; stage: string | null }) => void;
  onCancel: () => void;
}) => {
  const dataProvider = useDataProvider<CrmDataProvider>();
  const notify = useNotify();
  const refreshMeetings = useRefreshMeetings();
  const [outcome, setOutcome] = useState<Outcome>("completed");
  const [notes, setNotes] = useState("");
  const [recording, setRecording] = useState("");
  const [saving, setSaving] = useState(false);
  const theme = MEETING_TYPE_THEME[meeting.type];

  const addNote = (note: string) =>
    setNotes((current) =>
      current.includes(note)
        ? current
        : `${current.trim()}${current.trim() ? "\n" : ""}${note}`,
    );

  const submit = async () => {
    setSaving(true);
    try {
      const { stage } = await dataProvider.completeMeeting({
        id: meeting.id,
        status: outcome,
        outcome_notes: notes.trim() || null,
        recording_url:
          outcome === "completed" ? recording.trim() || null : null,
      });
      await refreshMeetings();
      onSaved({ outcome, stage });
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
        <span
          className={cn(
            "w-fit rounded-full px-2 py-0.5 text-[11px] font-semibold",
            theme.soft,
            theme.text,
          )}
        >
          {MEETING_TYPE_LABEL[meeting.type]}
        </span>
        <DialogTitle>How did it go?</DialogTitle>
        <DialogDescription>{meeting.title}</DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2" role="radiogroup">
          <OutcomeCard
            selected={outcome === "completed"}
            onSelect={() => setOutcome("completed")}
            icon={<Check className="size-5" />}
            title="It happened"
            hint="The meeting took place"
            tone="emerald"
          />
          <OutcomeCard
            selected={outcome === "no_show"}
            onSelect={() => setOutcome("no_show")}
            icon={<UserX className="size-5" />}
            title="No-show"
            hint="The client did not join"
            tone="rose"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="meeting-notes">Notes</Label>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_NOTES.map((note) => (
              <button
                key={note}
                type="button"
                onClick={() => addNote(note)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs transition-colors hover:bg-secondary",
                  notes.includes(note) &&
                    "border-primary bg-primary/10 text-foreground",
                )}
              >
                {note}
              </button>
            ))}
          </div>
          <Textarea
            id="meeting-notes"
            rows={3}
            placeholder="What was discussed, what the client needs…"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>

        {outcome === "completed" && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="meeting-recording">Recording link (optional)</Label>
            <Input
              id="meeting-recording"
              type="url"
              placeholder="https://drive.google.com/..."
              value={recording}
              onChange={(event) => setRecording(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Saved in the lead's meeting links.
            </p>
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel} disabled={saving}>
          Not now
        </Button>
        <Button onClick={submit} disabled={saving}>
          {saving ? "Saving…" : "Save outcome"}
        </Button>
      </div>
    </>
  );
};

const OUTCOME_TONES = {
  emerald: {
    selected: "border-emerald-500 bg-emerald-500/10",
    icon: "bg-emerald-500 text-white",
  },
  rose: {
    selected: "border-rose-500 bg-rose-500/10",
    icon: "bg-rose-500 text-white",
  },
};

const OutcomeCard = ({
  selected,
  onSelect,
  icon,
  title,
  hint,
  tone,
}: {
  selected: boolean;
  onSelect: () => void;
  icon: React.ReactNode;
  title: string;
  hint: string;
  tone: keyof typeof OUTCOME_TONES;
}) => (
  <button
    type="button"
    role="radio"
    aria-checked={selected}
    onClick={onSelect}
    className={cn(
      "flex flex-col items-start gap-2 rounded-xl border-2 p-3 text-left transition-all",
      selected
        ? OUTCOME_TONES[tone].selected
        : "border-border hover:border-muted-foreground/40",
    )}
  >
    <span
      className={cn(
        "flex size-8 items-center justify-center rounded-full",
        selected ? OUTCOME_TONES[tone].icon : "bg-muted text-muted-foreground",
      )}
    >
      {icon}
    </span>
    <span>
      <span className="block text-sm font-semibold">{title}</span>
      <span className="block text-xs text-muted-foreground">{hint}</span>
    </span>
  </button>
);

const CONFETTI_COLORS = [
  "#8b5cf6",
  "#ec4899",
  "#f59e0b",
  "#10b981",
  "#0ea5e9",
  "#f43f5e",
];

/** 18 pieces flying out in a ring, each with its own angle and spin. */
const confettiPieces = Array.from({ length: 18 }, (_, index) => {
  const angle = (index / 18) * Math.PI * 2;
  const distance = 70 + (index % 3) * 22;
  return {
    color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
    style: {
      "--x": `${Math.round(Math.cos(angle) * distance)}px`,
      "--y": `${Math.round(Math.sin(angle) * distance)}px`,
      "--r": `${(index % 2 ? 1 : -1) * (120 + index * 15)}deg`,
      animationDelay: `${(index % 4) * 30}ms`,
    } as CSSProperties,
  };
});

const SuccessView = ({
  meeting,
  deal,
  outcome,
  stage,
  onBook,
  onClose,
}: {
  meeting: Meeting;
  deal: Deal | undefined;
  outcome: Outcome;
  stage: string | null;
  onBook: (type: MeetingType) => void;
  onClose: () => void;
}) => {
  const { dealStages } = useConfigurationContext();
  const isDone = outcome === "completed";

  return (
    <div className="flex flex-col items-center gap-4 py-2 text-center">
      <div className="relative flex size-24 items-center justify-center">
        {isDone &&
          confettiPieces.map((piece, index) => (
            <span
              key={index}
              className="confetti-piece absolute size-2 rounded-[2px]"
              style={{ ...piece.style, background: piece.color }}
              aria-hidden
            />
          ))}
        <span
          className={cn(
            "pop-in flex size-20 items-center justify-center rounded-full text-white shadow-lg",
            isDone
              ? "bg-gradient-to-br from-emerald-400 to-emerald-600"
              : "bg-gradient-to-br from-rose-400 to-rose-600",
          )}
        >
          {isDone ? (
            <PartyPopper className="size-9" />
          ) : (
            <UserX className="size-9" />
          )}
        </span>
      </div>

      <DialogHeader className="items-center text-center">
        <DialogTitle className="text-xl">
          {isDone ? "Meeting done, nice work!" : "Logged as a no-show"}
        </DialogTitle>
        <DialogDescription>
          {isDone
            ? meeting.title
            : "It happens. Book another slot while the lead is warm."}
        </DialogDescription>
      </DialogHeader>

      {stage && (
        <p className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300">
          <ArrowRight className="size-4" />
          Lead moved to {findDealLabel(dealStages, stage) ?? stage}
        </p>
      )}

      <div className="flex w-full flex-col gap-2 pt-2">
        <NextStep
          meeting={meeting}
          deal={deal}
          outcome={outcome}
          onBook={onBook}
          onDone={onClose}
        />
        <Button variant="ghost" onClick={onClose}>
          Done
        </Button>
      </div>
    </div>
  );
};

/** The obvious next move after this meeting. */
const NextStep = ({
  meeting,
  deal,
  outcome,
  onBook,
  onDone,
}: {
  meeting: Meeting;
  deal: Deal | undefined;
  outcome: Outcome;
  onBook: (type: MeetingType) => void;
  onDone: () => void;
}) => {
  const dataProvider = useDataProvider<CrmDataProvider>();
  const notify = useNotify();
  const refreshMeetings = useRefreshMeetings();
  const { dealStages } = useConfigurationContext();
  const [saving, setSaving] = useState(false);

  if (outcome === "no_show") {
    return (
      <Button onClick={() => onBook(meeting.type)} disabled={!deal}>
        <CalendarPlus className="size-4" />
        Book again
      </Button>
    );
  }
  if (meeting.type === "discovery") {
    return (
      <Button onClick={() => onBook("demo")} disabled={!deal}>
        <CalendarPlus className="size-4" />
        Book the demo
      </Button>
    );
  }

  const stageOrder = dealStages.map((option) => option.value);
  const canStartProposal =
    meeting.type === "demo" &&
    !!deal &&
    stageOrder.indexOf(deal.stage) < stageOrder.indexOf(PROPOSAL_STAGE);

  if (canStartProposal && deal) {
    const startProposal = async () => {
      setSaving(true);
      try {
        await dataProvider.update<Deal>("deals", {
          id: deal.id,
          data: { stage: PROPOSAL_STAGE },
          previousData: deal,
        });
        await refreshMeetings();
        notify(
          `Lead moved to ${findDealLabel(dealStages, PROPOSAL_STAGE) ?? "Proposal Preparation"}`,
          { type: "success" },
        );
        onDone();
      } catch (error) {
        notify(error instanceof Error ? error.message : "Could not update", {
          type: "error",
        });
      } finally {
        setSaving(false);
      }
    };
    return (
      <Button onClick={startProposal} disabled={saving}>
        <FileText className="size-4" />
        {saving ? "Moving…" : "Start the proposal"}
      </Button>
    );
  }

  return (
    <Button
      variant="outline"
      onClick={() => onBook("follow_up")}
      disabled={!deal}
    >
      <CalendarPlus className="size-4" />
      Book a follow-up
    </Button>
  );
};
