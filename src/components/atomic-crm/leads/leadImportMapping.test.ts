import { describe, expect, it } from "vitest";

import {
  remapLeadRecords,
  suggestLeadColumnMapping,
} from "./leadImportMapping";

describe("leadImportMapping", () => {
  it("suggests SWOT and phone from common sheet headers", () => {
    const mapping = suggestLeadColumnMapping([
      "Company",
      "Phone",
      "SWOT analysis",
      "Notes",
    ]);
    expect(mapping.company_name).toBe("Company");
    expect(mapping.phone).toBe("Phone");
    expect(mapping.swot_analysis).toBe("SWOT analysis");
    expect(mapping.email).toBeUndefined();
  });

  it("remaps rows to CRM field keys", () => {
    const rows = remapLeadRecords(
      [
        {
          Company: "Acme",
          Phone: "9876543210",
          "SWOT analysis": "S: Brand",
        },
      ],
      {
        company_name: "Company",
        phone: "Phone",
        swot_analysis: "SWOT analysis",
      },
    );
    expect(rows).toEqual([
      {
        company_name: "Acme",
        phone: "9876543210",
        swot_analysis: "S: Brand",
      },
    ]);
  });
});
