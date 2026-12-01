import type { CSSProperties } from "react";
import type { Identifier } from "ra-core";

/** Shared drawing helpers of the call activity chart. */

export const asDate = (day: string) => new Date(`${day}T00:00:00`);

export const longDay = (day: string) =>
  asDate(day).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });

/** Bar colours: a cylinder-like gradient (lit left edge, shaded right edge). */
export const barStyle = (color: string, heightPct: number): CSSProperties => ({
  height: `${heightPct}%`,
  background: `linear-gradient(90deg, color-mix(in oklab, ${color} 70%, white) 0%, ${color} 45%, color-mix(in oklab, ${color} 78%, black) 100%)`,
  boxShadow: `0 6px 12px -6px color-mix(in oklab, ${color} 70%, transparent), inset 0 1px 0 rgb(255 255 255 / 0.45)`,
});

/** Colours given to the callers, in order (BDEs first, then managers). */
const PERSON_COLORS = [
  "var(--stage-new)",
  "var(--stage-proposal)",
  "var(--stage-demo)",
  "var(--stage-interested)",
  "var(--stage-callback)",
];

export interface ChartPerson {
  id: Identifier;
  name: string;
  role: string;
  color: string;
}

/** The callers of the chart with a stable colour each. */
export const chartPeople = (
  team: {
    id: Identifier;
    first_name: string;
    last_name: string;
    role: string;
  }[],
): ChartPerson[] =>
  [...team]
    .sort(
      (a, b) =>
        (a.role === "bde" ? 0 : 1) - (b.role === "bde" ? 0 : 1) ||
        a.first_name.localeCompare(b.first_name),
    )
    .map((person, index) => ({
      id: person.id,
      name: `${person.first_name} ${person.last_name}`.trim(),
      role: person.role,
      color: PERSON_COLORS[index % PERSON_COLORS.length],
    }));
