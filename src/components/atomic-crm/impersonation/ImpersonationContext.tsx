import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  useDataProvider,
  useGetIdentity,
  useNotify,
  useRefresh,
} from "ra-core";
import { useQueryClient } from "@tanstack/react-query";

import type { CrmDataProvider } from "../providers/supabase/dataProvider";
import type { ImpersonationTarget, SalesRole } from "../types";

type ImpersonationContextValue = {
  target: ImpersonationTarget | null;
  loading: boolean;
  start: (targetSalesId: number | string) => Promise<void>;
  stop: () => Promise<void>;
  canImpersonate: boolean;
};

const ImpersonationContext = createContext<ImpersonationContextValue | null>(
  null,
);

export const ImpersonationProvider = ({
  children,
}: {
  children: ReactNode;
}) => {
  const dataProvider = useDataProvider<CrmDataProvider>();
  const { identity } = useGetIdentity();
  const notify = useNotify();
  const refresh = useRefresh();
  const queryClient = useQueryClient();
  const [target, setTarget] = useState<ImpersonationTarget | null>(null);
  const [loading, setLoading] = useState(true);

  const role = (identity as { role?: SalesRole } | undefined)?.role;
  const canImpersonate = role === "super_admin";

  const reloadCaches = useCallback(async () => {
    await queryClient.invalidateQueries();
    refresh();
  }, [queryClient, refresh]);

  useEffect(() => {
    let cancelled = false;
    if (!canImpersonate || !dataProvider.getImpersonation) {
      setTarget(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    dataProvider
      .getImpersonation()
      .then((session) => {
        if (!cancelled) setTarget(session);
      })
      .catch(() => {
        if (!cancelled) setTarget(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canImpersonate, dataProvider]);

  const start = useCallback(
    async (targetSalesId: number | string) => {
      if (!dataProvider.startImpersonation) return;
      const session = await dataProvider.startImpersonation(targetSalesId);
      setTarget(session);
      notify("crm.impersonation.viewing_as", {
        type: "info",
        messageArgs: {
          name: `${session.first_name} ${session.last_name}`.trim(),
        },
      });
      await reloadCaches();
    },
    [dataProvider, notify, reloadCaches],
  );

  const stop = useCallback(async () => {
    if (!dataProvider.stopImpersonation) return;
    await dataProvider.stopImpersonation();
    setTarget(null);
    await reloadCaches();
  }, [dataProvider, reloadCaches]);

  const value = useMemo(
    () => ({ target, loading, start, stop, canImpersonate }),
    [target, loading, start, stop, canImpersonate],
  );

  return (
    <ImpersonationContext.Provider value={value}>
      {children}
    </ImpersonationContext.Provider>
  );
};

export const useImpersonation = () => {
  const ctx = useContext(ImpersonationContext);
  if (!ctx) {
    throw new Error(
      "useImpersonation must be used within ImpersonationProvider",
    );
  }
  return ctx;
};
