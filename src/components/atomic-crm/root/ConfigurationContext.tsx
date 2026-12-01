import { useMemo } from "react";
import { useStore } from "ra-core";

import type { DealStage, LabeledValue, NoteStatus } from "../types";
import {
  defaultConfiguration,
  defaultDealStages,
} from "./defaultConfiguration";

export const CONFIGURATION_STORE_KEY = "app.configuration";

/**
 * Legacy deal stage values replaced by the 2026 pipeline rework.
 *
 * When a previously saved configuration (React Admin store or the
 * `configuration` table) still references these, the whole stage list is
 * replaced by the new defaults. Admins can further customize the list in the
 * settings page.
 */
export const LEGACY_DEAL_STAGE_VALUES = [
  "opportunity",
  "proposal-sent",
  "in-negociation",
  "delayed",
  "cold",
  "contacted",
  "demo",
  "proposal",
  "follow-up",
];

/**
 * The 5-stage list used before the 18-stage pipeline (2026-12). Browsers
 * still hold it in their stored configuration, so a list made of exactly
 * these values is the old default, not a customization.
 */
const PREVIOUS_DEFAULT_STAGE_VALUES = [
  "new",
  "callback",
  "interested",
  "not_interested",
  "not_answered",
];

const isPreviousDefaultList = (items?: { value: string }[]): boolean =>
  !!items?.length &&
  items.length === PREVIOUS_DEFAULT_STAGE_VALUES.length &&
  items.every((item) => PREVIOUS_DEFAULT_STAGE_VALUES.includes(item.value));

const isLegacyDealStageList = (stages?: DealStage[]): boolean =>
  isPreviousDefaultList(stages) ||
  (stages ?? []).some((stage) =>
    LEGACY_DEAL_STAGE_VALUES.includes(stage.value),
  );

const isLegacyNoteStatusList = (statuses?: NoteStatus[]): boolean =>
  isPreviousDefaultList(statuses) ||
  (statuses ?? []).some((status) =>
    ["cold", "warm", "hot", "in-contract"].includes(status.value),
  );

export interface ConfigurationContextValue {
  companySectors: LabeledValue[];
  currency: string;
  dealCategories: LabeledValue[];
  dealPipelineStatuses: string[];
  dealStages: DealStage[];
  noteStatuses: NoteStatus[];
  taskTypes: LabeledValue[];
  title: string;
  darkModeLogo: string;
  lightModeLogo: string;
}

export const useConfigurationContext = () => {
  const [config] = useStore<ConfigurationContextValue>(
    CONFIGURATION_STORE_KEY,
    defaultConfiguration,
  );

  return useMemo(() => {
    // Ignore null/empty overrides from a stale store or empty DB row so a
    // missing dealStages never crashes the Leads board.
    const safeConfig = Object.fromEntries(
      Object.entries(config ?? {}).filter(([, value]) => {
        if (value == null) return false;
        if (Array.isArray(value) && value.length === 0) return false;
        if (typeof value === "string" && value.trim() === "") return false;
        return true;
      }),
    ) as Partial<ConfigurationContextValue>;

    const mergedConfig: ConfigurationContextValue = {
      ...defaultConfiguration,
      ...safeConfig,
    };

    // Merge new defaults with previously saved custom industries.
    // Map prevents duplicate industry values.
    const sectors = new Map(
      defaultConfiguration.companySectors.map((sector) => [
        sector.value,
        sector,
      ]),
    );

    (config?.companySectors ?? []).forEach((sector) => {
      sectors.set(sector.value, sector);
    });

    // A saved configuration may still hold the pre-rework stage list
    // (opportunity / proposal-sent / in-negociation / delayed). The database
    // values were migrated, so replace the stale list with the new defaults.
    // Lists without legacy values are custom and left untouched.
    if (isLegacyDealStageList(mergedConfig.dealStages ?? [])) {
      mergedConfig.dealStages = [
        ...defaultDealStages.map((stage) => ({ ...stage })),
      ];
    }

    if (isLegacyNoteStatusList(mergedConfig.noteStatuses ?? [])) {
      mergedConfig.noteStatuses = [
        ...defaultConfiguration.noteStatuses.map((status) => ({ ...status })),
      ];
    }

    if (!mergedConfig.dealStages?.length) {
      mergedConfig.dealStages = [
        ...defaultDealStages.map((stage) => ({ ...stage })),
      ];
    }

    if (!mergedConfig.currency) {
      mergedConfig.currency = defaultConfiguration.currency;
    }

    return {
      ...mergedConfig,
      companySectors: Array.from(sectors.values()),
    };
  }, [config]);
};

export const useConfigurationUpdater = () => {
  const [, setConfig] = useStore<ConfigurationContextValue>(
    CONFIGURATION_STORE_KEY,
  );
  return setConfig;
};
