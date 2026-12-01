/**
 * Date range of the Leads / Follow-ups date filter, and the list filter it
 * stands for. The range is stored as a preset (not as dates), so "Last 7
 * days" always means the last 7 days from today, however long ago it was
 * picked.
 */

export const DATE_RANGE_PRESETS = ["all", "7", "15", "30", "custom"] as const;

export type DateRangePreset = (typeof DATE_RANGE_PRESETS)[number];

export interface DateRange {
  preset: DateRangePreset;
  /** Custom range only: YYYY-MM-DD, first day included. */
  from?: string;
  /** Custom range only: YYYY-MM-DD, last day included. */
  to?: string;
}

export const ALL_TIME: DateRange = { preset: "all" };

const isoDay = /^\d{4}-\d{2}-\d{2}$/;

/** Local midnight of a YYYY-MM-DD day. */
const startOfDay = (day: string): Date => {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
};

/** The last millisecond of a YYYY-MM-DD day, local time. */
const endOfDay = (day: string): Date => {
  const end = startOfDay(day);
  end.setDate(end.getDate() + 1);
  end.setMilliseconds(-1);
  return end;
};

/**
 * List filter for `field` within the range: `field@gte` / `field@lte` as
 * ISO timestamps (local day boundaries). Empty for "all time" and for a
 * custom range with no valid day picked yet.
 */
export const dateRangeFilter = (
  field: string,
  range: DateRange | undefined,
  now: Date = new Date(),
): Record<string, string> => {
  if (!range || range.preset === "all") return {};

  if (range.preset === "custom") {
    const filter: Record<string, string> = {};
    if (range.from && isoDay.test(range.from)) {
      filter[`${field}@gte`] = startOfDay(range.from).toISOString();
    }
    if (range.to && isoDay.test(range.to)) {
      filter[`${field}@lte`] = endOfDay(range.to).toISOString();
    }
    return filter;
  }

  // Last N days: today and the N - 1 days before it
  const days = Number(range.preset);
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  from.setDate(from.getDate() - (days - 1));
  return { [`${field}@gte`]: from.toISOString() };
};
