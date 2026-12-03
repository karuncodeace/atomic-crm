import { useCallback, useEffect, useState } from "react";
import { Layers } from "lucide-react";
import { useCanAccess, useNotify } from "ra-core";

import { engineFetch } from "./axicore";
import { AsideSection } from "../misc/AsideSection";
import { DocStation, ResearchStation } from "./DocCard";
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

  const byKind = (k: Doc["kind"]) => latest.find((d) => d.kind === k) ?? null;
  const lastGood = (k: Doc["kind"]) => {
    const d = byKind(k);
    return d && d.status !== "ready"
      ? (docs?.find((x) => x.kind === k && x.status === "ready")?.pdf ?? null)
      : null;
  };
  const isDone = (k: Doc["kind"]) => byKind(k)?.status === "ready";
  const researched = !!lead?.research?.researched_at && !!lead.research.usable;
  const station = (k: Doc["kind"]) => ({
    kind: k,
    doc: byKind(k),
    lastGoodPdf: lastGood(k),
    canOpen: !!canAccess,
    approving: busy === `approve-${byKind(k)?.id}`,
    retrying: retrying === byKind(k)?.id,
    onApprove: () => {
      const d = byKind(k);
      if (d) approve(d);
    },
    onRetry: () => {
      const d = byKind(k);
      if (d) tryAgain(d);
    },
  });

  return (
    <AsideSection icon={Layers} title="AxiCore documents">
      {dialog}
      {error ? (
        <p className="text-xs text-muted-foreground">
          Documents are not available right now.
        </p>
      ) : (
        <ol className="pt-1">
          {lead ? (
            <ResearchStation
              research={lead.research}
              researching={!!lead.researching || busy === "research"}
              lineLit={researched && isDone("script")}
              onRefresh={refreshResearch}
            />
          ) : null}
          <DocStation
            {...station("script")}
            lineLit={isDone("script") && isDone("brochure")}
          />
          <DocStation
            {...station("brochure")}
            lineLit={isDone("brochure") && isDone("proposal")}
            make={
              lead?.can_make_brochure ? (
                <MakeBrochure
                  hasBrochure={!!byKind("brochure")}
                  working={isWorking("brochure")}
                  starting={busy === "brochure"}
                  onMake={makeBrochure}
                />
              ) : null
            }
          />
          <DocStation
            {...station("proposal")}
            lineLit={false}
            last
            make={
              lead?.can_propose ? (
                <MakeProposal
                  hasProposal={!!byKind("proposal")}
                  working={isWorking("proposal")}
                  starting={busy === "proposal"}
                  onMake={makeProposal}
                />
              ) : null
            }
          />
        </ol>
      )}
    </AsideSection>
  );
};
