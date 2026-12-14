import { supabaseDataProvider } from "ra-supabase-core";
import {
  withLifecycleCallbacks,
  type DataProvider,
  type GetListParams,
  type Identifier,
  type ResourceCallbacks,
} from "ra-core";
import type {
  BookMeetingInput,
  Company,
  CompleteMeetingInput,
  ContactNote,
  Deal,
  DealNote,
  GoogleConnection,
  Meeting,
  RAFile,
  RescheduleMeetingInput,
  Sale,
  SalesFormData,
  SearchResourceName,
  SearchResult,
  ImpersonationTarget,
  SignUpData,
} from "../../types";
import type { ConfigurationContextValue } from "../../root/ConfigurationContext";
import { ATTACHMENTS_BUCKET } from "../commons/attachments";
import {
  assertValidContactList,
  hasContactList,
  type CompanyWithContacts,
} from "../commons/companyContacts";
import { withAxiCoreNotify } from "../../axicore/notify";
import {
  packageForCategory,
  sendPackageToAxiCore,
} from "../../axicore/packages";
import { getIsInitialized } from "./authProvider";
import type { LeadImportResult, LeadImportRow } from "../../leads/leadImport";
import type { LeadUpdateResult } from "../../leads/updateLeadsFromImportInMemory";
import { searchDealCategories } from "./searchDealCategories";
import type { DashboardStats } from "../../dashboard/dashboardStats";
import { getSupabaseClient } from "./supabase";

const getBaseDataProvider = () =>
  supabaseDataProvider({
    instanceUrl: import.meta.env.VITE_SUPABASE_URL,
    apiKey: import.meta.env.VITE_SB_PUBLISHABLE_KEY,
    supabaseClient: getSupabaseClient(),
    sortOrder: "asc,desc.nullslast" as any,
  });

const processCompanyLogo = async (params: any) => {
  const logo = params.data.logo;

  if (logo?.rawFile instanceof File) {
    await uploadToBucket(logo);
  }

  return {
    ...params,
    data: {
      ...params.data,
      logo,
    },
  };
};

/**
 * Saves a company and its contact list in one transaction, through the
 * save_company_with_contacts() Postgres function.
 */
const saveCompanyWithContacts = async (
  companyId: Identifier | null,
  { contacts, ...company }: CompanyWithContacts,
): Promise<Identifier> => {
  assertValidContactList(contacts);
  const { data, error } = await getSupabaseClient().rpc(
    "save_company_with_contacts",
    {
      p_company_id: companyId,
      p_company: {
        name: company.name,
        sector: company.sector,
        city: company.city,
        lead_date: company.lead_date,
        pitch_point: company.pitch_point,
        business_description: company.business_description,
        decision_makers: company.decision_makers,
        category: company.category,
        website: company.website,
        phone_number: company.phone_number,
        email: company.email,
        whatsapp_number: company.whatsapp_number,
        priority: company.priority,
        address: company.address,
        context_links: company.context_links ?? [],
        sales_id: company.sales_id,
      },
      p_contacts: contacts,
    },
  );
  if (error) {
    console.error("save_company_with_contacts.error", error);
    throw new Error(error.message);
  }
  return data;
};

/**
 * Calls the meetings edge function; its error message (e.g. "Invalid
 * duration", a Google Calendar error) becomes the thrown error.
 */
const meetingsAction = async <T = unknown>(
  body: Record<string, unknown>,
): Promise<T> => {
  const { data, error } = await getSupabaseClient().functions.invoke<T>(
    "meetings",
    { method: "POST", body },
  );
  if (error) {
    const context = (error as { context?: Response }).context;
    const details = await context?.json?.().catch(() => null);
    throw new Error(details?.message ?? error.message);
  }
  return data as T;
};

