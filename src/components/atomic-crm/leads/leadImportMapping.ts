import {
  LEAD_COLUMN_ALIASES,
  normalizeLeadHeader,
  type LeadImportRow,
} from "./leadImport";

export type LeadImportField = keyof Omit<LeadImportRow, "row">;

export type LeadImportMode = "create" | "update";

/** Sheet column header mapped to a CRM field (`""` = skip). */
export type LeadColumnMapping = Partial<Record<LeadImportField, string>>;

export const LEAD_IMPORT_FIELD_LABELS: Record<LeadImportField, string> = {
  company_name: "Company",
  first_name: "First name",
  last_name: "Last name",
  title: "Title",
  phone: "Phone",
  whatsapp_number: "WhatsApp",
  email: "Email",
  industry: "Vertical",
  pitch: "Pitch point",
  business_description: "Business description",
  swot_analysis: "SWOT analysis",
  decision_makers: "Decision makers",
  category: "Category",
  lead_date: "Lead date",
  city: "Place",
  address: "Address",
  priority: "Priority",
  social_media_urls: "Social Media URLs",
  domain: "Website",
};

/** Fields shown in the mapping UI (match keys + common update targets first). */
export const LEAD_IMPORT_MAPPING_FIELDS: LeadImportField[] = [
  "phone",
  "email",
  "company_name",
  "swot_analysis",
  "business_description",
  "pitch",
  "decision_makers",
  "domain",
  "industry",
  "category",
  "priority",
  "lead_date",
  "city",
  "address",
  "whatsapp_number",
  "first_name",
  "last_name",
  "title",
  "social_media_urls",
];

/**
 * Auto-map CSV headers to CRM fields using the same aliases as create-import.
 * Each sheet column is used at most once.
 */
export const suggestLeadColumnMapping = (
  headers: string[],
): LeadColumnMapping => {
  const mapping: LeadColumnMapping = {};
  const used = new Set<string>();
  for (const field of LEAD_IMPORT_MAPPING_FIELDS) {
    const aliases = new Set(
      LEAD_COLUMN_ALIASES[field].map((alias) => normalizeLeadHeader(alias)),
    );
    const match = headers.find((header) => {
      if (used.has(header)) return false;
      return aliases.has(normalizeLeadHeader(header));
    });
    if (match) {
      mapping[field] = match;
      used.add(match);
    }
  }
  return mapping;
};

/**
 * Rewrites each CSV row so keys are CRM field names (company_name, phone, …).
 * Unmapped fields are omitted.
 */
export const remapLeadRecords = (
  records: Record<string, unknown>[],
  mapping: LeadColumnMapping,
): Record<string, unknown>[] =>
  records.map((row) => {
    const out: Record<string, unknown> = {};
    for (const [field, header] of Object.entries(mapping) as [
      LeadImportField,
      string | undefined,
    ][]) {
      if (!header) continue;
      if (row[header] == null || String(row[header]).trim() === "") continue;
      out[field] = row[header];
    }
    return out;
  });
