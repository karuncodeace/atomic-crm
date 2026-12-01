import { describe, expect, it } from "vitest";

import {
  fromInputs,
  nextHalfHour,
  overlapping,
  parseEmails,
  startOfWeek,
  toDateInput,
} from "./meetingModel";

describe("fromInputs", () => {
  it("turns the local date and time inputs into an instant", () => {
    expect(fromInputs("2026-12-03", "10:30")).toBe(
      new Date(2026, 11, 3, 10, 30).toISOString(),
    );
  });

  it("returns null while a field is incomplete", () => {
    expect(fromInputs("", "10:30")).toBeNull();
    expect(fromInputs("2026-12-03", "")).toBeNull();
  });
});

describe("overlapping", () => {
  const busy = [
    { start: "2026-12-03T10:00:00Z", end: "2026-12-03T10:30:00Z" },
    { start: "2026-12-03T14:00:00Z", end: "2026-12-03T15:00:00Z" },
  ];

  it("finds the busy slots a new meeting would clash with", () => {
    expect(
      overlapping(busy, "2026-12-03T10:15:00Z", "2026-12-03T10:45:00Z"),
    ).toEqual([busy[0]]);
  });

  it("allows a meeting starting right when another one ends", () => {
    expect(
      overlapping(busy, "2026-12-03T10:30:00Z", "2026-12-03T11:00:00Z"),
    ).toEqual([]);
  });
});

describe("parseEmails", () => {
  it("splits on commas, spaces and new lines, lowercased and deduplicated", () => {
    expect(parseEmails("A@x.com, b@y.com\nA@X.com;  ")).toEqual([
      "a@x.com",
      "b@y.com",
    ]);
  });
});

describe("nextHalfHour", () => {
  it("rounds up to the next half hour", () => {
    expect(nextHalfHour(new Date(2026, 11, 3, 10, 12, 40)).getMinutes()).toBe(
      30,
    );
    const later = nextHalfHour(new Date(2026, 11, 3, 10, 45));
    expect([later.getHours(), later.getMinutes()]).toEqual([11, 0]);
  });
});

describe("startOfWeek", () => {
  it("starts the week on Monday, also from a Sunday", () => {
    expect(toDateInput(startOfWeek(new Date(2026, 11, 3)))).toBe("2026-11-30");
    expect(toDateInput(startOfWeek(new Date(2026, 11, 6)))).toBe("2026-11-30");
  });
});