const getDataProviderWithCustomMethods = () => {
  const baseDataProvider = getBaseDataProvider();

  return {
    ...baseDataProvider,
    async getList(resource: string, params: GetListParams) {
      if (resource === "companies") {
        return baseDataProvider.getList("companies_summary", params);
      }
      if (resource === "contacts") {
        return baseDataProvider.getList("contacts_summary", params);
      }
      if (resource === "activity_log") {
        const { data, total } = await baseDataProvider.getList(
          "activity_log",
          params,
        );
        // Rename snake_case view columns to camelCase to match Activity type
        return {
          data: data.map((row: any) => ({
            ...row,
            contactNote: row.contact_note ?? undefined,
            dealNote: row.deal_note ?? undefined,
            contact_note: undefined,
            deal_note: undefined,
          })),
          total,
        };
      }

      return baseDataProvider.getList(resource, params);
    },
    async getOne(resource: string, params: any) {
      if (resource === "companies") {
        return baseDataProvider.getOne("companies_summary", params);
      }
      if (resource === "contacts") {
        return baseDataProvider.getOne("contacts_summary", params);
      }

      return baseDataProvider.getOne(resource, params);
    },
    async create(resource: string, params: any) {
      if (resource === "companies" && hasContactList(params.data)) {
        const id = await saveCompanyWithContacts(null, params.data);
        return baseDataProvider.getOne("companies_summary", { id });
      }
      return baseDataProvider.create(resource, params);
    },
    async update(resource: string, params: any) {
      if (resource === "companies" && hasContactList(params.data)) {
        await saveCompanyWithContacts(params.id, params.data);
        return baseDataProvider.getOne("companies_summary", { id: params.id });
      }
      return baseDataProvider.update(resource, params);
    },

    async signUp({ email, password, first_name, last_name }: SignUpData) {
      const response = await getSupabaseClient().auth.signUp({
        email,
        password,
        options: {
          data: {
            first_name,
            last_name,
          },
        },
      });

      if (!response.data?.user || response.error) {
        console.error("signUp.error", response.error);
        throw new Error(response?.error?.message || "Failed to create account");
      }

      // Update the is initialized cache
      (getIsInitialized as any)._is_initialized_cache = true;

      return {
        id: response.data.user.id,
        email,
        password,
      };
    },
    async salesCreate(body: SalesFormData) {
      const { data, error } = await getSupabaseClient().functions.invoke<{
        data: Sale;
      }>("users", {
        method: "POST",
        body,
      });

      if (!data || error) {
        console.error("salesCreate.error", error);
        const errorDetails = await (async () => {
          try {
            return (await error?.context?.json()) ?? {};
          } catch {
            return {};
          }
        })();
        throw Object.assign(
          new Error(errorDetails?.message || "Failed to create the user"),
          { code: errorDetails?.code, email: errorDetails?.email },
        );
      }

      return data.data;
    },
    async salesUpdate(
      id: Identifier,
      data: Partial<Omit<SalesFormData, "password">>,
    ) {
      const {
        email,
        secondary_emails,
        first_name,
        last_name,
        administrator,
        role,
        avatar,
        disabled,
      } = data;

      const { data: updatedData, error } =
        await getSupabaseClient().functions.invoke<{
          data: Sale;
        }>("users", {
          method: "PATCH",
          body: {
            sales_id: id,
            email,
            secondary_emails,
            first_name,
            last_name,
            administrator,
            role,
            disabled,
            avatar,
          },
        });

      if (!updatedData || error) {
        console.error("salesUpdate.error", error);
        const errorDetails = await (async () => {
          try {
            return (await error?.context?.json()) ?? {};
          } catch {
            return {};
          }
        })();
        throw Object.assign(
          new Error(
            errorDetails?.message || "Failed to update account manager",
          ),
          { code: errorDetails?.code, email: errorDetails?.email },
        );
      }

      return updatedData.data;
    },
    async updatePassword(id: Identifier) {
      const { data: passwordUpdated, error } =
        await getSupabaseClient().functions.invoke<boolean>("update_password", {
          method: "PATCH",
          body: {
            sales_id: id,
          },
        });

      if (!passwordUpdated || error) {
        console.error("update_password.error", error);
        throw new Error("Failed to update password");
      }

      return passwordUpdated;
    },
    async unarchiveDeal(deal: Deal) {
      // get all deals where stage is the same as the deal to unarchive
      const { data: deals } = await baseDataProvider.getList<Deal>("deals", {
        filter: { stage: deal.stage },
        pagination: { page: 1, perPage: 1000 },
        sort: { field: "index", order: "ASC" },
      });

      // set index for each deal starting from 1, if the deal to unarchive is found, set its index to the last one
      const updatedDeals = deals.map((d, index) => ({
        ...d,
        index: d.id === deal.id ? 0 : index + 1,
        archived_at: d.id === deal.id ? null : d.archived_at,
      }));

      return await Promise.all(
        updatedDeals.map((updatedDeal) =>
          baseDataProvider.update("deals", {
            id: updatedDeal.id,
            data: updatedDeal,
            previousData: deals.find((d) => d.id === updatedDeal.id),
          }),
        ),
      );
    },
    async isInitialized() {
      return getIsInitialized();
    },
    async globalSearch(
      query: string,
      resources: readonly SearchResourceName[],
      maxResults: number,
    ): Promise<SearchResult[]> {
      const { data, error } = await getSupabaseClient().rpc("global_search", {
        query,
        resources,
        max_results: maxResults,
      });
      if (error) {
        console.error("global_search.error", error);
        throw new Error("Failed to search");
      }
      return data ?? [];
    },
    async importLeads(
      fileName: string,
      rows: LeadImportRow[],
    ): Promise<LeadImportResult> {
      const { data, error } = await getSupabaseClient().rpc("import_leads", {
        p_file_name: fileName,
        p_rows: rows,
      });
      if (error) {
        console.error("import_leads.error", error);
        throw new Error(error.message);
      }
      return data as LeadImportResult;
    },
    async updateLeadsFromImport(
      rows: LeadImportRow[],
    ): Promise<LeadUpdateResult> {
      const { data, error } = await getSupabaseClient().rpc(
        "update_leads_from_import",
        { p_rows: rows },
      );
      if (error) {
        console.error("update_leads_from_import.error", error);
        throw new Error(error.message);
      }
      return data as LeadUpdateResult;
    },
    async updateCompanySwot(
      companyId: Identifier,
      swotAnalysis: string | null,
    ): Promise<void> {
      const { error } = await getSupabaseClient().rpc("update_company_swot", {
        p_company_id: companyId,
        p_swot_analysis: swotAnalysis,
      });
      if (error) {
        console.error("update_company_swot.error", error);
        throw new Error(error.message);
      }
    },
    async assignDailyCalls() {
      const { data, error } =
        await getSupabaseClient().rpc("assign_daily_calls");
      if (error) {
        console.error("assign_daily_calls.error", error);
        throw new Error(error.message);
      }
      return data;
    },
    async getImpersonation(): Promise<ImpersonationTarget | null> {
      const { data, error } =
        await getSupabaseClient().rpc("get_impersonation");
      if (error) {
        console.error("get_impersonation.error", error);
        throw new Error(error.message);
      }
      return (data as ImpersonationTarget | null) ?? null;
    },
    async startImpersonation(
      targetSalesId: Identifier,
    ): Promise<ImpersonationTarget> {
      const { data, error } = await getSupabaseClient().rpc(
        "start_impersonation",
        { p_target_sales_id: targetSalesId },
      );
      if (error) {
        console.error("start_impersonation.error", error);
        throw new Error(error.message);
      }
      return data as ImpersonationTarget;
    },
    async stopImpersonation(): Promise<void> {
      const { error } = await getSupabaseClient().rpc("stop_impersonation");
      if (error) {
        console.error("stop_impersonation.error", error);
        throw new Error(error.message);
      }
    },
    async getDashboardStats(days?: {
      from: string;
      to: string;
    }): Promise<DashboardStats> {
      let { data, error } = await getSupabaseClient().rpc(
        "dashboard_stats",
        days ? { p_from: days.from, p_to: days.to } : {},
      );
      // PGRST202: no dashboard_stats(p_from, p_to) yet (date range
      // migration not applied): fall back to the default 14 days
      if (error?.code === "PGRST202" && days) {
        ({ data, error } = await getSupabaseClient().rpc("dashboard_stats"));
      }
      if (error) {
        console.error("dashboard_stats.error", error);
        throw new Error(error.message);
      }
      return data as DashboardStats;
    },
    bookMeeting: (input: BookMeetingInput) =>
      meetingsAction<{ data: Meeting; google: boolean }>({
        action: "book",
        ...input,
      }),
    rescheduleMeeting: (input: RescheduleMeetingInput) =>
      meetingsAction<{ data: Meeting; google: boolean }>({
        action: "reschedule",
        ...input,
      }),
    cancelMeeting: (id: Identifier) =>
      meetingsAction<{ data: Meeting }>({ action: "cancel", id }),
    completeMeeting: (input: CompleteMeetingInput) =>
      meetingsAction<{ data: Meeting; stage: string | null }>({
        action: "complete",
        ...input,
      }),
    /** Google sign-in link that connects the current user's calendar. */
    async getGoogleAuthUrl(): Promise<string> {
      return (
        await meetingsAction<{ url: string }>({ action: "google_auth_url" })
      ).url;
    },
    disconnectGoogle: () => meetingsAction({ action: "google_disconnect" }),
    /** Who has connected Google Calendar (no tokens). */
    async getGoogleConnections(): Promise<GoogleConnection[]> {
      const { data, error } = await getSupabaseClient().rpc(
        "google_connected_sales",
      );
      if (error) throw new Error(error.message);
      return (data ?? []) as GoogleConnection[];
    },
    /** Busy periods on the host's Google Calendar (empty if not connected). */
    getBusyTimes: (params: {
      host_sales_id: Identifier;
      from: string;
      to: string;
    }) =>
      meetingsAction<{
        connected: boolean;
        busy: { start: string; end: string }[];
      }>({ action: "busy", ...params }),
    /** A call made from the Follow-ups page: same outcome logic as a queue call. */
    async recordFollowupOutcome(params: {
      contactId: Identifier;
      outcome: string;
      notes?: string | null;
      nextAttemptAt?: string | null;
    }) {
      const { data, error } = await getSupabaseClient().rpc(
        "record_followup_outcome",
        {
          p_contact_id: params.contactId,
          p_outcome: params.outcome,
          p_notes: params.notes ?? null,
          p_next_attempt_at: params.nextAttemptAt ?? null,
        },
      );
      if (error) {
        console.error("record_followup_outcome.error", error);
        throw new Error(error.message);
      }
      return data;
    },
    async recordCallOutcome(params: {
      assignmentId: Identifier;
      outcome: string;
      notes?: string | null;
      nextAttemptAt?: string | null;
    }) {
      const { data, error } = await getSupabaseClient().rpc(
        "record_call_outcome",
        {
          p_assignment_id: params.assignmentId,
          p_outcome: params.outcome,
          p_notes: params.notes ?? null,
          p_next_attempt_at: params.nextAttemptAt ?? null,
        },
      );
      if (error) {
        console.error("record_call_outcome.error", error);
        throw new Error(error.message);
      }
      return data;
    },
    async mergeContacts(sourceId: Identifier, targetId: Identifier) {
      const { data, error } = await getSupabaseClient().functions.invoke(
        "merge_contacts",
        {
          method: "POST",
          body: { loserId: sourceId, winnerId: targetId },
        },
      );

      if (error) {
        console.error("merge_contacts.error", error);
        throw new Error("Failed to merge contacts");
      }

      return data;
    },
    async getConfiguration(): Promise<ConfigurationContextValue> {
      const { data } = await baseDataProvider.getOne("configuration", {
        id: 1,
      });
      return (data?.config as ConfigurationContextValue) ?? {};
    },
    async updateConfiguration(
      config: ConfigurationContextValue,
    ): Promise<ConfigurationContextValue> {
      const { data } = await baseDataProvider.update("configuration", {
        id: 1,
        data: { config },
        previousData: { id: 1 },
      });
      return data.config as ConfigurationContextValue;
    },
  } satisfies DataProvider;
};

