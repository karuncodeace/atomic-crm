import { Pencil, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import {
  useDataProvider,
  useNotify,
  useRecordContext,
  useRefresh,
  useTranslate,
} from "ra-core";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

import { AsideSection } from "../misc/AsideSection";
import type { CrmDataProvider } from "../providers/types";
import type { Company } from "../types";

/**
 * Manual SWOT analysis for a company/lead. Visible and editable by every CRM
 * role (shared team field), including view-only super_admin.
 */
export const SwotAnalysisAside = () => {
  const company = useRecordContext<Company>();
  const translate = useTranslate();
  const [open, setOpen] = useState(false);

  if (!company) return null;

  const text = company.swot_analysis?.trim() || "";
  const title = translate("resources.companies.fields.swot_analysis", {
    _: "SWOT analysis",
  });

  return (
    <>
      <AsideSection title={title}>
        {text ? (
          <p className="whitespace-pre-wrap text-sm leading-5 text-foreground">
            {text}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {translate("resources.companies.swot.empty", {
              _: "No SWOT yet. Add one manually.",
            })}
          </p>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-2 h-7 gap-1.5"
          onClick={() => setOpen(true)}
        >
          {text ? (
            <>
              <Pencil className="size-3.5" />
              {translate("resources.companies.swot.edit", { _: "Edit" })}
            </>
          ) : (
            <>
              <Plus className="size-3.5" />
              {translate("resources.companies.swot.add", { _: "Add SWOT" })}
            </>
          )}
        </Button>
      </AsideSection>
      <SwotAnalysisDialog
        company={company}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
};

const SwotAnalysisDialog = ({
  company,
  open,
  onOpenChange,
}: {
  company: Company;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const translate = useTranslate();
  const notify = useNotify();
  const refresh = useRefresh();
  const dataProvider = useDataProvider<CrmDataProvider>();
  const [value, setValue] = useState(company.swot_analysis ?? "");
  const [isPending, setIsPending] = useState(false);

  useEffect(() => {
    if (open) setValue(company.swot_analysis ?? "");
  }, [open, company.swot_analysis]);

  const save = async () => {
    if (typeof dataProvider.updateCompanySwot !== "function") {
      notify("ra.notification.http_error", { type: "error" });
      return;
    }
    setIsPending(true);
    try {
      await dataProvider.updateCompanySwot(company.id, value.trim() || null);
      notify("ra.notification.updated", {
        type: "info",
        messageArgs: { smart_count: 1 },
      });
      refresh();
      onOpenChange(false);
    } catch {
      notify("ra.notification.http_error", { type: "error" });
    } finally {
      setIsPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {translate("resources.companies.fields.swot_analysis", {
              _: "SWOT analysis",
            })}
          </DialogTitle>
        </DialogHeader>
        <Textarea
          value={value}
          onChange={(event) => setValue(event.target.value)}
          rows={12}
          placeholder={translate("resources.companies.swot.placeholder", {
            _: "Strengths, Weaknesses, Opportunities, Threats…",
          })}
          className="min-h-48 resize-y"
        />
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            {translate("ra.action.cancel", { _: "Cancel" })}
          </Button>
          <Button type="button" onClick={save} disabled={isPending}>
            {isPending
              ? translate("ra.action.saving", { _: "Saving…" })
              : translate("ra.action.save", { _: "Save" })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
