import type { Progress } from "./DocProgress";
import type { WebsitePackage } from "./packages";

export type Doc = {
  id: number;
  kind: "script" | "brochure" | "proposal";
  title: string;
  status: string;
  source: string | null;
  updated_at: string;
  pdf: string | null;
  error?: string | null;
  detail?: string | null;
  can_retry?: boolean;
  // SWOT only: the Approve SWOT step and what the critic did (SWOT guide 5.5-5.6)
  approved_at?: string | null;
  approved_by?: string | null;
  can_approve?: boolean;
  check?: {
    status: "checked" | "not_checked";
    removed: number;
    changed: number;
    reason: string | null;
  } | null;
  to_confirm?: number;
  // while it is being made: where it is (AxiCore: docProgress in src/web/api.js)
  progress?: Progress | null;
};

export type Research = {
  researched_at: string | null;
  evidence: number;
  kept?: number;
  usable: boolean;
};

export type Lead = {
  id: number;
  research?: Research;
  researching?: boolean;
  can_propose?: boolean;
  can_make_brochure?: boolean;
  package?: WebsitePackage | null;
};

export const KIND: Record<Doc["kind"], string> = {
  script: "SWOT",
  brochure: "Brochure",
  proposal: "Proposal",
};
