import { useState } from "react";
import { useTranslate } from "ra-core";
import { Link } from "react-router";
import { ArrowUpRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import { DashboardCard, DashboardCardHeader } from "./DashboardCard";
import { DonutChart, type DonutSegment } from "./DonutChart";
import type { DashboardStats } from "./dashboardStats";
import { leadsLink } from "./dashboardLinks";
import { percent } from "./useDashboardStats";

interface PipelinePhase {
  key: string;
  fallback: string;
  color: string;
  stages: string[];
}

/** The 18 lead stages grouped into the phases of the lead journey. */
const PIPELINE_PHASES: PipelinePhase[] = [
  {
    key: "calling",
    fallback: "Calling",
    color: "var(--stage-new)",
    stages: ["new", "not_answered", "callback", "connected"],
  },
  {
    key: "interested",
    fallback: "Interested",
    color: "var(--stage-interested)",
    stages: ["interested"],
  },
  {
    key: "discovery_demo",
    fallback: "Discovery & demo",
    color: "var(--stage-demo)",
    stages: [
      "discovery_meeting_scheduled",
      "discovery_completed",
      "demo_preparation",
      "demo_scheduled",
      "demo_completed",
    ],
  },
  {
    key: "proposal",
    fallback: "Proposal & negotiation",
    color: "var(--stage-proposal)",
    stages: [
      "proposal_preparation",
      "proposal_shared",
      "negotiation",
      "awaiting_client_confirmation",
    ],
  },
  {
    key: "closed",
    fallback: "Closed",
    color: "var(--stage-closed)",
    stages: ["won", "lost", "not_interested", "future_opportunity"],
  },
];

/** Interested or further along the journey (Won included). */
const POSITIVE_PHASES = new Set(["interested", "discovery_demo", "proposal"]);

const countStages = (stats: DashboardStats, stages: string[]) =>
  stages.reduce((sum, stage) => sum + (stats.stages[stage] ?? 0), 0);

/**
 * Where every open lead stands: a donut split by phase (Calling →
 * Interested → Discovery & demo → Proposal & negotiation → Closed) and a
 * legend with the count, share and a link per phase. All open leads are
 * shown, so the parts always add up to the total.
 */
export const PipelinePanel = ({
  stats,
}: {
  stats: DashboardStats | undefined;
}) => {
  const translate = useTranslate();
  const [active, setActive] = useState<string | null>(null);

  if (!stats) {
    return (
      <DashboardCard className="grid gap-6 md:grid-cols-[220px_minmax(0,1fr)]">
        <Skeleton className="mx-auto size-[200px] rounded-full" />
        <div className="flex flex-col gap-3">
          {PIPELINE_PHASES.map(({ key }) => (
            <Skeleton key={key} className="h-9" />
          ))}
        </div>
      </DashboardCard>
    );
  }

  const total = stats.leads_total;
  const known = new Set(PIPELINE_PHASES.flatMap(({ stages }) => stages));
  const other = Object.entries(stats.stages)
    .filter(([stage]) => !known.has(stage))
    .reduce((sum, [, count]) => sum + count, 0);
  const segments: (DonutSegment & {
    linkable: boolean;
    stages: string[];
  })[] = [
    ...PIPELINE_PHASES.map(({ key, fallback, color, stages }) => ({
      key,
      label: translate(`crm.dashboard.home.phases.${key}`, { _: fallback }),
      value: countStages(stats, stages),
      color,
      linkable: true,
      stages,
    })),
    ...(other > 0
      ? [
          {
            key: "other",
            label: translate("crm.dashboard.home.stage_other", {
              _: "Other",
            }),
            value: other,
            color: "var(--muted-foreground)",
            linkable: false,
            stages: [],
          },
        ]
      : []),
  ];
  const contacted = total - (stats.stages.new ?? 0);
  const positive = PIPELINE_PHASES.filter(({ key }) =>
    POSITIVE_PHASES.has(key),
  ).reduce((sum, { stages }) => sum + countStages(stats, stages), 0);
  const ahead = positive + (stats.stages.won ?? 0);
  const lost = countStages(stats, ["not_interested", "lost"]);
  const followUp = countStages(stats, [
    "callback",
    "not_answered",
    "future_opportunity",
  ]);

  return (
    <DashboardCard className="flex flex-col gap-6">
      <DashboardCardHeader
        title={translate("crm.dashboard.home.pipeline", {
          _: "Lead pipeline",
        })}
        description={translate("crm.dashboard.home.pipeline_hint", {
          _: "Where every open lead stands right now",
        })}
      />

      <div className="grid items-center gap-8 md:grid-cols-[220px_minmax(0,1fr)] lg:gap-10 2xl:grid-cols-[220px_minmax(0,1fr)_200px]">
        <DonutChart
          segments={segments}
          total={total}
          centerLabel={translate("crm.dashboard.home.open_leads", {
            _: "open leads",
          })}
          ariaLabel={segments.map((s) => `${s.label}: ${s.value}`).join(", ")}
          active={active}
          onActiveChange={setActive}
        />

        <ul className="flex flex-col gap-1">
          {segments.map(({ key, label, value, color, linkable, stages }) => {
            const share = percent(value, total);
            const row = (
              <>
                <span
                  className="size-2.5 shrink-0 rounded-full shadow-[inset_0_-1px_1px_rgb(0_0_0/0.2)]"
                  style={{ background: color }}
                  aria-hidden
                />
                <span className="w-28 shrink-0 truncate text-sm text-foreground sm:w-32">
                  {label}
                </span>
                <span className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-secondary">
                  <span
                    className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-700 ease-out"
                    style={{
                      width: `${share}%`,
                      background: `linear-gradient(90deg, color-mix(in oklab, ${color} 75%, white), ${color})`,
                    }}
                  />
                </span>
                <span className="w-12 shrink-0 text-right text-sm font-semibold text-foreground tabular-nums">
                  {value.toLocaleString()}
                </span>
                <span className="w-10 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                  {share}%
                </span>
                {linkable ? (
                  <ArrowUpRight
                    className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                    aria-hidden
                  />
                ) : (
                  <span className="size-3.5 shrink-0" />
                )}
              </>
            );
            const className = cn(
              "group flex items-center gap-3 rounded-lg px-3 py-2.5 no-underline transition-colors",
              active === key ? "bg-secondary" : "hover:bg-secondary/70",
            );
            const hover = {
              onMouseEnter: () => setActive(key),
              onMouseLeave: () => setActive(null),
              onFocus: () => setActive(key),
              onBlur: () => setActive(null),
            };
            return (
              <li key={key}>
                {linkable ? (
                  <Link
                    to={leadsLink({ "stage@in": `(${stages.join(",")})` })}
                    className={className}
                    {...hover}
                  >
                    {row}
                  </Link>
                ) : (
                  <div className={className} {...hover}>
                    {row}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <dl className="grid grid-cols-3 gap-3 md:col-span-2 2xl:col-span-1 2xl:grid-cols-1">
          <Insight
            label={translate("crm.dashboard.home.contacted_label", {
              _: "Contacted",
            })}
            value={`${percent(contacted, total)}%`}
            hint={translate("crm.dashboard.home.contacted_hint", {
              _: "%{count} of %{total} leads past New",
              count: contacted,
              total,
            })}
          />
          <Insight
            label={translate("crm.dashboard.home.win_rate", {
              _: "Win rate",
            })}
            value={`${percent(ahead, ahead + lost)}%`}
            hint={translate("crm.dashboard.home.win_rate_hint", {
              _: "Interested or further, out of decided leads",
            })}
          />
          <Insight
            label={translate("crm.dashboard.home.in_follow_up", {
              _: "In follow-up",
            })}
            value={followUp.toLocaleString()}
            hint={translate("crm.dashboard.home.in_follow_up_hint", {
              _: "Callback, not connected, future",
            })}
          />
        </dl>
      </div>
    </DashboardCard>
  );
};

/** One conversion figure beside the donut. */
const Insight = ({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint: string;
}) => (
  <div className="rounded-xl bg-secondary/70 px-4 py-3">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 text-2xl leading-tight font-semibold tracking-tight text-foreground tabular-nums">
      {value}
    </dd>
    <dd className="mt-0.5 truncate text-[11px] text-muted-foreground">
      {hint}
    </dd>
  </div>
);
