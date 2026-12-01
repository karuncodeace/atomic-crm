import { describe, expect, it } from "vitest";

import { dateRangeFilter } from "./dateRange";

// 1 Dec 2026, 14:30 local time
const NOW = new Date(2026, 11, 1, 14, 30);
const localIso = (year: number, month: number, day: number, ms = 0) =>
  new Date(year, month - 1, day, 0, 0, 0, ms).toISOString();

describe("dateRangeFilter", () => {
  it("adds no filter for all time", () => {
    expect(dateRangeFilter("updated_at", { preset: "all" }, NOW)).toEqual({});
    expect(dateRangeFilter("updated_at", undefined, NOW)).toEqual({});
  });

  it("keeps today and the 6 days before it for the last 7 days", () => {
    expect(dateRangeFilter("updated_at", { preset: "7" }, NOW)).toEqual({
      "updated_at@gte": localIso(2026, 11, 25),
    });
  });

  it("counts the last 30 days back across a month boundary", () => {
    expect(dateRangeFilter("last_attempt_at", { preset: "30" }, NOW)).toEqual({
      "last_attempt_at@gte": localIso(2026, 11, 2),
    });
  });

  it("includes both whole days of a custom range", () => {
    const filter = dateRangeFilter(
      "updated_at",
      { preset: "custom", from: "2026-11-10", to: "2026-11-12" },
      NOW,
    );

    expect(filter).toEqual({
      "updated_at@gte": localIso(2026, 11, 10),
      "updated_at@lte": localIso(2026, 11, 13, -1),
    });
  });

  it("filters on the one end picked while a custom range is incomplete", () => {
    expect(
      dateRangeFilter("updated_at", { preset: "custom", from: "2026-11-10" }),
    ).toEqual({ "updated_at@gte": localIso(2026, 11, 10) });
    expect(
      dateRangeFilter("updated_at", { preset: "custom", to: "not-a-day" }),
    ).toEqual({});
  });
});
