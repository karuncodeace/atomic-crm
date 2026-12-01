import { useTranslate } from "ra-core";
import { List } from "@/components/admin/list";
import { SearchInput } from "@/components/admin/search-input";

import { TopToolbar } from "../layout/TopToolbar";
import { DealTableView } from "./DealTableView";

export const INTERESTED_STAGE_VALUE = "interested";

/**
 * Every open lead whose stage is Interested, in the leads table (search,
 * inline stage change, owner, last updated). A lead moved to another stage
 * leaves the list.
 */
export const InterestedPage = () => {
  const translate = useTranslate();
  return (
    <List
      resource="deals"
      title={translate("crm.interested.title", { _: "Interested" })}
      // own store key: the Leads page keeps its own search and sort
      storeKey="interested.listParams"
      filter={{ "archived_at@is": null, stage: INTERESTED_STAGE_VALUE }}
      filters={[<SearchInput source="q" alwaysOn key="q" />]}
      sort={{ field: "updated_at", order: "DESC" }}
      perPage={100}
      actions={<TopToolbar />}
      pagination={null}
    >
      <DealTableView />
    </List>
  );
};

InterestedPage.path = "/interested";
