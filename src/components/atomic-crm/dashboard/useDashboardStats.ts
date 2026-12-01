import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useDataProvider, useStore } from "ra-core";

import { todayInCallTimezone } from "../calls/callEngine";
import { dateRangeDays, type DateRange } from "../misc/dateRange";
import type { CrmDataProvider } from "../providers/types";
import type { DashboardStats } from "./dashboardStats";

const REFRESH_EVERY_MS = 60_000;

/** Date range of the call activity chart, remembered per browser. */
export const ACTIVITY_RANGE_STORE_KEY = "dashboard.activityRange";
export const DEFAULT_ACTIVITY_RANGE: DateRange = { preset: "15" };

/**
 * All dashboard numbers in one request, refreshed every minute. The call
 * activity days follow the range picked on the chart.
 */
export const useDashboardStats = () => {
  const dataProvider = useDataProvider<CrmDataProvider>();
  const [range] = useStore<DateRange>(
    ACTIVITY_RANGE_STORE_KEY,
    DEFAULT_ACTIVITY_RANGE,
  );
  const days = dateRangeDays(range, todayInCallTimezone());
  return useQuery<DashboardStats>({
    queryKey: ["dashboardStats", days.from, days.to],
    queryFn: () => dataProvider.getDashboardStats(days),
    refetchInterval: REFRESH_EVERY_MS,
    // keep the dashboard on screen while another range loads
    placeholderData: keepPreviousData,
  });
};

/** Share of `part` in `total` as a whole percentage (0 when total is 0). */
export const percent = (part: number, total: number): number =>
  total > 0 ? Math.round((part / total) * 100) : 0;
