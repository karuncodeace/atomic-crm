import type { ReactNode } from "react";
import { Link } from "react-router";

import { DocProgress } from "./DocProgress";
import {
  STATION_BUTTON,
  Station,
  StationLink,
  type StationState,
} from "./DocTrack";
import { KIND, type Doc, type Research } from "./docsTypes";

/** "3 Dec": short enough to never be cut off in the narrow aside. */
export const shortDate = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });

export const stationState = (d?: Doc | null): StationState =>
  !d
    ? "empty"
    : d.status === "ready"
      ? "done"
      : d.status === "working"
        ? "working"
        : "failed";

interface DocStationProps {
  kind: Doc["kind"];
  doc?: Doc | null;
  lastGoodPdf: string | null;
  canOpen: boolean;
  lineLit: boolean;
  last?: boolean;
  /** The Create / New version button, for kinds the user may start. */
  make?: ReactNode;
  approving: boolean;
  retrying: boolean;
  onApprove: () => void;
  onRetry: () => void;
}

/** One document step of the track: state, PDF / Open, then progress, the SWOT review or the failure. */
export const DocStation = ({
  kind,
  doc: d,
  lastGoodPdf,
  canOpen,
  lineLit,
  last,
  make,
  approving,
  retrying,
  onApprove,
  onRetry,
}: DocStationProps) => {
  const pdf = d?.pdf || lastGoodPdf;
  const meta = !d ? (
    "Not made yet"
  ) : d.status === "working" ? (
    "Being written"
  ) : (
    <span title={`Updated ${shortDate(d.updated_at)}`}>
      {d.status === "ready" ? "Ready" : "Failed"}
    </span>
  );
  return (
    <Station
      state={stationState(d)}
      lineLit={lineLit}
      last={last}
      title={KIND[kind]}
      meta={meta}
      actions={
        <>
          {pdf ? (
            <StationLink
              href={pdf}
              target="_blank"
              rel="noreferrer"
              title={d?.pdf ? "Open the PDF" : "The last finished version"}
            >
              {d?.pdf ? "PDF" : "Last PDF"}
            </StationLink>
          ) : null}
          {d && canOpen ? (
            <Link
              to={`/axicore/${d.kind}/${d.id}`}
              className="rounded px-1.5 py-0.5 text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              Open
            </Link>
          ) : null}
          {make}
        </>
      }
    >
      {d?.status === "working" && d.progress ? (
        <DocProgress progress={d.progress} />
      ) : null}
      {d?.kind === "script" && d.status === "ready" ? (
        <SwotReview doc={d} approving={approving} onApprove={onApprove} />
      ) : null}
      {d?.status === "error" ? (
        <div className="flex items-start gap-3">
          <p
            className="grow text-xs leading-5 text-rose-600 dark:text-rose-300"
            title={d.detail || undefined}
          >
            {d.error || "The AI could not make it."}
          </p>
          {d.can_retry ? (
            <button
              type="button"
              className={STATION_BUTTON}
              disabled={retrying}
              onClick={onRetry}
            >
              {retrying ? "Starting…" : "Try again"}
            </button>
          ) : null}
        </div>
      ) : null}
    </Station>
  );
};

/** The SWOT's approval and what the source check did, with the Approve step. */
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
      ? `${c.removed} removed and ${c.changed} reworded by the source check`
      : c?.status === "not_checked"
        ? "Not checked against sources"
        : null,
    doc.to_confirm ? `${doc.to_confirm} points to confirm` : null,
  ].filter(Boolean);
  return (
    <div className="flex items-start gap-3">
      <p
        className="grow text-xs leading-5 text-muted-foreground"
        title={c?.reason || undefined}
      >
        <span className="text-foreground">
          {doc.approved_at
            ? `Approved${doc.approved_by ? ` by ${doc.approved_by}` : ""}.`
            : "Waiting for approval."}
        </span>{" "}
        {doc.approved_at
          ? facts.join(". ")
          : "Brochures and proposals use it once approved."}
      </p>
      {doc.can_approve ? (
        <button
          type="button"
          className={STATION_BUTTON}
          disabled={approving}
          onClick={onApprove}
        >
          {approving ? "Approving…" : "Approve"}
        </button>
      ) : null}
    </div>
  );
};

/** The first step: research on the business, which the SWOT is written from. */
export const ResearchStation = ({
  research,
  researching,
  lineLit,
  onRefresh,
}: {
  research?: Research;
  researching: boolean;
  lineLit: boolean;
  onRefresh: () => void;
}) => {
  const state: StationState = researching
    ? "working"
    : !research?.researched_at
      ? "empty"
      : research.usable
        ? "done"
        : "failed";
  const meta = researching
    ? "Reading the business"
    : !research?.researched_at
      ? "Not done yet"
      : research.usable
        ? `${research.kept ?? research.evidence} sourced facts, ${shortDate(research.researched_at)}`
        : `Too thin to write from, ${shortDate(research.researched_at)}`;
  return (
    <Station
      state={state}
      lineLit={lineLit}
      title="Research"
      meta={meta}
      actions={
        <button
          type="button"
          onClick={onRefresh}
          disabled={researching}
          aria-label="Refresh research"
          className="rounded px-1.5 py-0.5 text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline disabled:opacity-50"
        >
          {research?.researched_at ? "Redo" : "Run"}
        </button>
      }
    />
  );
};
