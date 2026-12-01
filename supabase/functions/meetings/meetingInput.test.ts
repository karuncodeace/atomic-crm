// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  InputError,
  parseBook,
  parseBusy,
  parseComplete,
  parseReschedule,
} from "./meetingInput";

const booking = {
  action: "book",
  deal_id: 12,
  contact_id: 4,
  host_sales_id: 2,
  type: "demo",
  title: "  Demo with Acme  ",
  starts_at: "2026-12-03T05:30:00.000Z",
  duration_minutes: 45,
  attendee_emails: ["Client@Acme.com", "client@acme.com", "boss@acme.com"],
  agenda: "Walk through the website",
};

describe("parseBook", () => {
  it("normalizes a valid booking and computes its end time", () => {
    expect(parseBook(booking)).toEqual({
      deal_id: 12,
      contact_id: 4,
      host_sales_id: 2,
      type: "demo",
      title: "Demo with Acme",
      starts_at: "2026-12-03T05:30:00.000Z",
      ends_at: "2026-12-03T06:15:00.000Z",
      attendee_emails: ["client@acme.com", "boss@acme.com"],
      agenda: "Walk through the website",
      meet_link: null,
    });
  });

  it("refuses an unknown meeting type or duration", () => {
    expect(() => parseBook({ ...booking, type: "party" })).toThrow(InputError);
    expect(() => parseBook({ ...booking, duration_minutes: 7 })).toThrow(
      "Invalid duration",
    );
  });

  it("refuses a bad attendee email and a missing title", () => {
    expect(() =>
      parseBook({ ...booking, attendee_emails: ["not-an-email"] }),
    ).toThrow("Invalid attendee email");
    expect(() => parseBook({ ...booking, title: "   " })).toThrow(
      "Title is required",
    );
  });

  it("only accepts http(s) meeting links", () => {
    expect(
      parseBook({ ...booking, meet_link: "https://meet.google.com/abc" })
        .meet_link,
    ).toBe("https://meet.google.com/abc");
    expect(() =>
      parseBook({ ...booking, meet_link: "javascript:alert(1)" }),
    ).toThrow("Meeting link must be a full http(s) link");
  });

  it("refuses a body that is not an object", () => {
    expect(() => parseBook(null)).toThrow("Invalid request body");
  });
});

describe("parseReschedule", () => {
  it("keeps the new time and attendees", () => {
    const result = parseReschedule({ ...booking, id: 5, duration_minutes: 30 });
    expect(result).toMatchObject({
      id: 5,
      ends_at: "2026-12-03T06:00:00.000Z",
    });
  });
});

describe("parseComplete", () => {
  it("accepts completed or no-show with an optional recording link", () => {
    expect(
      parseComplete({
        id: 5,
        status: "completed",
        outcome_notes: "Wants a proposal",
        recording_url: "https://drive.google.com/file/x",
      }),
    ).toEqual({
      id: 5,
      status: "completed",
      outcome_notes: "Wants a proposal",
      recording_url: "https://drive.google.com/file/x",
    });
    expect(() => parseComplete({ id: 5, status: "cancelled" })).toThrow(
      "Invalid status",
    );
  });
});

describe("parseBusy", () => {
  it("refuses a range longer than a month", () => {
    expect(() =>
      parseBusy({
        host_sales_id: 1,
        from: "2026-01-01T00:00:00Z",
        to: "2026-03-01T00:00:00Z",
      }),
    ).toThrow("Time range too long");
  });
});
