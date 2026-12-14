import type { DataProvider, Identifier } from "ra-core";

import type { Company, Contact } from "../types";
import { domainFromWebsite } from "./leadImport";
import type { LeadImportRow } from "./leadImport";

const ALL = { page: 1, perPage: 100_000 };

export type LeadUpdateStatus =
  "updated" | "not_found" | "invalid" | "unchanged";

export interface LeadUpdateReportRow {
  row: number;
  status: LeadUpdateStatus;
  reason?: string;
  contact_id?: Identifier | null;
  company_id?: Identifier | null;
}

export interface LeadUpdateResult {
  updated: number;
  not_found: number;
  invalid: number;
  unchanged: number;
  rows: LeadUpdateReportRow[];
}

/**
 * Demo twin of `update_leads_from_import`: match existing contacts by phone or
 * email and write non-empty company fields (SWOT, etc.). Never creates leads.
 */
export const updateLeadsFromImportInMemory = async (
  dataProvider: DataProvider,
  rows: LeadImportRow[],
): Promise<LeadUpdateResult> => {
  const [{ data: contacts }, { data: companies }] = await Promise.all([
    dataProvider.getList<Contact>("contacts", {
      pagination: ALL,
      sort: { field: "id", order: "ASC" },
      filter: {},
    }),
    dataProvider.getList<Company>("companies", {
      pagination: ALL,
      sort: { field: "id", order: "ASC" },
      filter: {},
    }),
  ]);

  const knownPhones = new Map<string, Contact>();
  const knownEmails = new Map<string, Contact>();
  for (const contact of contacts) {
    if (contact.phone_e164) knownPhones.set(contact.phone_e164, contact);
    for (const { email } of contact.email_jsonb ?? []) {
      if (email) knownEmails.set(email.toLowerCase(), contact);
    }
  }
  const companyById = new Map(companies.map((c) => [String(c.id), c]));

  const report: LeadUpdateReportRow[] = [];
  let updated = 0;
  let not_found = 0;
  let invalid = 0;
  let unchanged = 0;

  for (const lead of rows) {
    if (!lead.phone && !lead.email) {
      invalid += 1;
      report.push({
        row: lead.row,
        status: "invalid",
        reason: "missing phone and email",
      });
      continue;
    }

    const contact =
      (lead.phone ? knownPhones.get(lead.phone) : undefined) ??
      (lead.email ? knownEmails.get(lead.email) : undefined);

    if (!contact) {
      not_found += 1;
      report.push({
        row: lead.row,
        status: "not_found",
        reason: "no matching lead",
      });
      continue;
    }

    let company =
      contact.company_id != null
        ? companyById.get(String(contact.company_id))
        : undefined;
    if (!company && lead.company_name) {
      company = companies.find(
        (c) => c.name.toLowerCase() === lead.company_name.toLowerCase(),
      );
    }
    if (!company && lead.domain) {
      company = companies.find(
        (c) =>
          c.website &&
          domainFromWebsite(c.website) === lead.domain.toLowerCase(),
      );
    }
    if (!company) {
      not_found += 1;
      report.push({
        row: lead.row,
        status: "not_found",
        reason: "lead has no company",
        contact_id: contact.id,
      });
      continue;
    }

    const patch: Partial<Company> = {};
    if (lead.swot_analysis) patch.swot_analysis = lead.swot_analysis;
    if (lead.business_description)
      patch.business_description = lead.business_description;
    if (lead.pitch) patch.pitch_point = lead.pitch;
    if (lead.decision_makers) patch.decision_makers = lead.decision_makers;
    if (lead.industry) patch.sector = lead.industry;
    if (lead.category) patch.category = lead.category;
    if (lead.priority) patch.priority = lead.priority as Company["priority"];
    if (lead.city) patch.city = lead.city;
    if (lead.address) patch.address = lead.address;
    if (lead.domain) patch.website = `https://${lead.domain}`;

    if (Object.keys(patch).length === 0) {
      unchanged += 1;
      report.push({
        row: lead.row,
        status: "unchanged",
        reason: "no fields to update",
        contact_id: contact.id,
        company_id: company.id,
      });
      continue;
    }

    const { data: saved } = await dataProvider.update<Company>("companies", {
      id: company.id,
      data: patch,
      previousData: company,
    });
    companyById.set(String(saved.id), saved);
    updated += 1;
    report.push({
      row: lead.row,
      status: "updated",
      contact_id: contact.id,
      company_id: saved.id,
    });
  }

  return { updated, not_found, invalid, unchanged, rows: report };
};
