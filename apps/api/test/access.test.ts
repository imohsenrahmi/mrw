import { describe, expect, it } from "vitest";
import { allPermissions, permissionNames, roleAllows } from "../src/access.js";

describe("role permission model", () => {
  it("keeps permission identifiers unique and backed by the allow-list", () => {
    expect(new Set(permissionNames).size).toBe(permissionNames.length);
    expect(allPermissions.size).toBe(permissionNames.length);
    expect(allPermissions.has("task.comment")).toBe(true);
  });

  it("gives viewers read-only access to the primary work views", () => {
    expect(roleAllows("viewer", "workspace.view")).toBe(true);
    expect(roleAllows("viewer", "task.view")).toBe(true);
    expect(roleAllows("viewer", "reports.view")).toBe(true);
    expect(roleAllows("viewer", "task.create")).toBe(false);
    expect(roleAllows("viewer", "task.move")).toBe(false);
    expect(roleAllows("viewer", "task.comment")).toBe(false);
  });

  it("allows members to collaborate without granting destructive administration", () => {
    expect(roleAllows("member", "task.create")).toBe(true);
    expect(roleAllows("member", "task.update")).toBe(true);
    expect(roleAllows("member", "task.move")).toBe(true);
    expect(roleAllows("member", "task.comment")).toBe(true);
    expect(roleAllows("member", "task.archive")).toBe(false);
    expect(roleAllows("member", "workspace.delete")).toBe(false);
  });

  it.each(["owner", "admin", "workspace_admin", "super_admin"])("grants %s the full permission set", (role) => {
    for (const permission of permissionNames) expect(roleAllows(role, permission)).toBe(true);
  });
});
