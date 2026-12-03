import { useCallback, useEffect, useState } from "react";
import { Layers, Loader2 } from "lucide-react";
import { useCanAccess, useNotify } from "ra-core";

import { engineFetch } from "./axicore";
import { AsideSection } from "../misc/AsideSection";
import { DocCard, ResearchChip } from "./DocCard";
import { KIND, type Doc, type Lead } from "./docsTypes";
import { MakeBrochure } from "./MakeBrochure";
import { MakeProposal } from "./MakeProposal";
import { usePackagePicker } from "./PackagePicker";
import type { WebsitePackage } from "./packages";

/**
 * The AxiCore panel of a company (also on its contacts and its leads): Make proposal / Make brochure for admins and
 * managers, the research state and the newest SWOT, brochure and proposal, for every CRM user. Sits right under Edit
 * (owner, 2026-12-03: "design it creatively").
 * A document the AI could not make shows why and a Try again button (owner, 2026-11-13); AxiCore never fills in
 * default text instead.
 */
export const CompanyDocuments = ({
  companyId,
  dealId,
}: {
  companyId: number | string;
  dealId?: number | string;
}) => {
  const notify = useNotify();
  const { canAccess } = useCanAccess({ resource: "axicore", action: "access" });
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState<number | null>(null);
  const [lead, setLead] = useState<Lead | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const { ask, dialog } = usePackagePicker({ confirmLabel: "Make brochure" });

  const load = useCallback(
    () =>
      engineFetch(`/api/axicore/company/${companyId}/docs`).then(
        (r) => {
          setDocs(r?.docs || []);
          setLead(r?.lead || null);
        },
        (e) => setError(e.message),
      ),
    [companyId],
  );
  useEffect(() => {
    load();
  }, [load]);

  // newest one per kind; older versions are reachable in AxiCore 2.0
  const latest = docs
    ? ((["script", "brochure", "proposal"] as const)
        .map((k) => docs.find((d) => d.kind === k))
        .filter(Boolean) as Doc[])
    : [];
  const working =
    latest.some((d) => d.status === "working") || !!lead?.researching;
  // while something is being made, look again every 15 s
  useEffect(() => {
    if (!working) return;
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [working, load]);

  // after a start, the new row appears within a few seconds
  const reloadSoon = async () => {
    for (const wait of [2500, 5000]) {
      await new Promise((r) => setTimeout(r, wait));
      await load();
    }
  };

  const tryAgain = async (d: Doc) => {
    setRetrying(d.id);
    try {
      await engineFetch(`/api/axicore/docs/${d.id}/retry`, { method: "POST" });
      notify(`${KIND[d.kind]}: being made again`, { type: "info" });
      await load();
    } catch (e) {
      notify(`${KIND[d.kind]}: ${(e as Error).message}`, { type: "error" });
    } finally {
      setRetrying(null);
    }
  };

  // "Refresh research": the business is researched again now (SWOT guide 5.2)
  const refreshResearch = async () => {
    setBusy("research");
    try {
      await engineFetch(`/api/axicore/company/${companyId}/research`, {
        method: "POST",
      });
      notify("Research started: it takes a minute or two", { type: "info" });
      await load();
    } catch (e) {
      notify(`Research: ${(e as Error).message}`, { type: "error" });
    } finally {
      setBusy(null);
    }
  };
  // "Make proposal" (owner, 2026-11-14): the deal stages are call results now, so no stage starts a proposal; an admin
  // or manager starts it here. AxiCore answers at once and writes it in the background; the row appears in a few
  // seconds with its progress bar.
  const makeProposal = async () => {
    setBusy("proposal");
    try {
      await engineFetch(`/api/axicore/company/${companyId}/proposal`, {
        method: "POST",
      });
      notify("Proposal started: it shows here with its progress", {
        type: "info",
      });
      await reloadSoon();
    } catch (e) {
      notify(`Proposal: ${(e as Error).message}`, { type: "error" });
    } finally {
      setBusy(null);
    }
  };
  // "Approve SWOT": only an approved SWOT is used for the brochure and proposal
  const approve = async (d: Doc) => {
    setBusy(`approve-${d.id}`);
    try {
      await engineFetch(`/api/axicore/docs/${d.id}/approve`, {
        method: "POST",
      });
      notify("SWOT approved: the brochure and proposal will use it", {
        type: "info",
      });
      await load();
    } catch (e) {
      notify(`SWOT: ${(e as Error).message}`, { type: "error" });
    } finally {
      setBusy(null);
    }
  };

  // "Make brochure" (owner, 2026-12-03): at any call stage; the package popup opens first when the lead has none
  const makeBrochure = async () => {
    let pkg: WebsitePackage | null = null;
    if (!lead?.package) {
      pkg = await ask(null);
      if (!pkg) return;
    }
    setBusy("brochure");
    try {
      await engineFetch(`/api/axicore/company/${companyId}/brochure`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ package: pkg, deal_id: dealId ?? null }),
      });
      notify("Brochure started: it shows here with its progress", {
        type: "info",
      });
      await reloadSoon();
    } catch (e) {
      notify(`Brochure: ${(e as Error).message}`, { type: "error" });
    } finally {
      setBusy(null);
    }
  };

  if (!docs && !error) return null;
  const isWorking = (kind: Doc["kind"]) =>
    !!docs?.some((d) => d.kind === kind && d.status === "working");

  return (
    <AsideSection icon={Layers} title="AxiCore documents">
      {dialog}
      {error ? (
        <p className="text-xs text-muted-foreground">
          Documents are not available right now.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {lead?.can_propose || lead?.can_make_brochure ? (
            <div className="grid grid-cols-2 gap-2">
              {lead?.can_propose && isWorking("proposal") ? (
                <WorkingButton kind="proposal" />
              ) : lead?.can_propose ? (
                <MakeProposal
                  hasProposal={!!docs?.some((d) => d.kind === "proposal")}
                  working={isWorking("proposal")}
                  starting={busy === "proposal"}
                  onMake={makeProposal}
                />
              ) : null}
              {lead?.can_make_brochure && isWorking("brochure") ? (
                <WorkingButton kind="brochure" />
              ) : lead?.can_make_brochure ? (
                <MakeBrochure
                  hasBrochure={!!docs?.some((d) => d.kind === "brochure")}
                  working={isWorking("brochure")}
                  starting={busy === "brochure"}
                  onMake={makeBrochure}
                />
              ) : null}
            </div>
          ) : null}
          {lead ? (
            <ResearchChip
              research={lead.research}
              researching={!!lead.researching || busy === "research"}
              onRefresh={refreshResearch}
            />
          ) : null}
          <div className="border-t pt-3">
            {latest.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Nothing made for this company yet.
              </p>
            ) : (
              <div className="divide-y">
                {latest.map((d) => (
                  <DocCard
                    key={d.id}
                    doc={d}
                    // a failed newest version: the last finished one stays available
                    lastGoodPdf={
                      d.status !== "ready"
                        ? (docs?.find(
                            (x) => x.kind === d.kind && x.status === "ready",
                          )?.pdf ?? null)
                        : null
                    }
                    canOpen={!!canAccess}
                    approving={busy === `approve-${d.id}`}
                    retrying={retrying === d.id}
                    onApprove={() => approve(d)}
                    onRetry={() => tryAgain(d)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </AsideSection>
  );
};

/** Takes a start button's place while that document is being made, so the two buttons stay side by side. */
const WorkingButton = ({ kind }: { kind: "proposal" | "brochure" }) => (
  <div className="inline-flex h-9 min-w-0 items-center justify-center gap-2 rounded-lg border border-dashed px-3 text-xs text-muted-foreground">
    <Loader2 className="size-3.5 shrink-0 animate-spin" />
    <span className="truncate">{KIND[kind]}…</span>
  </div>
);