export type CrmDataProvider = ReturnType<
  typeof getDataProviderWithCustomMethods
>;

const processConfigLogo = async (logo: any): Promise<string> => {
  if (typeof logo === "string") return logo;
  if (logo?.rawFile instanceof File) {
    await uploadToBucket(logo);
    return logo.src;
  }
  return logo?.src ?? "";
};

const lifeCycleCallbacks: ResourceCallbacks[] = [
  {
    resource: "configuration",
    beforeUpdate: async (params) => {
      const config = params.data.config;
      if (config) {
        config.lightModeLogo = await processConfigLogo(config.lightModeLogo);
        config.darkModeLogo = await processConfigLogo(config.darkModeLogo);
      }
      return params;
    },
  },
  {
    resource: "contact_notes",
    beforeSave: async (data: ContactNote, _, __) => {
      if (data.attachments) {
        data.attachments = await Promise.all(
          data.attachments.map((fi) => uploadToBucket(fi)),
        );
      }
      return data;
    },
  },
  {
    resource: "deal_notes",
    beforeSave: async (data: DealNote, _, __) => {
      if (data.attachments) {
        data.attachments = await Promise.all(
          data.attachments.map((fi) => uploadToBucket(fi)),
        );
      }
      return data;
    },
  },
  {
    resource: "sales",
    beforeGetList: async (params) => {
      return applyFullTextSearch(["first_name", "last_name"])(params);
    },
    beforeSave: async (data: Sale, _, __) => {
      if (data.avatar) {
        await uploadToBucket(data.avatar);
      }
      return data;
    },
  },
  {
    resource: "contacts",
    beforeGetList: async (params) => {
      return applyFullTextSearch([
        "first_name",
        "last_name",
        "company_name",
        "title",
        "email",
        "phone",
        "whatsapp_number",
        "background",
      ])(params);
    },
  },
  {
    resource: "companies",
    beforeGetList: async (params) => {
      return applyFullTextSearch([
        "name",
        "phone_number",
        "website",
        "zipcode",
        "city",
        "state_abbr",
      ])(params);
    },
    beforeCreate: async (params) => {
      const createParams = await processCompanyLogo(params);

      return {
        ...createParams,
        data: {
          created_at: new Date().toISOString(),
          ...createParams.data,
        },
      };
    },
    beforeUpdate: async (params) => {
      sendCategoryPackageToAxiCore(params);
      return await processCompanyLogo(params);
    },
  },
  {
    resource: "contacts_summary",
    beforeGetList: async (params) => {
      return applyFullTextSearch(["first_name", "last_name"])(params);
    },
  },
  {
    resource: "deals",
    beforeGetList: async (params, dataProvider) => {
      return searchDealCategories(
        applyFullTextSearch(["name", "description"])(params),
        params.filter?.q,
        dataProvider,
      );
    },
  },
];

