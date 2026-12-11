import {
  useGetIdentity,
  useGetMany,
  useListContext,
  useStore,
  useTranslate,
} from "ra-core";
import { matchPath, useLocation } from "react-router";
import { AutocompleteInput } from "@/components/admin/autocomplete-input";
import { CreateButton } from "@/components/admin/create-button";
import { ExportButton } from "@/components/admin/export-button";
import { List } from "@/components/admin/list";
import { ReferenceInput } from "@/components/admin/reference-input";
import { FilterButton } from "@/components/admin/filter-form";
import { SearchInput } from "@/components/admin/search-input";
import { Button } from "@/components/ui/button";

import { DataImportButton } from "../dataImport/DataImportButton";
import { DateRangeFilter } from "../misc/DateRangeFilter";
import { ALL_TIME, dateRangeFilter, type DateRange } from "../misc/dateRange";
import { TopToolbar } from "../layout/TopToolbar";
import type { Deal } from "../types";
import { DealArchivedList } from "./DealArchivedList";
import { DealCreate } from "./DealCreate";
import { DealEdit } from "./DealEdit";
import { DealEmpty } from "./DealEmpty";
import { DealListContent } from "./DealListContent";
import { DealTableSkeleton, DealTableView } from "./DealTableView";
import { DealBoardSkeleton } from "./DealBoardSkeleton";
import { DealCompanyView } from "./DealCompanyView";
import {
  DealViewToggle,
  DEAL_VIEW_STORE_KEY,
  type DealViewMode,
} from "./DealViewToggle";

/** Leads date filter (on the last updated date), remembered per browser. */
const DATE_RANGE_STORE_KEY = "deals.dateRange";

const DealList = () => {
  const { identity } = useGetIdentity();
  const translate = useTranslate();
  const [dateRange] = useStore<DateRange>(DATE_RANGE_STORE_KEY, ALL_TIME);

  if (!identity) return null;

  const dealFilters = [
    <SearchInput source="q" alwaysOn key="q" />,
    <ReferenceInput source="company_id" reference="companies" key="company">
      <AutocompleteInput
        label={false}
        placeholder={translate("resources.deals.fields.company_id")}
      />
    </ReferenceInput>,
  ];

  return (
    <List
      // Versioned store key: bumping it drops list params (filters, sort)
      // saved by a previous version of this page.
      storeKey="deals.listParams.v3"
      perPage={100}
      filter={{
        "archived_at@is": null,
        ...dateRangeFilter("updated_at", dateRange),
      }}
      // Newest leads first; the Kanban still orders each column by index.
      sort={{ field: "created_at", order: "DESC" }}
      filters={dealFilters}
      actions={<DealActions />}
      pagination={null}
    >
      <DealLayout />
    </List>
  );
};

/**
 * Filters with an input on this page (and so a chip to clear them). Others,
 * like the stage or owner set by a dashboard link, get a "Show all leads" bar.
 */
const FILTERS_WITH_INPUT = ["q", "company_id"];

const DealLayout = () => {
  const translate = useTranslate();
  const location = useLocation();
  const matchCreate = matchPath("/deals/create", location.pathname);
  const matchEdit = matchPath("/deals/:id", location.pathname);

  const { data, isPending, isPlaceholderData, filterValues, setFilters } =
    useListContext<Deal>();
  const [viewMode] = useStore<DealViewMode>(DEAL_VIEW_STORE_KEY, "kanban");
  const [dateRange] = useStore<DateRange>(DATE_RANGE_STORE_KEY, ALL_TIME);
  const hasFilters =
    (filterValues && Object.keys(filterValues).length > 0) ||
    dateRange.preset !== "all";
  // Load every lead's company in one request before showing the board: it
  // fills the cache the cards' company names read, so they render at once
  // instead of popping in card by card.
  const companyIds = [
    ...new Set(
      (data ?? []).map((deal) => deal.company_id).filter((id) => id != null),
    ),
  ];
  const { isPending: isCompaniesPending } = useGetMany("companies", {
    ids: companyIds,
  });

  // isPlaceholderData: the filters just changed (e.g. "Show all leads") and
  // the previous, filtered leads are still shown while the new ones load.
  if (
    isPending ||
    isPlaceholderData ||
    (companyIds.length > 0 && isCompaniesPending)
  ) {
    return viewMode === "list" ? <DealTableSkeleton /> : <DealBoardSkeleton />;
  }
  if (!data?.length && !hasFilters)
    return (
      <>
        <DealEmpty>
          <DealArchivedList />
        </DealEmpty>
      </>
    );

  const hiddenFilterKeys = Object.keys(filterValues ?? {}).filter(
    (key) => !FILTERS_WITH_INPUT.includes(key),
  );
  const showAllLeads = () =>
    setFilters(
      Object.fromEntries(
        Object.entries(filterValues).filter(
          ([key]) => !hiddenFilterKeys.includes(key),
        ),
      ),
    );

  return (
    <div className="w-full">
      {hiddenFilterKeys.length > 0 && (
        <div className="mb-3 flex items-center justify-between gap-3 rounded-lg border bg-muted/50 px-3 py-2 text-sm">
          <span className="text-muted-foreground">
            {translate("resources.deals.filtered_from_dashboard", {
              _: "Showing only the leads picked on the dashboard.",
            })}
          </span>
          <Button variant="outline" size="sm" onClick={showAllLeads}>
            {translate("resources.deals.show_all", { _: "Show all leads" })}
          </Button>
        </div>
      )}
      {viewMode === "list" ? (
        <DealTableView />
      ) : viewMode === "company" ? (
        <DealCompanyView />
      ) : (
        <DealListContent />
      )}
      <DealArchivedList />
      <DealCreate open={!!matchCreate} />
      <DealEdit open={!!matchEdit && !matchCreate} id={matchEdit?.params.id} />
    </div>
  );
};

const DealDateRangeFilter = () => {
  const translate = useTranslate();
  const [dateRange, setDateRange] = useStore<DateRange>(
    DATE_RANGE_STORE_KEY,
    ALL_TIME,
  );
  return (
    <DateRangeFilter
      value={dateRange}
      onChange={setDateRange}
      label={translate("resources.deals.fields.updated_at", {
        _: "Last updated",
      })}
    />
  );
};

const DealActions = () => (
  <TopToolbar>
    <DealDateRangeFilter />
    <FilterButton />
    <DealViewToggle />
    <DataImportButton resource="deals" />
    <ExportButton />
    <CreateButton label="resources.deals.action.new" />
  </TopToolbar>
);

export default DealList;
