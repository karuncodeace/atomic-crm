import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { CoreAdminContext, Resource } from "ra-core";
import fakeRestDataProvider from "ra-data-fakerest";

import { withSupabaseFilterAdapter } from "../providers/fakerest/internal/supabaseAdapter";
import { InterestedPage } from "./InterestedPage";

const deal = (
  id: number,
  company_id: number,
  stage: string,
  archived = false,
) => ({
  id,
  name: `Lead ${id}`,
  company_id,
  contact_ids: [],
  categories: [],
  stage,
  amount: 0,
  index: id,
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-20T10:00:00Z",
  archived_at: archived ? "2026-11-21T10:00:00Z" : null,
});

const renderPage = () => {
  const dataProvider = withSupabaseFilterAdapter(
    fakeRestDataProvider({
      companies: [
        { id: 1, name: "Interested Co" },
        { id: 2, name: "New Co" },
        { id: 3, name: "Archived Co" },
      ],
      deals: [
        deal(1, 1, "interested"),
        deal(2, 2, "new"),
        deal(3, 3, "interested", true),
      ],
      sales: [],
      contacts_summary: [],
    }),
  );
  return render(
    <CoreAdminContext dataProvider={dataProvider}>
      <Resource name="deals" />
      <InterestedPage />
    </CoreAdminContext>,
  );
};

describe("InterestedPage", () => {
  it("lists only the open leads at the Interested stage", async () => {
    const screen = await renderPage();

    await expect.element(screen.getByText("Interested Co")).toBeVisible();
    await expect.element(screen.getByText("New Co")).not.toBeInTheDocument();
    await expect
      .element(screen.getByText("Archived Co"))
      .not.toBeInTheDocument();
  });
});
