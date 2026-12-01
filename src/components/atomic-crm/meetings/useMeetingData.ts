import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDataProvider, useGetList, type Identifier } from "ra-core";

import type { CrmDataProvider } from "../providers/types";
import type { Meeting, Sale } from "../types";

/** Who has connected Google Calendar, by sales id. */
export const useGoogleConnections = () => {
  const dataProvider = useDataProvider<CrmDataProvider>();
  const query = useQuery({
    queryKey: ["googleConnections"],
    queryFn: () => dataProvider.getGoogleConnections(),
    staleTime: 60_000,
  });
  const byId = new Map(
    (query.data ?? []).map((connection) => [
      String(connection.sales_id),
      connection.google_email,
    ]),
  );
  return {
    ...query,
    emailOf: (id?: Identifier | null) => byId.get(String(id)),
  };
};

/** Active people who can host a meeting. */
export const useHosts = () =>
  useGetList<Sale>("sales", {
    pagination: { page: 1, perPage: 200 },
    sort: { field: "first_name", order: "ASC" },
    filter: { "disabled@neq": true },
  });

/** The host's scheduled meetings in a time window (for clash warnings). */
export const useHostMeetings = (
  hostId: Identifier | undefined,
  from: string | null,
  to: string | null,
) =>
  useGetList<Meeting>(
    "meetings",
    {
      pagination: { page: 1, perPage: 100 },
      sort: { field: "starts_at", order: "ASC" },
      filter: {
        host_sales_id: hostId,
        status: "scheduled",
        "starts_at@lt": to,
        "ends_at@gt": from,
      },
    },
    { enabled: hostId != null && !!from && !!to },
  );

/** Busy periods on the host's Google Calendar (empty when not connected). */
export const useGoogleBusy = (
  hostId: Identifier | undefined,
  from: string | null,
  to: string | null,
  enabled: boolean,
) => {
  const dataProvider = useDataProvider<CrmDataProvider>();
  return useQuery({
    queryKey: ["googleBusy", hostId, from, to],
    queryFn: () =>
      dataProvider.getBusyTimes({
        host_sales_id: hostId as Identifier,
        from: from as string,
        to: to as string,
      }),
    enabled: enabled && hostId != null && !!from && !!to,
    staleTime: 30_000,
  });
};

/** Refetches everything a meeting change can affect. */
export const useRefreshMeetings = () => {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["meetings"] }),
      queryClient.invalidateQueries({ queryKey: ["deals"] }),
      queryClient.invalidateQueries({ queryKey: ["googleBusy"] }),
    ]);
};

/** The current time, ticking every `everyMs` (for countdowns). */
export const useNow = (everyMs = 30_000) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(timer);
  }, [everyMs]);
  return now;
};
