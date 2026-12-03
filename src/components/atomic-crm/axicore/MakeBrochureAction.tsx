import { useCallback, useEffect, useState } from "react";
import { useNotify } from "ra-core";

import { engineFetch } from "./axicore";
import { MakeBrochure } from "./MakeBrochure";
import { usePackagePicker } from "./PackagePicker";
import type { WebsitePackage } from "./packages";

/** Event the Documents panel listens to, so it shows a brochure started from this button. */
export const DOCS_CHANGED_EVENT = "axicore-docs-changed";

interface DocsAnswer {
  lead?: {
    can_make_brochure?: boolean;
    package?: WebsitePackage | null;
  } | null;
  docs?: { kind: string; status: string }[];
}

/**
 * "Make brochure" on its own, right under Edit company (owner, 2026-12-03: "move make brochure button just above lead
 * data and below edit company button"). Starts a brochure whatever the call stage; the package popup opens first when
 * the lead has none. Admins and managers only (AxiCore answers can_make_brochure).
 */
export const MakeBrochureAction = ({
  companyId,
  dealId,
}: {
  companyId: number | string;
  dealId?: number | string;
}) => {
  const notify = useNotify();
  const [answer, setAnswer] = useState<DocsAnswer | null>(null);
  const [starting, setStarting] = useState(false);
  const { ask, dialog } = usePackagePicker({ confirmLabel: "Make brochure" });

  const load = useCallback(
    () =>
      engineFetch(`/api/axicore/company/${companyId}/docs`).then(
        (r: DocsAnswer) => setAnswer(r),
        () => setAnswer(null),
      ),
    [companyId],
  );
  useEffect(() => {
    load();
  }, [load]);

  const lead = answer?.lead;
  if (!lead?.can_make_brochure) return null;
  const docs = answer?.docs || [];

  const make = async () => {
    let pkg: WebsitePackage | null = null;
    if (!lead.package) {
      pkg = await ask(null);
      if (!pkg) return;
    }
    setStarting(true);
    try {
      await engineFetch(`/api/axicore/company/${companyId}/brochure`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ package: pkg, deal_id: dealId ?? null }),
      });
      notify("Brochure started: it shows under Documents with its progress", {
        type: "info",
      });
      for (const wait of [2500, 5000]) {
        await new Promise((r) => setTimeout(r, wait));
        window.dispatchEvent(
          new CustomEvent(DOCS_CHANGED_EVENT, { detail: { companyId } }),
        );
        await load();
      }
    } catch (e) {
      notify(`Brochure: ${(e as Error).message}`, { type: "error" });
    } finally {
      setStarting(false);
    }
  };

  return (
    <>
      {dialog}
      <MakeBrochure
        hasBrochure={docs.some((d) => d.kind === "brochure")}
        working={docs.some(
          (d) => d.kind === "brochure" && d.status === "working",
        )}
        starting={starting}
        onMake={make}
      />
    </>
  );
};
