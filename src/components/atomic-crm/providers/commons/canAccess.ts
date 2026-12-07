import type { SalesRole } from "../../types";
import { canUseAxiCore } from "../../axicore/axicore";

// FIXME: This should be exported from the ra-core package
type CanAccessParams<
  RecordType extends Record<string, any> = Record<string, any>,
> = {
  action: string;
  resource: string;
  record?: RecordType;
};

const ROLES: readonly SalesRole[] = ["admin", "manager", "bde", "super_admin"];

const WRITE_ACTIONS = new Set(["create", "edit", "delete", "update", "clone"]);

/**
 * The role of a sales record. Records written before roles existed only carry
 * the administrator flag: they map to admin, or to manager (the full access
 * every non-admin user had before).
 */
export const resolveRole = (sale: {
  role?: string | null;
  administrator?: boolean | null;
}): SalesRole => {
  if (sale.role && ROLES.includes(sale.role as SalesRole)) {
    return sale.role as SalesRole;
  }
  return sale.administrator ? "admin" : "manager";
};

/**
 * Every role uses the same menus (brochures included), except AxiCore.
 * super_admin is read-only (CEO/COO). Which rows each role sees is enforced
 * by RLS, not here. Disabled users never get a role from the auth provider,
 * so they never reach canAccess.
 */
export const canAccess = <
  RecordType extends Record<string, any> = Record<string, any>,
>(
  role: SalesRole,
  params: CanAccessParams<RecordType>,
) => {
  if (params.resource === "axicore") {
    return canUseAxiCore(role); // AxiCore 2.0: admins and managers
  }
  if (role === "super_admin") {
    // Org-wide view only: no creates/edits/deletes, no lead import tooling.
    if (params.resource === "lead_import") return false;
    if (WRITE_ACTIONS.has(params.action)) return false;
  }
  return true;
};