export const getDataProvider = () => {
  if (import.meta.env.VITE_SUPABASE_URL === undefined) {
    throw new Error("Please set the VITE_SUPABASE_URL environment variable");
  }
  if (import.meta.env.VITE_SB_PUBLISHABLE_KEY === undefined) {
    throw new Error(
      "Please set the VITE_SB_PUBLISHABLE_KEY environment variable",
    );
  }
  // every save of a lead, deal, call or brochure/proposal row also tells AxiCore (axicore/notify.ts)
  return withAxiCoreNotify(
    withLifecycleCallbacks(
      getDataProviderWithCustomMethods(),
      lifeCycleCallbacks,
    ) as CrmDataProvider,
  );
};

/**
 * A company category change (leads table or company form) also sends the
 * matching package to AxiCore, like the Interested popup does. The database
 * copies it onto the company's open deals. Fire-and-forget: never blocks the
 * save, and sendPackageToAxiCore only logs failures.
 */
const sendCategoryPackageToAxiCore = (params: {
  id: Identifier;
  data: Partial<Company>;
  previousData?: Partial<Company>;
}) => {
  const category = params.data?.category;
  if (category === undefined || category === params.previousData?.category) {
    return;
  }
  const pkg = packageForCategory(category);
  if (pkg) {
    void sendPackageToAxiCore({ companyId: params.id, pkg });
  }
};

