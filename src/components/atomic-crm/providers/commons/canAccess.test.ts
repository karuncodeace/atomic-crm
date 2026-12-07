import { describe, expect, it } from "vitest";

import { canAccess, resolveRole } from "./canAccess";

describe("canAccess", () => {
  it("lets every active role reach the shared resources", () => {
    for (const role of ["admin", "manager", "bde", "super_admin"] as const) {
      for (const resource of [
        "sales",
        "configuration",
        "call_assignments",
        "contacts",
        "deals",
      ]) {
        expect(canAccess(role, { action: "list", resource })).toBe(true);
      }
    }
  });

  it("keeps super_admin read-only", () => {
    expect(
      canAccess("super_admin", { action: "create", resource: "contacts" }),
    ).toBe(false);
    expect(
      canAccess("super_admin", { action: "edit", resource: "deals" }),
    ).toBe(false);
    expect(
      canAccess("super_admin", { action: "delete", resource: "tasks" }),
    ).toBe(false);
    expect(
      canAccess("super_admin", { action: "list", resource: "lead_import" }),
    ).toBe(false);
    expect(
      canAccess("super_admin", { action: "list", resource: "contacts" }),
    ).toBe(true);
  });

  it("shows brochures to every role, BDEs included", () => {
    expect(canAccess("bde", { action: "list", resource: "brochures" })).toBe(
      true,
    );
    expect(
      canAccess("manager", { action: "list", resource: "brochures" }),
    ).toBe(true);
    expect(canAccess("admin", { action: "list", resource: "brochures" })).toBe(
      true,
    );
    expect(
      canAccess("super_admin", { action: "list", resource: "brochures" }),
    ).toBe(true);
  });
});

describe("resolveRole", () => {
  it("uses the stored role when it is valid", () => {
    expect(resolveRole({ role: "bde", administrator: false })).toBe("bde");
    expect(resolveRole({ role: "super_admin", administrator: false })).toBe(
      "super_admin",
    );
  });

  it("maps legacy records from the administrator flag", () => {
    expect(resolveRole({ administrator: true })).toBe("admin");
    expect(resolveRole({ administrator: false })).toBe("manager");
    expect(resolveRole({ role: "owner", administrator: false })).toBe(
      "manager",
    );
  });
});
