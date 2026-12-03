import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { I18nContextProvider } from "ra-core";

import { testI18nProvider } from "../providers/commons/i18nProvider";
import { ActivityPanel } from "./ActivityPanel";
import type {
  DashboardStats,
  DayStats,
  TeamMemberStats,
} from "./dashboardStats";

const member = (
  id: number,
  first_name: string,
  role: "bde" | "manager",
): TeamMemberStats =>
  ({ id, first_name, last_name: "", role }) as TeamMemberStats;

const emptyDay = (day: string): DayStats => ({
  day,
  calls: 0,
  connected: 0,
  interested: 0,
  people: [],
});

const buildStats = (team: TeamMemberStats[], days: DayStats[]) =>
  ({
    team,
    days,
    outcomes_today: {
      interested: 0,
      callback: 0,
      no_answer: 0,
      not_interested: 0,
    },
  }) as unknown as DashboardStats;

const renderPanel = (stats: DashboardStats) =>
  render(
    <I18nContextProvider value={testI18nProvider}>
      <ActivityPanel stats={stats} />
    </I18nContextProvider>,
  );

describe("ActivityPanel", () => {
  it("compares the BDE and the manager day by day", async () => {
    // Arrange: on the last day the BDE made 10 calls (7 connected) and the
    // manager 4 (1 connected)
    const days = [
      ...Array.from({ length: 13 }, (_, i) =>
        emptyDay(`2026-11-${String(18 + i).padStart(2, "0")}`),
      ),
      {
        day: "2026-12-01",
        calls: 14,
        connected: 8,
        interested: 3,
        people: [
          { id: 1, calls: 10, connected: 7, interested: 3 },
          { id: 2, calls: 4, connected: 1, interested: 0 },
        ],
      },
    ];
    const stats = buildStats(
      [member(2, "Meera", "manager"), member(1, "Ravi", "bde")],
      days,
    );

    // Act
    const screen = await renderPanel(stats);

    // Assert: the legend names each caller with their 14-day totals
    await expect
      .element(screen.getByText("(BDE) · 10 Calls · 7 Connected"))
      .toBeVisible();
    await expect
      .element(screen.getByText("(Manager) · 4 Calls · 1 Connected"))
      .toBeVisible();

    // Act: hover the day
    await screen
      .getByLabelText(/Ravi 10 Calls, 7 Connected; Meera 4 Calls, 1 Connected/)
      .hover();

    // Assert: the hover card lists each caller's numbers for that day
    const tooltip = screen.getByRole("tooltip");
    await expect.element(tooltip.getByText("Ravi")).toBeVisible();
    await expect.element(tooltip.getByText("Meera")).toBeVisible();
  });

  it("draws a BDE's own activity like the team chart", async () => {
    // Arrange: a BDE's dashboard holds only themselves
    const stats = buildStats(
      [member(1, "Ravi", "bde")],
      [
        {
          day: "2026-12-01",
          calls: 5,
          connected: 2,
          interested: 1,
          people: [{ id: 1, calls: 5, connected: 2, interested: 1 }],
        },
      ],
    );

    // Act
    const screen = await renderPanel(stats);

    // Assert: same per-caller bar, legend and reading hint as the team view
    await expect
      .element(screen.getByLabelText(/Ravi 5 Calls, 2 Connected/))
      .toBeInTheDocument();
    await expect
      .element(screen.getByText("(BDE) · 5 Calls · 2 Connected"))
      .toBeVisible();
    await expect
      .element(screen.getByText("Faded bar = calls, solid part = connected"))
      .toBeVisible();
  });
});
