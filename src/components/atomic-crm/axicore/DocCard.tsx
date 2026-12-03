import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  BookOpen,
  Check,
  Download,
  ExternalLink,
  FileText,
  RefreshCw,
  Target,
  Telescope,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DocProgress } from "./DocProgress";
import { KIND, type Doc, type Research } from "./docsTypes";

export const KIND_LOOK: Record<
  Doc["kind"],
  { icon: LucideIcon; tone: string }
> = {
  script: {
    icon: Target,
    tone: "bg-violet-500/12 text-violet-600 ring-violet-500/20 dark:text-violet-400",
  },
  brochure: {
    icon: BookOpen,
    tone: "bg-amber-500/12 text-amber-600 ring-amber-500/20 dark:text-amber-400",
  },
  proposal: {
    icon: FileText,
    tone: "bg-emerald-500/12 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400",
  },
};

/** "3 Dec": short enough to never be cut off in the narrow aside. */
export const shortDate = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });

const STATUS: Record<string, { text: string; cls: string; dot: string }> = {
  ready: {
    text: "Ready",
    cls: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
    dot: "bg-emerald-500",
  },
  working: {
    text: "Being made",
    cls: "bg-sky-500/12 text-sky-700 dark:text-sky-400",
    dot: "bg-sky-500 animate-pulse",
  },
  error: {
    text: "Failed",
    cls: "bg-red-500/12 text-red-700 dark:text-red-400",
    dot: "bg-red-500",
  },
};

const StatusPill = ({ status }: { status: string }) => {
  const look = STATUS[status] ?? STATUS.error;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[10px] font-medium leading-none",
        look.cls,
      )}
    >
      <span className={cn("size-1.5 rounded-full", look.dot)} />
      {look.text}
    </span>
  );
};

const ICON_BUTTON =
  "grid size-7 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

const Tag = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => (
  <span
    className={cn(
      "inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground",
      className,
    )}
  >
    {children}
  </span>
);

interface DocCardProps {
  doc: Doc;
  lastGoodPdf: string | null;
  canOpen: boolean;
  approving: boolean;
  retrying: boolean;
  onApprove: () => void;
  onRetry: () => void;
}

/** One document of the AxiCore panel: kind chip, status, PDF / Open, then progress, the SWOT review or the failure. */
export const DocCard = ({
  doc: d,
  lastGoodPdf,
  canOpen,
  approving,
  retrying,
  onApprove,
  onRetry,
}: DocCardProps) => {
  const { icon: Icon, tone } = KIND_LOOK[d.kind];
  const pdf = d.pdf || lastGoodPdf;
  return (
    <div
      className={cn(
        "rounded-xl border bg-background/50 p-3 transition-colors hover:bg-background/80",
        d.status === "error" && "border-red-500/30",
      )}
    >
      <div className="flex items-center gap-3">
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-lg ring-1 ring-inset",
            tone,
          )}
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 grow">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold leading-5">
              {KIND[d.kind]}
            </span>
            <StatusPill status={d.status} />
          </div>
          <div className="truncate text-[11px] leading-4 text-muted-foreground">
            {d.source === "claude" ? "By Claude · " : ""}
            {shortDate(d.updated_at)}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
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
        <div className="mt-3">
          <DocProgress progress={d.progress} />
        </div>
      ) : null}

      {d.kind === "script" && d.status === "ready" ? (
        <SwotReview doc={d} approving={approving} onApprove={onApprove} />
      ) : null}

      {d.status === "error" ? (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-red-500/8 px-2.5 py-2">
          <AlertTriangle className="size-3.5 shrink-0 text-red-600 dark:text-red-400" />
          <p
            className="grow text-xs leading-4 text-red-700 dark:text-red-300"
            title={d.detail || undefined}
          >
            {d.error || "The AI could not make it."}
          </p>
          {d.can_retry ? (
            <Button
              size="sm"
              variant="outline"
              className="h-7 shrink-0 gap-1 px-2 text-[11px]"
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

/** The SWOT's review as tags (approval, what the source check did), and the Approve SWOT step. */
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
  return (
    <div className="mt-3 flex flex-col gap-2 border-t border-dashed pt-3">
      <div className="flex flex-wrap gap-1" title={c?.reason || undefined}>
        {doc.approved_at ? (
          <Tag className="bg-violet-500/12 text-violet-700 dark:text-violet-300">
            <Check className="size-3" />
            Approved{doc.approved_by ? ` by ${doc.approved_by}` : ""}
          </Tag>
        ) : (
          <Tag className="bg-amber-500/12 text-amber-700 dark:text-amber-300">
            Not approved yet
          </Tag>
        )}
        {c?.status === "checked" ? (
          <>
            <Tag>{c.removed} removed</Tag>
            <Tag>{c.changed} reworded</Tag>
          </>
        ) : c?.status === "not_checked" ? (
          <Tag>Not source-checked</Tag>
        ) : null}
        {doc.to_confirm ? <Tag>{doc.to_confirm} to confirm</Tag> : null}
      </div>
      {!doc.approved_at ? (
        <p className="text-[11px] leading-4 text-muted-foreground">
          Brochures and proposals use it once it is approved.
        </p>
      ) : null}
      {doc.can_approve ? (
        <Button
          size="sm"
          variant="outline"
          className="h-7 w-full gap-1 text-[11px]"
          disabled={approving}
          onClick={onApprove}
        >
          <Check className="size-3" />
          {approving ? "Approving…" : "Approve SWOT"}
        </Button>
      ) : null}
    </div>
  );
};

/** Where the business research stands, as one line with a refresh button. */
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
  const good = !!research?.researched_at && research.usable;
  return (
    <div className="flex h-9 items-center gap-2.5 rounded-xl bg-muted/50 pr-1 pl-3">
      <Telescope
        className={cn(
          "size-3.5 shrink-0",
          researching
            ? "animate-pulse text-sky-500"
            : good
              ? "text-emerald-500"
              : "text-muted-foreground",
        )}
      />
      <p className="grow truncate text-xs text-muted-foreground" title={text}>
        {text}
      </p>
      <button
        type="button"
        onClick={onRefresh}
        disabled={researching}
        title="Research the business again"
        aria-label="Refresh research"
        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground disabled:opacity-50"
      >
        <RefreshCw className={cn("size-3", researching && "animate-spin")} />
        Refresh
      </button>
    </div>
  );
};
