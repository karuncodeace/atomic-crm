import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { CoreAdminContext, type DataProvider } from "ra-core";
import fakeRestDataProvider from "ra-data-fakerest";

import type { CompleteMeetingInput, Meeting, MeetingType } from "../types";
import { CompleteMeetingDialog } from "./CompleteMeetingDialog";

const meeting = (type: MeetingType): Meeting => ({
  id: 1,
  deal_id: 1,
  host_sales_id: 1,
  type,
  title: "Discovery – Acme",
  starts_at: "2026-12-02T06:30:00Z",
  ends_at: "2026-12-02T07:00:00Z",
  meet_link: null,
  attendee_emails: [],
  status: "scheduled",
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
});

/** FakeRest plus the completeMeeting call, answering like the server. */
const setup = (type: MeetingType, stage: string | null) => {
  const saved: CompleteMeetingInput[] = [];
  const base = fakeRestDataProvider({
    deals: [{ id: 1, name: "Website", stage: "interested", company_id: null }],
    meetings: [meeting(type)],
  });
  const dataProvider = {
    ...base,
    completeMeeting: async (input: CompleteMeetingInput) => {
      saved.push(input);
      return { data: { ...meeting(type), status: input.status }, stage };
    },
  } as DataProvider;
  return { dataProvider, saved };
};

const renderDialog = (type: MeetingType, stage: string | null) => {
  const { dataProvider, saved } = setup(type, stage);
  const screen = render(
    <CoreAdminContext dataProvider={dataProvider}>
      <CompleteMeetingDialog
        open
        onOpenChange={() => undefined}
        meeting={meeting(type)}
      />
    </CoreAdminContext>,
  );
  return { screen, saved };
};

describe("CompleteMeetingDialog", () => {
  it("celebrates a done discovery call and offers to book the demo", async () => {
    const { screen, saved } = renderDialog("discovery", "discovery_completed");
    const page = await screen;

    await page.getByRole("button", { name: "Wants a demo" }).click();
    await page.getByRole("button", { name: "Save outcome" }).click();

    await expect
      .element(page.getByText("Meeting done, nice work!"))
      .toBeVisible();
    await expect
      .element(page.getByText("Lead moved to Discovery Completed"))
      .toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Book the demo" }))
      .toBeVisible();
    expect(saved).toEqual([
      expect.objectContaining({
        status: "completed",
        outcome_notes: "Wants a demo",
      }),
    ]);
  });

  it("offers to book again after a no-show", async () => {
    const page = await renderDialog("demo", null).screen;

    await page.getByRole("radio", { name: /No-show/ }).click();
    await page.getByRole("button", { name: "Save outcome" }).click();

    await expect.element(page.getByText("Logged as a no-show")).toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Book again" }))
      .toBeVisible();
    await expect
      .element(page.getByText(/Lead moved to/))
      .not.toBeInTheDocument();
  });
});
