import { describe, expect, it } from "vitest";

import { dateRangeDays, dateRangeFilter } from "./dateRange";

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

describe("dateRangeDays", () => {
  const TODAY = "2026-12-01";

  it("ends the last 15 days today", () => {
    expect(dateRangeDays({ preset: "15" }, TODAY)).toEqual({
      from: "2026-11-17",
      to: "2026-12-01",
    });
  });

  it("keeps a custom range, but never past today", () => {
    expect(
      dateRangeDays(
        { preset: "custom", from: "2026-11-10", to: "2026-12-20" },
        TODAY,
      ),
    ).toEqual({ from: "2026-11-10", to: "2026-12-01" });
  });

  it("shortens a custom range longer than 92 days", () => {
    expect(
      dateRangeDays(
        { preset: "custom", from: "2026-01-01", to: "2026-12-01" },
        TODAY,
      ),
    ).toEqual({ from: "2026-09-01", to: "2026-12-01" });
  });

  it("falls back to the last 14 days while a custom range has no start", () => {
    expect(dateRangeDays({ preset: "custom" }, TODAY)).toEqual({
      from: "2026-11-18",
      to: "2026-12-01",
    });
  });
});