const applyFullTextSearch = (columns: string[]) => (params: GetListParams) => {
  if (!params.filter?.q) {
    return params;
  }
  const { q, ...filter } = params.filter;
  return {
    ...params,
    filter: {
      ...filter,
      "@or": columns.reduce((acc, column) => {
        if (column === "email")
          return {
            ...acc,
            [`email_fts@ilike`]: q,
          };
        if (column === "phone")
          return {
            ...acc,
            [`phone_fts@ilike`]: q,
          };
        else
          return {
            ...acc,
            [`${column}@ilike`]: q,
          };
      }, {}),
    },
  };
};

const uploadToBucket = async (fi: RAFile) => {
  if (!fi.src.startsWith("blob:") && !fi.src.startsWith("data:")) {
    // Sign URL check if path exists in the bucket
    if (fi.path) {
      const { error } = await getSupabaseClient()
        .storage.from(ATTACHMENTS_BUCKET)
        .createSignedUrl(fi.path, 60);

      if (!error) {
        return fi;
      }
    }
  }

  const dataContent = fi.src
    ? await fetch(fi.src)
        .then((res) => {
          if (res.status !== 200) {
            return null;
          }
          return res.blob();
        })
        .catch(() => null)
    : fi.rawFile;

  if (dataContent == null) {
    // We weren't able to download the file from its src (e.g. user must be signed in on another website to access it)
    // or the file has no content (not probable)
    // In that case, just return it as is: when trying to download it, users should be redirected to the other website
    // and see they need to be signed in. It will then be their responsibility to upload the file back to the note.
    return fi;
  }

  const file = fi.rawFile;
  const fileParts = file.name.split(".");
  const fileExt = fileParts.length > 1 ? `.${file.name.split(".").pop()}` : "";
  const fileName = `${Math.random()}${fileExt}`;
  const filePath = `${fileName}`;
  const { error: uploadError } = await getSupabaseClient()
    .storage.from(ATTACHMENTS_BUCKET)
    .upload(filePath, dataContent);

  if (uploadError) {
    console.error("uploadError", uploadError);
    throw new Error("Failed to upload attachment");
  }

  const { data } = getSupabaseClient()
    .storage.from(ATTACHMENTS_BUCKET)
    .getPublicUrl(filePath);

  fi.path = filePath;
  fi.src = data.publicUrl;

  // save MIME type
  const mimeType = file.type;
  fi.type = mimeType;

  return fi;
};
