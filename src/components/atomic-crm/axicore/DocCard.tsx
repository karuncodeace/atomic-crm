import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  Check,
  Download,
  ExternalLink,
  FileText,
  RefreshCw,
  Target,
} from "lucide-react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DocProgress } from "./DocProgress";
import { KIND, type Doc, type Research } from "./docsTypes";

export const KIND_LOOK: Record<Doc["kind"], { icon: LucideIcon }> = {
  script: { icon: Target },
  brochure: { icon: BookOpen },
  proposal: { icon: FileText },
};

/** "3 Dec": short enough to never be cut off in the narrow aside. */
export const shortDate = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });

const STATUS: Record<string, { text: string; dot: string }> = {
  ready: { text: "Ready", dot: "bg-emerald-500" },
  working: { text: "In progress", dot: "bg-sky-500 animate-pulse" },
  error: { text: "Failed", dot: "bg-red-500" },
};

/** Colour only on the dot; the word stays muted. */
const Status = ({ status }: { status: string }) => {
  const look = STATUS[status] ?? STATUS.error;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={cn("size-1.5 rounded-full", look.dot)} />
      {look.text}
    </span>
  );
};

const ICON_BUTTON =
  "grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

interface DocCardProps {
  doc: Doc;
  lastGoodPdf: string | null;
  canOpen: boolean;
  approving: boolean;
  retrying: boolean;
  onApprove: () => void;
  onRetry: () => void;
}

/** One document row of the AxiCore panel: name, status and date, PDF / Open; then progress, SWOT review or failure. */
export const DocCard = ({
  doc: d,
  lastGoodPdf,
  canOpen,
  approving,
  retrying,
  onApprove,
  onRetry,
}: DocCardProps) => {
  const { icon: Icon } = KIND_LOOK[d.kind];
  const pdf = d.pdf || lastGoodPdf;
  return (
    <div className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-center gap-3">
        <Icon className="size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 grow">
          <div className="text-sm leading-5 font-medium">{KIND[d.kind]}</div>
          <div className="flex items-center gap-1.5 text-[11px] leading-4 text-muted-foreground">
            <Status status={d.status} />
            <span aria-hidden>·</span>
            <span className="truncate">{shortDate(d.updated_at)}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center">
          {pdf ? (
            <a
              href={pdf}
              target="_blank"
              rel="noreferrer"
              title={d.pdf ? "PDF" : "Last PDF (the last finished version)"}
              aria-label={d.pdf ? "PDF" : "Last PDF"}
              className={ICON_BUTTON}
            >
              <Download className="size-3.5" />
            </a>
          ) : null}
          {canOpen ? (
            <Link
              to={`/axicore/${d.kind}/${d.id}`}
              title="Open in AxiCore"
              aria-label="Open"
              className={ICON_BUTTON}
            >
              <ExternalLink className="size-3.5" />
            </Link>
          ) : null}
        </div>
      </div>

      {d.status === "working" && d.progress ? (
        <div className="mt-2.5 pl-7">
          <DocProgress progress={d.progress} />
        </div>
      ) : null}

      {d.kind === "script" && d.status === "ready" ? (
        <SwotReview doc={d} approving={approving} onApprove={onApprove} />
      ) : null}

      {d.status === "error" ? (
        <div className="mt-2 flex items-center gap-3 pl-7">
          <p
            className="grow text-xs leading-4 text-red-600 dark:text-red-400"
            title={d.detail || undefined}
          >
            {d.error || "The AI could not make it."}
          </p>
          {d.can_retry ? (
            <Button
              size="sm"
              variant="outline"
              className="h-7 shrink-0 gap-1.5 px-2.5 text-xs"
              disabled={retrying}
              onClick={onRetry}
            >
              <RefreshCw className={cn("size-3", retrying && "animate-spin")} />
              {retrying ? "Starting…" : "Try again"}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

/** The SWOT's review in one quiet line, and the Approve step beside it. */
const SwotReview = ({
  doc,
  approving,
  onApprove,
}: {
  doc: Doc;
  approving: boolean;
  onApprove: () => void;
}) => {
  const c = doc.check;
  const facts = [
    c?.status === "checked"
      ? `${c.removed} removed, ${c.changed} reworded`
      : c?.status === "not_checked"
        ? "not source-checked"
        : null,
    doc.to_confirm ? `${doc.to_confirm} to confirm` : null,
  ].filter(Boolean);
  return (
    <div className="mt-2 flex items-center gap-3 pl-7">
      <p
        className="grow text-xs leading-4 text-muted-foreground"
        title={c?.reason || undefined}
      >
        {doc.approved_at ? (
          <span className="inline-flex items-center gap-1 text-foreground">
            <Check className="size-3" />
            Approved
          </span>
        ) : (
          <span className="text-foreground">Not approved</span>
        )}
        {facts.length ? ` · ${facts.join(" · ")}` : ""}
        {!doc.approved_at ? (
          <span className="block">
            Brochures and proposals use it once approved.
          </span>
        ) : null}
      </p>
      {doc.can_approve ? (
        <Button
          size="sm"
          variant="outline"
          className="h-7 shrink-0 px-2.5 text-xs"
          disabled={approving}
          onClick={onApprove}
        >
          {approving ? "Approving…" : "Approve"}
        </Button>
      ) : null}
    </div>
  );
};

/** Where the business research stands, one line with a text button. */
export const ResearchChip = ({
  research,
  researching,
  onRefresh,
}: {
  research?: Research;
  researching: boolean;
  onRefresh: () => void;
}) => {
  const text = researching
    ? "Researching the business…"
    : !research?.researched_at
      ? "Not researched yet"
      : research.usable
        ? `Researched ${shortDate(research.researched_at)} · ${research.kept ?? research.evidence} facts`
        : `Researched ${shortDate(research.researched_at)} · too thin`;
  return (
    <div className="flex items-center gap-3 text-xs">
      <span className="text-muted-foreground">Research</span>
      <span className="grow truncate text-right" title={text}>
        {text}
      </span>
      <button
        type="button"
        onClick={onRefresh}
        disabled={researching}
        title="Research the business again"
        aria-label="Refresh research"
        className={cn(ICON_BUTTON, "size-6 disabled:opacity-50")}
      >
        <RefreshCw className={cn("size-3", researching && "animate-spin")} />
      </button>
    </div>
  );
};
