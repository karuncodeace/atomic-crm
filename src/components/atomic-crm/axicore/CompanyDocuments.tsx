import { useCallback, useEffect, useState } from "react";
import { Sparkles, Zap } from "lucide-react";
import { useCanAccess, useNotify } from "ra-core";

import { engineFetch } from "./axicore";
import { DocCard, KIND_LOOK, ResearchChip } from "./DocCard";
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
    <section className="relative mb-6 overflow-hidden rounded-2xl border bg-card text-sm shadow-sm">
      {dialog}
      {/* brand accent: a thin gradient line on top and a soft glow behind the header */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-linear-to-r from-violet-500 via-sky-500 to-emerald-500" />
      <div className="pointer-events-none absolute -top-20 -right-16 size-48 rounded-full bg-violet-500/10 blur-3xl" />
      <div className="relative flex flex-col gap-3 p-4">
        <header className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-linear-to-br from-violet-500 to-sky-500 text-white shadow-md shadow-violet-500/20">
            <Zap className="size-4 fill-white/30" />
          </span>
          <div className="min-w-0 grow">
            <h3 className="text-sm leading-5 font-semibold tracking-tight">
              AxiCore
            </h3>
            <p className="truncate text-[11px] leading-4 text-muted-foreground">
              Lead documents
            </p>
          </div>
          {working ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-500/12 px-2 py-1 text-[10px] leading-none font-medium text-sky-700 dark:text-sky-400">
              <Sparkles className="size-3 animate-pulse" />
              Working
            </span>
          ) : null}
        </header>

        {error ? (
          <p className="text-xs text-muted-foreground">
            Documents are not available right now.
          </p>
        ) : (
          <>
            {lead?.can_propose || lead?.can_make_brochure ? (
              <div className="grid grid-cols-2 gap-2">
                {lead?.can_propose && isWorking("proposal") ? (
                  <WorkingTile kind="proposal" />
                ) : lead?.can_propose ? (
                  <MakeProposal
                    hasProposal={!!docs?.some((d) => d.kind === "proposal")}
                    working={isWorking("proposal")}
                    starting={busy === "proposal"}
                    onMake={makeProposal}
                  />
                ) : null}
                {lead?.can_make_brochure && isWorking("brochure") ? (
                  <WorkingTile kind="brochure" />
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
            {latest.length === 0 ? (
              <p className="rounded-lg bg-muted/50 px-3 py-4 text-center text-xs text-muted-foreground">
                Nothing made for this company yet.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                <p className="mt-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Latest
                </p>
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
          </>
        )}
      </div>
    </section>
  );
};

/** Takes the start tile's place while that document is being made, so the two tiles stay side by side. */
const WorkingTile = ({ kind }: { kind: "proposal" | "brochure" }) => {
  const { icon: Icon, tone } = KIND_LOOK[kind];
  return (
    <div className="flex min-w-0 flex-col items-start gap-2 rounded-xl border border-dashed p-3">
      <span
        className={`grid size-8 place-items-center rounded-lg ring-1 ring-inset ${tone}`}
      >
        <Icon className="size-4 animate-pulse" />
      </span>
      <span className="w-full min-w-0">
        <span className="block truncate text-xs leading-4 font-semibold">
          {KIND[kind]}
        </span>
        <span className="block truncate text-[11px] leading-4 text-muted-foreground">
          Being made…
        </span>
      </span>
    </div>
  );
};
