import { useState } from "react";
import { useGetIdentity, useGetList, useTranslate } from "ra-core";
import { Eye, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { Sale } from "../types";
import { useImpersonation } from "./ImpersonationContext";

export const ImpersonationBanner = () => {
  const translate = useTranslate();
  const { target, stop, canImpersonate } = useImpersonation();
  if (!canImpersonate || !target) return null;
  const name = `${target.first_name} ${target.last_name}`.trim();

  return (
    <div className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
      <span className="flex min-w-0 items-center gap-2">
        <Eye className="size-4 shrink-0" aria-hidden />
        <span className="truncate">
          {translate("crm.impersonation.viewing_as", { name })}
        </span>
      </span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="shrink-0 border-amber-300 bg-white/70 hover:bg-white dark:border-amber-800 dark:bg-amber-900/40"
        onClick={() => void stop()}
      >
        <X className="size-3.5" aria-hidden />
        {translate("crm.impersonation.stop")}
      </Button>
    </div>
  );
};

export const ImpersonationSwitcher = () => {
  const translate = useTranslate();
  const { identity } = useGetIdentity();
  const { canImpersonate, start, target } = useImpersonation();
  const [open, setOpen] = useState(false);
  const { data: sales = [], isPending } = useGetList<Sale>(
    "sales",
    {
      pagination: { page: 1, perPage: 200 },
      sort: { field: "first_name", order: "ASC" },
      filter: { "disabled@eq": false },
    },
    { enabled: canImpersonate && open },
  );

  if (!canImpersonate) return null;

  const choices = sales.filter((sale) => {
    const id = Number(sale.id);
    return (
      id !== Number(identity?.id) && id !== Number(target?.target_sales_id)
    );
  });

  return (
    <>
      <button
        type="button"
        className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none hover:bg-accent"
        onClick={() => setOpen(true)}
      >
        <Eye className="size-4" aria-hidden />
        {translate("crm.impersonation.switch_user")}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {translate("crm.impersonation.switch_user")}
            </DialogTitle>
            <DialogDescription>
              {translate("crm.impersonation.pick_user")}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-80 space-y-1 overflow-y-auto">
            {isPending ? (
              <p className="text-sm text-muted-foreground">…</p>
            ) : choices.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {translate("crm.impersonation.empty")}
              </p>
            ) : (
              choices.map((sale) => (
                <button
                  key={sale.id}
                  type="button"
                  className="flex w-full flex-col rounded-md px-3 py-2 text-left hover:bg-muted"
                  onClick={() => {
                    void start(sale.id).then(() => setOpen(false));
                  }}
                >
                  <span className="text-sm font-medium">
                    {sale.first_name} {sale.last_name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {sale.email}
                  </span>
                </button>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
