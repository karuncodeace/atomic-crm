// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  buildAuthUrl,
  buildEventBody,
  signState,
  verifyState,
  type GoogleConfig,
} from "./google";

const SECRET = "test-state-secret";
const NOW = Date.parse("2026-12-02T10:00:00Z");

describe("OAuth state", () => {
  it("round-trips the CRM user who started the sign-in", async () => {
    const state = await signState(SECRET, 42, NOW);

    expect(await verifyState(SECRET, state, NOW + 60_000)).toBe(42);
  });

  it("refuses an expired state", async () => {
    const state = await signState(SECRET, 42, NOW);

    expect(await verifyState(SECRET, state, NOW + 11 * 60_000)).toBeNull();
  });

  it("refuses a state signed with another secret or tampered with", async () => {
    const state = await signState(SECRET, 42, NOW);
    const forged = await signState("other-secret", 7, NOW);
    const [, signature] = state.split(".");
    const [otherPayload] = forged.split(".");

    expect(await verifyState(SECRET, forged, NOW)).toBeNull();
    expect(
      await verifyState(SECRET, `${otherPayload}.${signature}`, NOW),
    ).toBeNull();
    expect(await verifyState(SECRET, "garbage", NOW)).toBeNull();
  });
});

describe("buildAuthUrl", () => {
  it("asks for offline calendar access for the CRM user", () => {
    const config: GoogleConfig = {
      clientId: "client-id",
      clientSecret: "secret",
      redirectUri: "https://ref.supabase.co/functions/v1/google_oauth",
      stateSecret: SECRET,
    };

    const url = new URL(buildAuthUrl(config, "the-state", "me@acme.com"));

    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("prompt")).toBe("consent");
    expect(url.searchParams.get("state")).toBe("the-state");
    expect(url.searchParams.get("login_hint")).toBe("me@acme.com");
    expect(url.searchParams.get("scope")).toContain(
      "https://www.googleapis.com/auth/calendar.events",
    );
  });
});

describe("buildEventBody", () => {
  const details = {
    title: "Demo with Acme",
    starts_at: "2026-12-03T05:30:00.000Z",
    ends_at: "2026-12-03T06:15:00.000Z",
    attendee_emails: ["client@acme.com"],
    agenda: "Walk through the website",
  };

  it("invites the attendees and asks Google for a Meet link", () => {
    const body = buildEventBody(details, true, "req-1");

    expect(body).toMatchObject({
      summary: "Demo with Acme",
      start: { dateTime: "2026-12-03T05:30:00.000Z" },
      end: { dateTime: "2026-12-03T06:15:00.000Z" },
      attendees: [{ email: "client@acme.com" }],
      conferenceData: {
        createRequest: {
          requestId: "req-1",
          conferenceSolutionKey: { type: "hangoutsMeet" },
        },
      },
    });
    expect(body.description).toContain("Walk through the website");
  });

  it("leaves the existing Meet link alone on an update", () => {
    expect(buildEventBody(details, false, "")).not.toHaveProperty(
      "conferenceData",
    );
  });
});
