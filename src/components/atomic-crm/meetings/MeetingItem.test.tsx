import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { CoreAdminContext } from "ra-core";
import fakeRestDataProvider from "ra-data-fakerest";

import type { Meeting } from "../types";
import { MeetingItem } from "./MeetingItem";

const HOUR = 60 * 60 * 1000;

const meeting = (overrides: Partial<Meeting> = {}): Meeting => ({
  id: 1,
  deal_id: 1,
  host_sales_id: 1,
  type: "demo",
  title: "Demo – Acme",
  starts_at: new Date(Date.now() + 2 * HOUR).toISOString(),
  ends_at: new Date(Date.now() + 3 * HOUR).toISOString(),
  meet_link: "https://meet.google.com/abc-defg-hij",
  attendee_emails: [],
  status: "scheduled",
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
  ...overrides,
});

const renderItem = (item: Meeting) =>
  render(
    <CoreAdminContext
      dataProvider={fakeRestDataProvider({
        sales: [{ id: 1, first_name: "Ravi", last_name: "K" }],
        deals: [{ id: 1, name: "Website", company_id: null }],
      })}
    >
      <MeetingItem meeting={item} />
    </CoreAdminContext>,
  );

describe("MeetingItem", () => {
  it("offers Join with the Meet link for an upcoming meeting", async () => {
    const screen = await renderItem(meeting());

    await expect
      .element(screen.getByRole("link", { name: "Join" }))
      .toHaveAttribute("href", "https://meet.google.com/abc-defg-hij");
    await expect.element(screen.getByText("Host: Ravi K")).toBeVisible();
  });

  it("asks for the outcome once a scheduled meeting is over", async () => {
    const screen = await renderItem(
      meeting({
        starts_at: new Date(Date.now() - 3 * HOUR).toISOString(),
        ends_at: new Date(Date.now() - 2 * HOUR).toISOString(),
      }),
    );

    await expect.element(screen.getByText("Outcome needed")).toBeVisible();
  });

  it("has no Join button or actions once cancelled", async () => {
    const screen = await renderItem(meeting({ status: "cancelled" }));

    await expect.element(screen.getByText("Cancelled")).toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: "Join" }))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("button", { name: "Meeting actions" }))
      .not.toBeInTheDocument();
  });

  it("never links to a non-web meeting link", async () => {
    const screen = await renderItem(
      meeting({ meet_link: "javascript:alert(1)" }),
    );

    await expect
      .element(screen.getByRole("link", { name: "Join" }))
      .not.toBeInTheDocument();
  });
});
