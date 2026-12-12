export const permissionNames = [
  "workspace.view", "workspace.update", "workspace.delete", "workspace.manage_members",
  "team.view", "team.create", "team.update", "team.delete", "team.manage_members",
  "board.view", "board.create", "board.update", "board.delete", "board.manage_members",
  "task.view", "task.create", "task.update", "task.delete", "task.assign", "task.move", "task.comment", "task.attach", "task.archive",
  "reports.view", "activity.view", "settings.manage",
] as const;

export const allPermissions = new Set<string>(permissionNames);

export const rolePermissions: Record<string, Set<string>> = {
  owner: allPermissions,
  admin: allPermissions,
  super_admin: allPermissions,
  workspace_admin: allPermissions,
  manager: new Set(permissionNames.filter((permission) => permission !== "workspace.delete")),
  team_admin: new Set(permissionNames.filter((permission) =>
    permission.startsWith("team.") || permission.startsWith("board.") || permission.startsWith("task.") ||
    ["workspace.view", "reports.view", "activity.view"].includes(permission),
  )),
  project_manager: new Set(permissionNames.filter((permission) =>
    permission.startsWith("board.") || permission.startsWith("task.") ||
    ["workspace.view", "team.view", "reports.view", "activity.view"].includes(permission),
  )),
  board_admin: new Set(permissionNames.filter((permission) =>
    permission.startsWith("board.") || permission.startsWith("task.") ||
    ["workspace.view", "team.view", "reports.view"].includes(permission),
  )),
  member: new Set(["workspace.view", "team.view", "board.view", "task.view", "task.create", "task.update", "task.move", "task.comment", "task.assign", "activity.view"]),
  viewer: new Set(["workspace.view", "team.view", "board.view", "task.view", "reports.view"]),
  guest: new Set(["workspace.view", "team.view", "board.view", "task.view", "task.comment"]),
};

export function roleAllows(role: string, permission: string): boolean {
  return rolePermissions[role]?.has(permission) ?? false;
}
