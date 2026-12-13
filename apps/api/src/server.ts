import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt, { type SignOptions } from "jsonwebtoken";
import { randomUUID, createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "./db.js";
import { migrate } from "./schema.js";
import { allPermissions, permissionNames, rolePermissions } from "./access.js";
migrate();

const app = express();
app.use("/api", helmet());
app.use("/api", cors({ origin: (process.env.CORS_ORIGIN || "http://localhost:3000").split(","), credentials: true }));
app.use("/api", express.json({ limit: "2mb" }));
app.use("/api/", rateLimit({ windowMs: 15 * 60 * 1000, limit: 500, standardHeaders: true, legacyHeaders: false }));

type AuthRequest = express.Request & { user?: { id: string; email: string; role: string } };
function routeParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}
type Scope = { workspaceId?: string; teamId?: string; boardId?: string };
type TeamScope = { workspaceId: string; teamId: string };
type BoardScope = TeamScope & { boardId: string };
const secret = process.env.JWT_SECRET || "development-only-change-this-secret-32chars";
const tokenSignOptions: SignOptions = {
  expiresIn: (process.env.ACCESS_TOKEN_EXPIRES_IN || "8h") as NonNullable<SignOptions["expiresIn"]>,
};
function auth(req: AuthRequest, res: express.Response, next: express.NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "ابتدا وارد حساب شوید." } });
  try { req.user = jwt.verify(header.slice(7), secret) as any; next(); }
  catch { return res.status(401).json({ error: { code: "INVALID_TOKEN", message: "نشست معتبر نیست." } }); }
}
function wrap(fn: express.RequestHandler): express.RequestHandler {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
function log(actor: string, entity: string, id: string, action: string, payload: Record<string, unknown> = {}) {
  db.prepare("INSERT INTO activity_logs(id,actor_id,entity_type,entity_id,action,payload) VALUES(?,?,?,?,?,?)")
    .run(randomUUID(), actor, entity, id, action, JSON.stringify(payload));
}
function notify(userId: string, title: string, body = "") {
  db.prepare("INSERT INTO notifications(id,user_id,title,body) VALUES(?,?,?,?)").run(randomUUID(), userId, title, body);
}
function notifyTeam(teamId: string, actorId: string, title: string, body: string) {
  db.prepare(`INSERT INTO notifications(id,user_id,title,body)
    SELECT lower(hex(randomblob(16))),audience.user_id,?,? FROM (
      SELECT user_id FROM team_members WHERE team_id=?
      UNION SELECT wm.user_id FROM workspace_members wm JOIN teams t ON t.workspace_id=wm.workspace_id WHERE t.id=?
    ) audience WHERE audience.user_id<>?`).run(title, body, teamId, teamId, actorId);
}
function workspaceRole(workspaceId: string, userId: string): string | null {
  const row = db.prepare("SELECT role FROM workspace_members WHERE workspace_id=? AND user_id=?").get(workspaceId, userId) as { role: string } | undefined;
  return row?.role ?? null;
}
function teamScope(teamId: string): TeamScope | undefined {
  return db.prepare("SELECT t.id AS teamId,t.workspace_id AS workspaceId FROM teams t WHERE t.id=?").get(teamId) as TeamScope | undefined;
}
function boardScope(boardId: string): BoardScope | undefined {
  return db.prepare("SELECT b.id AS boardId,b.team_id AS teamId,t.workspace_id AS workspaceId FROM boards b JOIN teams t ON t.id=b.team_id WHERE b.id=?").get(boardId) as BoardScope | undefined;
}
function isWorkspaceMember(workspaceId: string, userId: string) { return !!workspaceRole(workspaceId, userId); }
function isTeamMember(teamId: string, userId: string) {
  const scope = teamScope(teamId);
  return !!scope && (isWorkspaceMember(scope.workspaceId, userId) || !!db.prepare("SELECT 1 FROM team_members WHERE team_id=? AND user_id=?").get(teamId, userId));
}
function isBoardMember(boardId: string, userId: string) {
  const scope = boardScope(boardId);
  return !!scope && (isWorkspaceMember(scope.workspaceId, userId) || !!db.prepare("SELECT 1 FROM team_members WHERE team_id=? AND user_id=?").get(scope.teamId, userId) || !!db.prepare("SELECT 1 FROM board_members WHERE board_id=? AND user_id=?").get(boardId, userId));
}
function can(userId: string, permission: string, scope: Scope) {
  if (!allPermissions.has(permission)) return false;
  // Workspace owners keep full administrative access and cannot lock themselves out.
  if (scope.workspaceId && workspaceRole(scope.workspaceId, userId) === "owner") return true;
  const contexts: Array<{ table: string; key: string; value?: string }> = [];
  if (scope.boardId) contexts.push({ table: "board_member_permissions", key: "board_id", value: scope.boardId });
  if (scope.teamId) contexts.push({ table: "team_member_permissions", key: "team_id", value: scope.teamId });
  if (scope.workspaceId) contexts.push({ table: "workspace_member_permissions", key: "workspace_id", value: scope.workspaceId });
  for (const context of contexts) {
    const row = db.prepare(`SELECT allowed FROM ${context.table} WHERE ${context.key}=? AND user_id=? AND permission=?`)
      .get(context.value, userId, permission) as { allowed: number } | undefined;
    if (row) return row.allowed === 1;
  }
  const roleRank: Record<string, number> = { owner: 100, super_admin: 100, admin: 90, workspace_admin: 90, manager: 80, team_admin: 70, project_manager: 60, board_admin: 50, member: 20, viewer: 10, guest: 5 };
  const roles: string[] = [];
  if (scope.boardId) {
    const row = db.prepare("SELECT role FROM board_members WHERE board_id=? AND user_id=?").get(scope.boardId, userId) as { role: string } | undefined;
    if (row) roles.push(row.role);
  }
  if (scope.teamId) {
    const row = db.prepare("SELECT role FROM team_members WHERE team_id=? AND user_id=?").get(scope.teamId, userId) as { role: string } | undefined;
    if (row) roles.push(row.role);
  }
  if (scope.workspaceId) {
    const role = workspaceRole(scope.workspaceId, userId);
    if (role) roles.push(role);
  }
  const role = roles.sort((a, b) => (roleRank[b] || 0) - (roleRank[a] || 0))[0] || "guest";
  return rolePermissions[role]?.has(permission) ?? false;
}
function boardAllowed(boardId: string, userId: string, permission = "board.view") {
  const scope = boardScope(boardId);
  if (!scope || !isBoardMember(boardId, userId)) return false;
  return can(userId, permission, scope);
}
function taskBoard(taskId: string) {
  return db.prepare("SELECT t.*,b.team_id,tm.workspace_id FROM tasks t JOIN boards b ON b.id=t.board_id JOIN teams tm ON tm.id=b.team_id WHERE t.id=?").get(taskId) as any;
}
function safeUser(row: any) {
  return { id: row.id, name: row.name, email: row.email, role: row.role, avatar_url: row.avatar_url || null, title: row.title || "" };
}
function taskRowQuery(where: string, extraSelect = "") {
  return `SELECT t.*,${extraSelect}s.name AS section_name,s.color AS section_color,s.is_done,
    u.name AS creator_name,
    (SELECT GROUP_CONCAT(ta.user_id) FROM task_assignees ta WHERE ta.task_id=t.id) AS assignee_ids,
    (SELECT GROUP_CONCAT(ua.name, ', ') FROM task_assignees ta JOIN users ua ON ua.id=ta.user_id WHERE ta.task_id=t.id) AS assignee_names,
    (SELECT COUNT(*) FROM comments c WHERE c.task_id=t.id) AS comments_count,
    (SELECT COUNT(*) FROM subtasks st WHERE st.task_id=t.id) AS subtasks_count,
    (SELECT COUNT(*) FROM subtasks st WHERE st.task_id=t.id AND st.done=1) AS subtasks_done
    FROM tasks t JOIN users u ON u.id=t.created_by ${where}`;
}

app.get("/api/v1/health", (_req, res) => res.json({ data: { status: "ok", service: "task-api" } }));
app.post("/api/v1/auth/register", wrap((req, res) => {
  const parsed = z.object({ name: z.string().trim().min(2).max(100), email: z.string().trim().email(), password: z.string().min(8) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION", details: parsed.error.flatten() } });
  const { name, email, password } = parsed.data;
  if (db.prepare("SELECT id FROM users WHERE email=?").get(email)) return res.status(409).json({ error: { code: "EMAIL_EXISTS", message: "این ایمیل قبلاً ثبت شده است." } });
  const id = randomUUID();
  db.prepare("INSERT INTO users(id,name,email,password_hash,role) VALUES(?,?,?,?,?)")
    .run(id, name, email, bcrypt.hashSync(password, 12), "owner");
  const token = jwt.sign({ id, email, role: "owner" }, secret, tokenSignOptions);
  res.status(201).json({ data: { token, user: { id, name, email, role: "owner" } } });
}));
app.post("/api/v1/auth/login", wrap((req, res) => {
  const parsed = z.object({ email: z.string().trim().email(), password: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION", details: parsed.error.flatten() } });
  const user = db.prepare("SELECT id,name,email,password_hash,role FROM users WHERE email=?").get(parsed.data.email) as any;
  if (!user || !bcrypt.compareSync(parsed.data.password, user.password_hash)) return res.status(401).json({ error: { code: "BAD_CREDENTIALS", message: "ایمیل یا رمز عبور اشتباه است." } });
  db.prepare("UPDATE users SET last_seen_at=CURRENT_TIMESTAMP WHERE id=?").run(user.id);
  const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, secret, tokenSignOptions);
  res.json({ data: { token, user: { id: user.id, name: user.name, email: user.email, role: user.role } } });
}));
app.get("/api/v1/me", auth, (req: AuthRequest, res) => {
  const user = db.prepare("SELECT id,name,email,role,locale,theme,avatar_url,title,last_seen_at FROM users WHERE id=?").get(req.user!.id);
  res.json({ data: user });
});
app.patch("/api/v1/me", auth, wrap((req: AuthRequest, res) => {
  const p = z.object({ name: z.string().trim().min(2).max(100).optional(), title: z.string().max(120).optional(), locale: z.enum(["fa", "en"]).optional(), theme: z.enum(["light", "dark", "system"]).optional(), password: z.string().min(8).optional(), currentPassword: z.string().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION", details: p.error.flatten() } });
  const current = db.prepare("SELECT password_hash FROM users WHERE id=?").get(req.user!.id) as any;
  if (p.data.password && (!p.data.currentPassword || !bcrypt.compareSync(p.data.currentPassword, current.password_hash))) return res.status(400).json({ error: { code: "PASSWORD_MISMATCH", message: "رمز عبور فعلی صحیح نیست." } });
  const fields: Record<string, string> = { name: "name", title: "title", locale: "locale", theme: "theme", password: "password_hash" };
  const entries = Object.entries(p.data).filter(([key, value]) => key !== "currentPassword" && value !== undefined);
  if (entries.length) db.prepare(`UPDATE users SET ${entries.map(([key]) => `${fields[key]}=?`).join(",")} WHERE id=?`).run(...entries.map(([key, value]) => key === "password" ? bcrypt.hashSync(String(value), 12) : value), req.user!.id);
  res.json({ data: db.prepare("SELECT id,name,email,role,locale,theme,avatar_url,title FROM users WHERE id=?").get(req.user!.id) });
}));

app.get("/api/v1/workspaces", auth, (req: AuthRequest, res) => {
  res.json({ data: db.prepare("SELECT w.*,wm.role FROM workspaces w JOIN workspace_members wm ON wm.workspace_id=w.id WHERE wm.user_id=? ORDER BY w.created_at DESC").all(req.user!.id) });
});
app.post("/api/v1/workspaces", auth, wrap((req: AuthRequest, res) => {
  const p = z.object({ name: z.string().trim().min(2).max(100), description: z.string().max(500).optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION", details: p.error.flatten() } });
  const id = randomUUID();
  db.transaction(() => {
    db.prepare("INSERT INTO workspaces(id,name,description,owner_id) VALUES(?,?,?,?)").run(id, p.data.name, p.data.description || "", req.user!.id);
    db.prepare("INSERT INTO workspace_members(workspace_id,user_id,role) VALUES(?,?,?)").run(id, req.user!.id, "owner");
  })();
  log(req.user!.id, "workspace", id, "created", { name: p.data.name });
  res.status(201).json({ data: { id, ...p.data, role: "owner" } });
}));
app.get("/api/v1/workspaces/:workspaceId/summary", auth, (req: AuthRequest, res) => {
  if (!isWorkspaceMember(routeParam(req.params.workspaceId), req.user!.id)) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  if (!can(req.user!.id, "workspace.view", { workspaceId: routeParam(req.params.workspaceId) })) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const row = db.prepare(`SELECT
    (SELECT COUNT(*) FROM teams WHERE workspace_id=?) AS teams,
    (SELECT COUNT(*) FROM boards b JOIN teams t ON t.id=b.team_id WHERE t.workspace_id=?) AS boards,
    (SELECT COUNT(*) FROM tasks x JOIN boards b ON b.id=x.board_id JOIN teams t ON t.id=b.team_id WHERE t.workspace_id=? AND x.archived=0) AS tasks,
    (SELECT COUNT(*) FROM tasks x JOIN sections s ON s.id=x.section_id JOIN boards b ON b.id=x.board_id JOIN teams t ON t.id=b.team_id WHERE t.workspace_id=? AND x.archived=0 AND s.is_done=1) AS completed,
    (SELECT COUNT(*) FROM tasks x JOIN boards b ON b.id=x.board_id JOIN teams t ON t.id=b.team_id WHERE t.workspace_id=? AND x.archived=0 AND x.due_date<date('now') AND x.section_id IN (SELECT id FROM sections WHERE is_done=0)) AS overdue,
    (SELECT COUNT(*) FROM workspace_members WHERE workspace_id=?) AS members`).get(...Array(6).fill(routeParam(req.params.workspaceId)));
  res.json({ data: row });
});

app.get("/api/v1/workspaces/:workspaceId/tasks", auth, (req: AuthRequest, res) => {
  const workspaceId = routeParam(req.params.workspaceId);
  if (!isWorkspaceMember(workspaceId, req.user!.id)) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  if (!can(req.user!.id, "task.view", { workspaceId })) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const clauses = ["tm.workspace_id=?", "t.archived=0"];
  const params: unknown[] = [workspaceId];
  const q = String(req.query.q || "").trim();
  const priority = String(req.query.priority || "");
  const assigneeId = String(req.query.assigneeId || "");
  const due = String(req.query.due || "");
  const state = String(req.query.state || "");
  if (q) { clauses.push("(t.title LIKE ? OR t.description LIKE ?)"); params.push(`%${q}%`, `%${q}%`); }
  if (priority && priority !== "all") { clauses.push("t.priority=?"); params.push(priority); }
  if (assigneeId && assigneeId !== "all") { clauses.push("EXISTS(SELECT 1 FROM task_assignees ax WHERE ax.task_id=t.id AND ax.user_id=?)"); params.push(assigneeId); }
  if (due === "overdue") clauses.push("t.due_date<date('now') AND s.is_done=0");
  if (due === "today") clauses.push("t.due_date=date('now')");
  if (due === "week") clauses.push("t.due_date BETWEEN date('now') AND date('now','+7 days')");
  if (state === "open") clauses.push("s.is_done=0");
  if (state === "done") clauses.push("s.is_done=1");
  const rows = db.prepare(`${taskRowQuery("JOIN sections s ON s.id=t.section_id JOIN boards b ON b.id=t.board_id JOIN teams tm ON tm.id=b.team_id", "b.name AS board_name,tm.name AS team_name,")} WHERE ${clauses.join(" AND ")} ORDER BY t.due_date IS NULL,t.due_date,t.position LIMIT 1000`).all(...params) as any[];
  res.json({ data: rows.filter((item) => boardAllowed(item.board_id, req.user!.id, "task.view")) });
});

app.get("/api/v1/workspaces/:workspaceId/teams", auth, (req: AuthRequest, res) => {
  if (!isWorkspaceMember(routeParam(req.params.workspaceId), req.user!.id)) return res.status(404).json({ error: { code: "NOT_FOUND", message: "فضای کاری یافت نشد." } });
  const rows = db.prepare(`SELECT t.*,pt.name AS parent_name,
    (SELECT COUNT(*) FROM boards b WHERE b.team_id=t.id) AS board_count,
    (SELECT COUNT(*) FROM team_members tm WHERE tm.team_id=t.id) AS member_count
    FROM teams t LEFT JOIN teams pt ON pt.id=t.parent_team_id WHERE t.workspace_id=? ORDER BY t.name`).all(routeParam(req.params.workspaceId)) as any[];
  res.json({ data: rows.filter((item) => can(req.user!.id, "team.view", { workspaceId: routeParam(req.params.workspaceId), teamId: item.id })) });
});
app.post("/api/v1/workspaces/:workspaceId/teams", auth, wrap((req: AuthRequest, res) => {
  const workspaceId = routeParam(req.params.workspaceId);
  if (!can(req.user!.id, "team.create", { workspaceId })) return res.status(403).json({ error: { code: "FORBIDDEN", message: "اجازه ایجاد تیم را ندارید." } });
  const p = z.object({ name: z.string().trim().min(2).max(100), description: z.string().max(500).optional(), color: z.string().optional(), parentTeamId: z.string().uuid().nullable().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION", details: p.error.flatten() } });
  if (p.data.parentTeamId && !db.prepare("SELECT id FROM teams WHERE id=? AND workspace_id=?").get(p.data.parentTeamId, workspaceId)) return res.status(400).json({ error: { code: "INVALID_PARENT", message: "تیم والد معتبر نیست." } });
  const id = randomUUID();
  db.transaction(() => {
    db.prepare("INSERT INTO teams(id,workspace_id,name,description,color,parent_team_id) VALUES(?,?,?,?,?,?)").run(id, workspaceId, p.data.name, p.data.description || "", p.data.color || "#7567e8", p.data.parentTeamId || null);
    db.prepare("INSERT INTO team_members(team_id,user_id,role) VALUES(?,?,?)").run(id, req.user!.id, "team_admin");
  })();
  log(req.user!.id, "team", id, "created", { name: p.data.name });
  res.status(201).json({ data: { id, ...p.data } });
}));

app.get("/api/v1/workspaces/:workspaceId/my-permissions", auth, (req: AuthRequest, res) => {
  if (!isWorkspaceMember(routeParam(req.params.workspaceId), req.user!.id)) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  const teamIds = db.prepare("SELECT id FROM teams WHERE workspace_id=?").all(routeParam(req.params.workspaceId)) as Array<{ id: string }>;
  const data = Object.fromEntries(permissionNames.map((permission) => [permission,
    can(req.user!.id, permission, { workspaceId: routeParam(req.params.workspaceId) }) || teamIds.some((team) => can(req.user!.id, permission, { workspaceId: routeParam(req.params.workspaceId), teamId: team.id }))
  ]));
  res.json({ data });
});
app.get("/api/v1/workspaces/:workspaceId/members", auth, (req: AuthRequest, res) => {
  if (!isWorkspaceMember(routeParam(req.params.workspaceId), req.user!.id)) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  if (!can(req.user!.id, "workspace.view", { workspaceId: routeParam(req.params.workspaceId) })) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const members = db.prepare(`SELECT u.id,u.name,u.email,u.title,u.avatar_url,wm.role,wm.joined_at
    FROM workspace_members wm JOIN users u ON u.id=wm.user_id WHERE wm.workspace_id=? ORDER BY CASE wm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,u.name`).all(routeParam(req.params.workspaceId)) as any[];
  const overrides = db.prepare("SELECT user_id,permission,allowed FROM workspace_member_permissions WHERE workspace_id=?").all(routeParam(req.params.workspaceId)) as any[];
  const pending = db.prepare("SELECT id,email,role,expires_at,created_at FROM invitations WHERE workspace_id=? AND accepted_at IS NULL AND expires_at>CURRENT_TIMESTAMP ORDER BY created_at DESC").all(routeParam(req.params.workspaceId));
  res.json({ data: { members: members.map((m) => ({
    ...m,
    permissions: Object.fromEntries(permissionNames.map((permission) => [permission, can(m.id, permission, { workspaceId: routeParam(req.params.workspaceId) })])),
    permissionOverrides: overrides.filter((o) => o.user_id === m.id),
  })), invitations: pending, availablePermissions: permissionNames } });
});
app.post("/api/v1/workspaces/:workspaceId/members", auth, wrap((req: AuthRequest, res) => {
  const workspaceId = routeParam(req.params.workspaceId);
  if (!can(req.user!.id, "workspace.manage_members", { workspaceId })) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const p = z.object({ email: z.string().trim().email(), role: z.enum(["admin", "workspace_admin", "manager", "team_admin", "project_manager", "member", "viewer", "guest"]).default("member") }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION", details: p.error.flatten() } });
  const member = db.prepare("SELECT id,name,email FROM users WHERE email=?").get(p.data.email) as any;
  if (!member) return res.status(404).json({ error: { code: "USER_NOT_FOUND", message: "این کاربر هنوز حساب کاربری ندارد. می‌توانید دعوت‌نامه ایجاد کنید." } });
  db.prepare("INSERT INTO workspace_members(workspace_id,user_id,role) VALUES(?,?,?) ON CONFLICT(workspace_id,user_id) DO UPDATE SET role=excluded.role").run(workspaceId, member.id, p.data.role);
  log(req.user!.id, "workspace", workspaceId, "member_added", { userId: member.id, role: p.data.role });
  notify(member.id, "به فضای کاری اضافه شدید", "اکنون به فضای کاری دسترسی دارید.");
  res.status(201).json({ data: { ...member, role: p.data.role } });
}));
app.patch("/api/v1/workspaces/:workspaceId/members/:userId", auth, wrap((req: AuthRequest, res) => {
  const workspaceId = routeParam(req.params.workspaceId);
  if (!can(req.user!.id, "workspace.manage_members", { workspaceId })) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const p = z.object({ role: z.enum(["owner", "admin", "workspace_admin", "manager", "team_admin", "project_manager", "member", "viewer", "guest"]).optional(), permissions: z.record(z.boolean()).optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION" } });
  const target = db.prepare("SELECT role FROM workspace_members WHERE workspace_id=? AND user_id=?").get(workspaceId, routeParam(req.params.userId)) as any;
  if (!target) return res.status(404).json({ error: { code: "MEMBER_NOT_FOUND" } });
  if (target.role === "owner" && ((p.data.role && p.data.role !== "owner") || p.data.permissions)) return res.status(400).json({ error: { code: "OWNER_PROTECTED", message: "نقش و مجوزهای مالک فضای کاری از این بخش قابل تغییر نیست." } });
  if (p.data.role === "owner" && workspaceRole(workspaceId, req.user!.id) !== "owner") return res.status(403).json({ error: { code: "OWNER_REQUIRED" } });
  if (p.data.role) db.prepare("UPDATE workspace_members SET role=? WHERE workspace_id=? AND user_id=?").run(p.data.role, workspaceId, routeParam(req.params.userId));
  if (p.data.permissions) {
    const save = db.prepare(`INSERT INTO workspace_member_permissions(workspace_id,user_id,permission,allowed) VALUES(?,?,?,?) ON CONFLICT(workspace_id,user_id,permission) DO UPDATE SET allowed=excluded.allowed`);
    const remove = db.prepare("DELETE FROM workspace_member_permissions WHERE workspace_id=? AND user_id=? AND permission=?");
    db.transaction(() => Object.entries(p.data.permissions!).forEach(([permission, allowed]) => {
      if (!allPermissions.has(permission)) return;
      if (allowed === rolePermissions[p.data.role || target.role]?.has(permission)) remove.run(workspaceId, routeParam(req.params.userId), permission);
      else save.run(workspaceId, routeParam(req.params.userId), permission, allowed ? 1 : 0);
    }))();
  }
  log(req.user!.id, "workspace", workspaceId, "member_permissions_updated", { userId: routeParam(req.params.userId) });
  res.json({ data: { updated: true } });
}));
app.delete("/api/v1/workspaces/:workspaceId/members/:userId", auth, (req: AuthRequest, res) => {
  if (!can(req.user!.id, "workspace.manage_members", { workspaceId: routeParam(req.params.workspaceId) })) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const target = db.prepare("SELECT role FROM workspace_members WHERE workspace_id=? AND user_id=?").get(routeParam(req.params.workspaceId), routeParam(req.params.userId)) as any;
  if (!target) return res.status(404).json({ error: { code: "MEMBER_NOT_FOUND" } });
  if (target.role === "owner") return res.status(400).json({ error: { code: "OWNER_PROTECTED" } });
  db.prepare("DELETE FROM workspace_members WHERE workspace_id=? AND user_id=?").run(routeParam(req.params.workspaceId), routeParam(req.params.userId));
  res.status(204).end();
});
app.post("/api/v1/workspaces/:workspaceId/invitations", auth, wrap((req: AuthRequest, res) => {
  const workspaceId = routeParam(req.params.workspaceId);
  if (!can(req.user!.id, "workspace.manage_members", { workspaceId })) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const p = z.object({ email: z.string().trim().email(), role: z.enum(["admin", "workspace_admin", "manager", "team_admin", "project_manager", "member", "viewer", "guest"]).default("member") }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION" } });
  const token = randomBytes(24).toString("hex");
  const id = randomUUID();
  db.prepare("INSERT INTO invitations(id,workspace_id,email,role,token_hash,invited_by,expires_at) VALUES(?,?,?,?,?,?,datetime('now','+7 days'))")
    .run(id, workspaceId, p.data.email, p.data.role, createHash("sha256").update(token).digest("hex"), req.user!.id);
  res.status(201).json({ data: { id, email: p.data.email, role: p.data.role, token, expiresInDays: 7 } });
}));
app.post("/api/v1/invitations/accept", auth, wrap((req: AuthRequest, res) => {
  const p = z.object({ token: z.string().min(16) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION" } });
  const hash = createHash("sha256").update(p.data.token).digest("hex");
  const invite = db.prepare("SELECT * FROM invitations WHERE token_hash=? AND accepted_at IS NULL AND expires_at>CURRENT_TIMESTAMP").get(hash) as any;
  if (!invite) return res.status(404).json({ error: { code: "INVITATION_INVALID", message: "دعوت‌نامه نامعتبر یا منقضی شده است." } });
  const user = db.prepare("SELECT email FROM users WHERE id=?").get(req.user!.id) as any;
  if (user.email.toLowerCase() !== invite.email.toLowerCase()) return res.status(403).json({ error: { code: "INVITATION_EMAIL_MISMATCH", message: "این دعوت‌نامه برای ایمیل حساب شما صادر نشده است." } });
  db.transaction(() => {
    db.prepare("INSERT INTO workspace_members(workspace_id,user_id,role) VALUES(?,?,?) ON CONFLICT(workspace_id,user_id) DO UPDATE SET role=excluded.role").run(invite.workspace_id, req.user!.id, invite.role);
    db.prepare("UPDATE invitations SET accepted_at=CURRENT_TIMESTAMP WHERE id=?").run(invite.id);
  })();
  res.json({ data: { accepted: true, workspaceId: invite.workspace_id } });
}));

app.get("/api/v1/teams/:teamId/boards", auth, (req: AuthRequest, res) => {
  const scope = teamScope(routeParam(req.params.teamId));
  if (!scope || !isTeamMember(routeParam(req.params.teamId), req.user!.id)) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  const rows = db.prepare(`SELECT b.*,pb.name AS parent_name,(SELECT COUNT(*) FROM tasks t WHERE t.board_id=b.id AND t.archived=0) AS task_count
    FROM boards b LEFT JOIN boards pb ON pb.id=b.parent_board_id WHERE b.team_id=? ORDER BY b.created_at DESC`).all(routeParam(req.params.teamId)) as any[];
  res.json({ data: rows.filter((item) => boardAllowed(item.id, req.user!.id, "board.view")) });
});
app.post("/api/v1/teams/:teamId/boards", auth, wrap((req: AuthRequest, res) => {
  const scope = teamScope(routeParam(req.params.teamId));
  if (!scope || !can(req.user!.id, "board.create", scope)) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const p = z.object({ name: z.string().trim().min(2).max(100), description: z.string().max(500).optional(), template: z.enum(["kanban", "list", "simple", "scrum"]).optional(), parentBoardId: z.string().uuid().nullable().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION", details: p.error.flatten() } });
  if (p.data.parentBoardId && !db.prepare("SELECT id FROM boards WHERE id=? AND team_id=?").get(p.data.parentBoardId, routeParam(req.params.teamId))) return res.status(400).json({ error: { code: "INVALID_PARENT" } });
  const id = randomUUID();
  db.transaction(() => {
    db.prepare("INSERT INTO boards(id,team_id,name,description,template,parent_board_id) VALUES(?,?,?,?,?,?)").run(id, routeParam(req.params.teamId), p.data.name, p.data.description || "", p.data.template || "kanban", p.data.parentBoardId || null);
    db.prepare("INSERT INTO board_members(board_id,user_id,role) VALUES(?,?,?)").run(id, req.user!.id, "board_admin");
    ["برای انجام", "در حال انجام", "بازبینی", "انجام‌شده"].forEach((name, index) => db.prepare("INSERT INTO sections(id,board_id,name,position,is_done) VALUES(?,?,?,?,?)").run(randomUUID(), id, name, index, index === 3 ? 1 : 0));
  })();
  log(req.user!.id, "board", id, "created", { name: p.data.name });
  res.status(201).json({ data: { id, ...p.data } });
}));

app.get("/api/v1/boards/:boardId", auth, (req: AuthRequest, res) => {
  if (!boardAllowed(routeParam(req.params.boardId), req.user!.id, "board.view")) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  if (!boardAllowed(routeParam(req.params.boardId), req.user!.id, "task.view")) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const board = db.prepare("SELECT b.*,t.name AS team_name,t.workspace_id FROM boards b JOIN teams t ON t.id=b.team_id WHERE b.id=?").get(routeParam(req.params.boardId));
  const sections = db.prepare("SELECT * FROM sections WHERE board_id=? ORDER BY position").all(routeParam(req.params.boardId));
  const params: unknown[] = [routeParam(req.params.boardId)];
  const clauses = ["t.board_id=?", "t.archived=0"];
  const q = String(req.query.q || "").trim();
  const priority = String(req.query.priority || "");
  const sectionId = String(req.query.sectionId || "");
  const assigneeId = String(req.query.assigneeId || "");
  const due = String(req.query.due || "");
  const state = String(req.query.state || "");
  if (q) { clauses.push("(t.title LIKE ? OR t.description LIKE ?)"); params.push(`%${q}%`, `%${q}%`); }
  if (priority && priority !== "all") { clauses.push("t.priority=?"); params.push(priority); }
  if (sectionId && sectionId !== "all") { clauses.push("t.section_id=?"); params.push(sectionId); }
  if (assigneeId && assigneeId !== "all") { clauses.push("EXISTS(SELECT 1 FROM task_assignees ax WHERE ax.task_id=t.id AND ax.user_id=?)"); params.push(assigneeId); }
  if (due === "overdue") clauses.push("t.due_date<date('now') AND s.is_done=0");
  if (due === "today") clauses.push("t.due_date=date('now')");
  if (due === "week") clauses.push("t.due_date BETWEEN date('now') AND date('now','+7 days')");
  if (state === "open") clauses.push("s.is_done=0");
  if (state === "done") clauses.push("s.is_done=1");
  const tasks = db.prepare(`${taskRowQuery(`JOIN sections s ON s.id=t.section_id`)} WHERE ${clauses.join(" AND ")} ORDER BY t.position,t.created_at`).all(...params);
  const labels = db.prepare("SELECT * FROM labels WHERE board_id=? ORDER BY name").all(routeParam(req.params.boardId));
  res.json({ data: { board, sections, tasks, labels } });
});
app.post("/api/v1/boards/:boardId/sections", auth, wrap((req: AuthRequest, res) => {
  const scope = boardScope(routeParam(req.params.boardId));
  if (!scope || !boardAllowed(routeParam(req.params.boardId), req.user!.id, "board.update")) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const p = z.object({ name: z.string().trim().min(1).max(80), color: z.string().optional(), isDone: z.boolean().optional(), wipLimit: z.number().int().positive().nullable().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION" } });
  const position = (db.prepare("SELECT COALESCE(MAX(position),-1)+1 p FROM sections WHERE board_id=?").get(routeParam(req.params.boardId)) as any).p;
  const id = randomUUID();
  db.prepare("INSERT INTO sections(id,board_id,name,color,position,is_done,wip_limit) VALUES(?,?,?,?,?,?,?)").run(id, routeParam(req.params.boardId), p.data.name, p.data.color || "#8992a6", position, p.data.isDone ? 1 : 0, p.data.wipLimit || null);
  log(req.user!.id, "section", id, "created", { name: p.data.name });
  res.status(201).json({ data: { id, ...p.data, position } });
}));
app.patch("/api/v1/sections/:sectionId", auth, wrap((req: AuthRequest, res) => {
  const section = db.prepare("SELECT * FROM sections WHERE id=?").get(routeParam(req.params.sectionId)) as any;
  if (!section || !boardAllowed(section.board_id, req.user!.id, "board.update")) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  const p = z.object({ name: z.string().trim().min(1).max(80).optional(), color: z.string().optional(), position: z.number().int().optional(), isDone: z.boolean().optional(), wipLimit: z.number().int().positive().nullable().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION" } });
  const map: Record<string, string> = { name: "name", color: "color", position: "position", isDone: "is_done", wipLimit: "wip_limit" };
  const entries = Object.entries(p.data);
  db.transaction(() => {
    if (entries.length) db.prepare(`UPDATE sections SET ${entries.map(([key]) => `${map[key]}=?`).join(",")} WHERE id=?`).run(...entries.map(([key, value]) => key === "isDone" ? (value ? 1 : 0) : value), section.id);
    if (p.data.isDone !== undefined) {
      db.prepare("UPDATE tasks SET completed_at=CASE WHEN ?=1 THEN COALESCE(completed_at,CURRENT_TIMESTAMP) ELSE NULL END WHERE section_id=? AND archived=0")
        .run(p.data.isDone ? 1 : 0, section.id);
    }
  })();
  res.json({ data: db.prepare("SELECT * FROM sections WHERE id=?").get(section.id) });
}));
app.post("/api/v1/boards/:boardId/labels", auth, wrap((req: AuthRequest, res) => {
  if (!boardAllowed(routeParam(req.params.boardId), req.user!.id, "board.update")) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const p = z.object({ name: z.string().trim().min(1).max(40), color: z.string().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION" } });
  const id = randomUUID();
  db.prepare("INSERT INTO labels(id,board_id,name,color) VALUES(?,?,?,?)").run(id, routeParam(req.params.boardId), p.data.name, p.data.color || "#8b7cf6");
  res.status(201).json({ data: { id, ...p.data } });
}));

app.post("/api/v1/boards/:boardId/tasks", auth, wrap((req: AuthRequest, res) => {
  const scope = boardScope(routeParam(req.params.boardId));
  if (!scope || !boardAllowed(routeParam(req.params.boardId), req.user!.id, "task.create")) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const p = z.object({ sectionId: z.string().uuid(), title: z.string().trim().min(1).max(200), description: z.string().max(10000).optional(), priority: z.enum(["lowest", "low", "normal", "high", "urgent", "critical"]).optional(), dueDate: z.string().nullable().optional(), startDate: z.string().nullable().optional(), estimatedHours: z.number().nonnegative().optional(), assigneeIds: z.array(z.string().uuid()).optional(), parentTaskId: z.string().uuid().nullable().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION", details: p.error.flatten() } });
  if (p.data.assigneeIds?.length && !can(req.user!.id, "task.assign", scope)) return res.status(403).json({ error: { code: "FORBIDDEN", message: "اجازه تخصیص وظیفه را ندارید." } });
  const targetSection = db.prepare("SELECT id,is_done FROM sections WHERE id=? AND board_id=?").get(p.data.sectionId, routeParam(req.params.boardId)) as { id: string; is_done: number } | undefined;
  if (!targetSection) return res.status(400).json({ error: { code: "INVALID_SECTION", message: "بخش انتخاب‌شده متعلق به این تابلو نیست." } });
  if (p.data.parentTaskId && !db.prepare("SELECT id FROM tasks WHERE id=? AND board_id=?").get(p.data.parentTaskId, routeParam(req.params.boardId))) return res.status(400).json({ error: { code: "INVALID_PARENT" } });
  for (const assigneeId of p.data.assigneeIds || []) if (!isWorkspaceMember(scope.workspaceId, assigneeId) && !db.prepare("SELECT 1 FROM team_members WHERE team_id=? AND user_id=?").get(scope.teamId, assigneeId)) return res.status(400).json({ error: { code: "INVALID_ASSIGNEE", message: "یکی از مسئولان انتخاب‌شده عضو این محدوده نیست." } });
  const id = randomUUID();
  const position = (db.prepare("SELECT COALESCE(MAX(position),-1)+1 p FROM tasks WHERE section_id=?").get(p.data.sectionId) as any).p;
  db.transaction(() => {
    db.prepare("INSERT INTO tasks(id,board_id,section_id,title,description,priority,due_date,start_date,estimated_hours,parent_task_id,created_by,position) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)")
      .run(id, routeParam(req.params.boardId), p.data.sectionId, p.data.title, p.data.description || "", p.data.priority || "normal", p.data.dueDate || null, p.data.startDate || null, p.data.estimatedHours ?? null, p.data.parentTaskId || null, req.user!.id, position);
    const addAssignee = db.prepare("INSERT OR IGNORE INTO task_assignees(task_id,user_id) VALUES(?,?)");
    (p.data.assigneeIds || []).forEach((uid) => addAssignee.run(id, uid));
    if (targetSection.is_done) db.prepare("UPDATE tasks SET completed_at=CURRENT_TIMESTAMP WHERE id=?").run(id);
  })();
  log(req.user!.id, "task", id, "created", { title: p.data.title });
  (p.data.assigneeIds || []).forEach((uid) => notify(uid, "وظیفه جدید به شما واگذار شد", p.data.title));
  notifyTeam(scope.teamId, req.user!.id, "وظیفه جدید ایجاد شد", p.data.title);
  res.status(201).json({ data: db.prepare(`${taskRowQuery("JOIN sections s ON s.id=t.section_id")} WHERE t.id=?`).get(id) });
}));
app.get("/api/v1/my/tasks", auth, (req: AuthRequest, res) => {
  const state = String(req.query.state || "all");
  const workspaceId = String(req.query.workspaceId || "");
  if (workspaceId && !isWorkspaceMember(workspaceId, req.user!.id)) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  if (workspaceId && !can(req.user!.id, "task.view", { workspaceId })) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const clauses = ["t.archived=0", "(EXISTS(SELECT 1 FROM task_assignees a WHERE a.task_id=t.id AND a.user_id=?) OR t.created_by=?)"];
  const params: unknown[] = [req.user!.id, req.user!.id];
  if (workspaceId) { clauses.push("tm.workspace_id=?"); params.push(workspaceId); }
  if (state === "open") clauses.push("s.is_done=0");
  if (state === "done") clauses.push("s.is_done=1");
  if (state === "overdue") clauses.push("t.due_date<date('now') AND s.is_done=0");
  const rows = db.prepare(`${taskRowQuery("JOIN sections s ON s.id=t.section_id JOIN boards b ON b.id=t.board_id JOIN teams tm ON tm.id=b.team_id JOIN workspace_members wm ON wm.workspace_id=tm.workspace_id AND wm.user_id=?", "b.name AS board_name,tm.name AS team_name,")} WHERE ${clauses.join(" AND ")} ORDER BY CASE WHEN t.due_date IS NULL THEN 1 ELSE 0 END,t.due_date,t.position LIMIT 250`).all(req.user!.id, ...params) as any[];
  res.json({ data: rows.filter((item) => boardAllowed(item.board_id, req.user!.id, "task.view")) });
});
app.get("/api/v1/tasks/:taskId", auth, (req: AuthRequest, res) => {
  const task = taskBoard(routeParam(req.params.taskId));
  if (!task || !boardAllowed(task.board_id, req.user!.id, "task.view")) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  const detail = db.prepare(`${taskRowQuery("JOIN sections s ON s.id=t.section_id")} WHERE t.id=?`).get(routeParam(req.params.taskId));
  const comments = db.prepare("SELECT c.*,u.name AS author,u.avatar_url FROM comments c JOIN users u ON u.id=c.user_id WHERE c.task_id=? ORDER BY c.created_at").all(routeParam(req.params.taskId));
  const subtasks = db.prepare("SELECT * FROM subtasks WHERE task_id=? ORDER BY position").all(routeParam(req.params.taskId));
  const assignees = db.prepare("SELECT u.id,u.name,u.email,u.avatar_url FROM task_assignees a JOIN users u ON u.id=a.user_id WHERE a.task_id=? ORDER BY u.name").all(routeParam(req.params.taskId));
  const activities = db.prepare("SELECT a.*,u.name AS actor_name FROM activity_logs a LEFT JOIN users u ON u.id=a.actor_id WHERE a.entity_type='task' AND a.entity_id=? ORDER BY a.created_at DESC LIMIT 25").all(routeParam(req.params.taskId));
  const childTasks = db.prepare(`${taskRowQuery("JOIN sections s ON s.id=t.section_id")} WHERE t.parent_task_id=? AND t.archived=0 ORDER BY t.position,t.created_at`).all(routeParam(req.params.taskId));
  res.json({ data: { task: detail, comments, subtasks, assignees, activities, childTasks } });
});
app.patch("/api/v1/tasks/:taskId", auth, wrap((req: AuthRequest, res) => {
  const task = taskBoard(routeParam(req.params.taskId));
  if (!task || !boardAllowed(task.board_id, req.user!.id, "task.update")) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  const p = z.object({ title: z.string().trim().min(1).max(200).optional(), description: z.string().max(10000).optional(), priority: z.enum(["lowest", "low", "normal", "high", "urgent", "critical"]).optional(), dueDate: z.string().nullable().optional(), startDate: z.string().nullable().optional(), sectionId: z.string().uuid().optional(), position: z.number().int().optional(), archived: z.boolean().optional(), assigneeIds: z.array(z.string().uuid()).optional(), estimatedHours: z.number().nonnegative().nullable().optional(), actualHours: z.number().nonnegative().nullable().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION", details: p.error.flatten() } });
  if (p.data.sectionId && !db.prepare("SELECT id FROM sections WHERE id=? AND board_id=?").get(p.data.sectionId, task.board_id)) return res.status(400).json({ error: { code: "INVALID_SECTION" } });
  if (p.data.sectionId && p.data.sectionId !== task.section_id && !can(req.user!.id, "task.move", { workspaceId: task.workspace_id, teamId: task.team_id, boardId: task.board_id })) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  if (p.data.position !== undefined && !can(req.user!.id, "task.move", { workspaceId: task.workspace_id, teamId: task.team_id, boardId: task.board_id })) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  if (p.data.assigneeIds !== undefined && !can(req.user!.id, "task.assign", { workspaceId: task.workspace_id, teamId: task.team_id, boardId: task.board_id })) return res.status(403).json({ error: { code: "FORBIDDEN", message: "اجازه تخصیص وظیفه را ندارید." } });
  const map: Record<string, string> = { title: "title", description: "description", priority: "priority", dueDate: "due_date", startDate: "start_date", archived: "archived", estimatedHours: "estimated_hours", actualHours: "actual_hours" };
  const entries = Object.entries(p.data).filter(([key]) => !["assigneeIds", "sectionId", "position"].includes(key));
  const nextSectionId = p.data.sectionId || task.section_id;
  const shouldReorder = (p.data.sectionId !== undefined && p.data.sectionId !== task.section_id) || p.data.position !== undefined;
  db.transaction(() => {
    if (entries.length) db.prepare(`UPDATE tasks SET ${entries.map(([key]) => `${map[key]}=?`).join(",")},updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(...entries.map(([key, value]) => key === "archived" ? (value ? 1 : 0) : value), task.id);
    if (shouldReorder) {
      const targetSection = db.prepare("SELECT is_done FROM sections WHERE id=?").get(nextSectionId) as { is_done: number };
      db.prepare("UPDATE tasks SET completed_at=CASE WHEN ?=1 THEN COALESCE(completed_at,CURRENT_TIMESTAMP) ELSE NULL END WHERE id=?")
        .run(targetSection.is_done, task.id);
      const targetRows = db.prepare("SELECT id FROM tasks WHERE section_id=? AND id<>? AND archived=0 ORDER BY position,created_at").all(nextSectionId, task.id) as Array<{ id: string }>;
      const targetIds = targetRows.map((row) => row.id);
      const insertAt = p.data.position === undefined ? targetIds.length : Math.max(0, Math.min(p.data.position, targetIds.length));
      targetIds.splice(insertAt, 0, task.id);
      const reorderTarget = db.prepare("UPDATE tasks SET section_id=?,position=?,updated_at=CURRENT_TIMESTAMP WHERE id=?");
      targetIds.forEach((id, index) => reorderTarget.run(nextSectionId, index, id));
      if (nextSectionId !== task.section_id) {
        const sourceRows = db.prepare("SELECT id FROM tasks WHERE section_id=? AND id<>? AND archived=0 ORDER BY position,created_at").all(task.section_id, task.id) as Array<{ id: string }>;
        const reorderSource = db.prepare("UPDATE tasks SET position=? WHERE id=?");
        sourceRows.forEach((row, index) => reorderSource.run(index, row.id));
      }
    }
    if (p.data.assigneeIds) {
      for (const uid of p.data.assigneeIds) if (!isWorkspaceMember(task.workspace_id, uid) && !db.prepare("SELECT 1 FROM team_members WHERE team_id=? AND user_id=?").get(task.team_id, uid)) throw new Error("INVALID_ASSIGNEE");
      db.prepare("DELETE FROM task_assignees WHERE task_id=?").run(task.id);
      const add = db.prepare("INSERT INTO task_assignees(task_id,user_id) VALUES(?,?)");
      p.data.assigneeIds.forEach((uid) => add.run(task.id, uid));
    }
  })();
  if (p.data.assigneeIds) p.data.assigneeIds.forEach((uid) => notify(uid, "مسئولیت یک وظیفه به‌روزرسانی شد", task.title));
  log(req.user!.id, "task", task.id, "updated", p.data as any);
  if (p.data.sectionId && p.data.sectionId !== task.section_id) notifyTeam(task.team_id, req.user!.id, "وضعیت یک وظیفه تغییر کرد", task.title);
  res.json({ data: db.prepare(`${taskRowQuery("JOIN sections s ON s.id=t.section_id")} WHERE t.id=?`).get(task.id) });
}));
app.delete("/api/v1/tasks/:taskId", auth, (req: AuthRequest, res) => {
  const task = taskBoard(routeParam(req.params.taskId));
  if (!task || !boardAllowed(task.board_id, req.user!.id, "task.archive")) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  db.prepare("UPDATE tasks SET archived=1,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(routeParam(req.params.taskId));
  log(req.user!.id, "task", routeParam(req.params.taskId), "archived");
  res.status(204).end();
});
app.post("/api/v1/tasks/:taskId/comments", auth, wrap((req: AuthRequest, res) => {
  const task = taskBoard(routeParam(req.params.taskId));
  if (!task || !boardAllowed(task.board_id, req.user!.id, "task.comment")) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  const p = z.object({ body: z.string().trim().min(1).max(5000) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION" } });
  const id = randomUUID();
  db.prepare("INSERT INTO comments(id,task_id,user_id,body) VALUES(?,?,?,?)").run(id, routeParam(req.params.taskId), req.user!.id, p.data.body);
  log(req.user!.id, "task", routeParam(req.params.taskId), "commented", { commentId: id });
  const assignees = db.prepare("SELECT user_id FROM task_assignees WHERE task_id=? AND user_id<>?").all(routeParam(req.params.taskId), req.user!.id) as any[];
  assignees.forEach((row) => notify(row.user_id, "نظر جدید در یک وظیفه", task.title));
  notifyTeam(task.team_id, req.user!.id, "نظر جدید ثبت شد", task.title);
  res.status(201).json({ data: { id, ...p.data } });
}));
app.get("/api/v1/tasks/:taskId/comments", auth, (req: AuthRequest, res) => {
  const task = taskBoard(routeParam(req.params.taskId));
  if (!task || !boardAllowed(task.board_id, req.user!.id, "task.view")) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  res.json({ data: db.prepare("SELECT c.*,u.name AS author,u.avatar_url FROM comments c JOIN users u ON u.id=c.user_id WHERE c.task_id=? ORDER BY c.created_at").all(routeParam(req.params.taskId)) });
});
app.post("/api/v1/tasks/:taskId/subtasks", auth, wrap((req: AuthRequest, res) => {
  const task = taskBoard(routeParam(req.params.taskId));
  if (!task || !boardAllowed(task.board_id, req.user!.id, "task.update")) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const p = z.object({ title: z.string().trim().min(1).max(200) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION" } });
  const id = randomUUID();
  const position = (db.prepare("SELECT COALESCE(MAX(position),-1)+1 p FROM subtasks WHERE task_id=?").get(task.id) as any).p;
  db.prepare("INSERT INTO subtasks(id,task_id,title,position) VALUES(?,?,?,?)").run(id, task.id, p.data.title, position);
  log(req.user!.id, "task", task.id, "subtask_created", { subtaskId: id });
  res.status(201).json({ data: { id, task_id: task.id, ...p.data, done: 0, position } });
}));
app.patch("/api/v1/subtasks/:subtaskId", auth, wrap((req: AuthRequest, res) => {
  const subtask = db.prepare("SELECT st.*,t.board_id,t.id AS parent_id FROM subtasks st JOIN tasks t ON t.id=st.task_id WHERE st.id=?").get(routeParam(req.params.subtaskId)) as any;
  if (!subtask || !boardAllowed(subtask.board_id, req.user!.id, "task.update")) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  const p = z.object({ title: z.string().trim().min(1).max(200).optional(), done: z.boolean().optional(), position: z.number().int().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION" } });
  const entries = Object.entries(p.data);
  if (entries.length) db.prepare(`UPDATE subtasks SET ${entries.map(([key]) => `${key}=?`).join(",")} WHERE id=?`).run(...entries.map(([key, value]) => key === "done" ? (value ? 1 : 0) : value), subtask.id);
  log(req.user!.id, "task", subtask.parent_id, "subtask_updated", { subtaskId: subtask.id, ...p.data });
  res.json({ data: db.prepare("SELECT * FROM subtasks WHERE id=?").get(subtask.id) });
}));
app.delete("/api/v1/subtasks/:subtaskId", auth, (req: AuthRequest, res) => {
  const subtask = db.prepare("SELECT st.id,st.task_id,t.board_id FROM subtasks st JOIN tasks t ON t.id=st.task_id WHERE st.id=?").get(routeParam(req.params.subtaskId)) as any;
  if (!subtask || !boardAllowed(subtask.board_id, req.user!.id, "task.update")) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  db.prepare("DELETE FROM subtasks WHERE id=?").run(subtask.id);
  res.status(204).end();
});

app.get("/api/v1/teams/:teamId/members", auth, (req: AuthRequest, res) => {
  if (!isTeamMember(routeParam(req.params.teamId), req.user!.id)) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  const members = db.prepare("SELECT u.id,u.name,u.email,u.title,tm.role FROM team_members tm JOIN users u ON u.id=tm.user_id WHERE tm.team_id=? ORDER BY u.name").all(routeParam(req.params.teamId));
  res.json({ data: members });
});
app.post("/api/v1/teams/:teamId/members", auth, wrap((req: AuthRequest, res) => {
  const scope = teamScope(routeParam(req.params.teamId));
  if (!scope || !can(req.user!.id, "team.manage_members", scope)) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const p = z.object({ email: z.string().trim().email(), role: z.enum(["team_admin", "project_manager", "member", "viewer", "guest"]).default("member") }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: { code: "VALIDATION" } });
  const user = db.prepare("SELECT id,name,email,title FROM users WHERE email=?").get(p.data.email) as any;
  if (!user) return res.status(404).json({ error: { code: "USER_NOT_FOUND" } });
  db.prepare("INSERT INTO team_members(team_id,user_id,role) VALUES(?,?,?) ON CONFLICT(team_id,user_id) DO UPDATE SET role=excluded.role").run(routeParam(req.params.teamId), user.id, p.data.role);
  notify(user.id, "به یک تیم اضافه شدید", "دسترسی تیمی شما به‌روزرسانی شد.");
  res.status(201).json({ data: { ...user, role: p.data.role } });
}));

app.get("/api/v1/search", auth, (req: AuthRequest, res) => {
  const q = String(req.query.q || "").trim();
  if (q.length < 2) return res.json({ data: [] });
  const rows = db.prepare(`${taskRowQuery("JOIN sections s ON s.id=t.section_id JOIN boards b ON b.id=t.board_id JOIN teams tm ON tm.id=b.team_id JOIN workspace_members wm ON wm.workspace_id=tm.workspace_id AND wm.user_id=?", "b.name AS board_name,tm.name AS team_name,")} WHERE t.archived=0 AND (t.title LIKE ? OR t.description LIKE ?) ORDER BY t.updated_at DESC LIMIT 50`)
    .all(req.user!.id, `%${q}%`, `%${q}%`) as any[];
  res.json({ data: rows.filter((item) => boardAllowed(item.board_id, req.user!.id, "task.view")) });
});
app.get("/api/v1/notifications", auth, (req: AuthRequest, res) => {
  const unreadOnly = String(req.query.unread || "") === "true";
  const rows = db.prepare(`SELECT * FROM notifications WHERE user_id=? ${unreadOnly ? "AND read_at IS NULL" : ""} ORDER BY created_at DESC LIMIT 100`).all(req.user!.id);
  res.json({ data: rows });
});
app.patch("/api/v1/notifications/read-all", auth, (req: AuthRequest, res) => {
  const result = db.prepare("UPDATE notifications SET read_at=CURRENT_TIMESTAMP WHERE user_id=? AND read_at IS NULL").run(req.user!.id);
  res.json({ data: { updated: result.changes } });
});
app.patch("/api/v1/notifications/:id/read", auth, (req: AuthRequest, res) => {
  const result = db.prepare("UPDATE notifications SET read_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?").run(routeParam(req.params.id), req.user!.id);
  res.json({ data: { updated: result.changes } });
});
app.delete("/api/v1/notifications/:id", auth, (req: AuthRequest, res) => {
  db.prepare("DELETE FROM notifications WHERE id=? AND user_id=?").run(routeParam(req.params.id), req.user!.id);
  res.status(204).end();
});
app.get("/api/v1/activity", auth, (req: AuthRequest, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 40));
  const workspaceId = String(req.query.workspaceId || "");
  if (workspaceId && !isWorkspaceMember(workspaceId, req.user!.id)) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  if (workspaceId && !can(req.user!.id, "activity.view", { workspaceId })) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const rows = workspaceId
    ? db.prepare(`SELECT a.*,u.name AS actor_name FROM activity_logs a LEFT JOIN users u ON u.id=a.actor_id
        WHERE ((a.entity_type='task' AND EXISTS(SELECT 1 FROM tasks t JOIN boards b ON b.id=t.board_id JOIN teams tm ON tm.id=b.team_id WHERE t.id=a.entity_id AND tm.workspace_id=?))
          OR (a.entity_type='workspace' AND a.entity_id=?)) ORDER BY a.created_at DESC LIMIT ?`).all(workspaceId, workspaceId, limit)
    : db.prepare(`SELECT a.*,u.name AS actor_name FROM activity_logs a LEFT JOIN users u ON u.id=a.actor_id
        WHERE (a.entity_type='task' AND EXISTS(SELECT 1 FROM tasks t JOIN boards b ON b.id=t.board_id JOIN teams tm ON tm.id=b.team_id JOIN workspace_members wm ON wm.workspace_id=tm.workspace_id WHERE t.id=a.entity_id AND wm.user_id=?))
          OR (a.entity_type='workspace' AND EXISTS(SELECT 1 FROM workspace_members wm WHERE wm.workspace_id=a.entity_id AND wm.user_id=?))
        ORDER BY a.created_at DESC LIMIT ?`).all(req.user!.id, req.user!.id, limit);
  res.json({ data: rows });
});
app.get("/api/v1/reports/summary", auth, (req: AuthRequest, res) => {
  const workspaceId = String(req.query.workspaceId || "");
  if (workspaceId && !isWorkspaceMember(workspaceId, req.user!.id)) return res.status(404).json({ error: { code: "NOT_FOUND" } });
  if (workspaceId && !can(req.user!.id, "reports.view", { workspaceId })) return res.status(403).json({ error: { code: "FORBIDDEN" } });
  const scopeSql = workspaceId ? "AND tm.workspace_id=?" : "";
  const params = workspaceId ? [req.user!.id, workspaceId] : [req.user!.id];
  const totals = db.prepare(`SELECT COUNT(*) AS total,
    SUM(CASE WHEN s.is_done=1 THEN 1 ELSE 0 END) AS completed,
    SUM(CASE WHEN s.is_done=0 THEN 1 ELSE 0 END) AS open,
    SUM(CASE WHEN t.due_date<date('now') AND s.is_done=0 THEN 1 ELSE 0 END) AS overdue,
    SUM(CASE WHEN t.priority IN ('urgent','critical') AND s.is_done=0 THEN 1 ELSE 0 END) AS critical,
    SUM(CASE WHEN NOT EXISTS(SELECT 1 FROM task_assignees a WHERE a.task_id=t.id) THEN 1 ELSE 0 END) AS unassigned
    FROM tasks t JOIN sections s ON s.id=t.section_id JOIN boards b ON b.id=t.board_id JOIN teams tm ON tm.id=b.team_id JOIN workspace_members wm ON wm.workspace_id=tm.workspace_id AND wm.user_id=?
    WHERE t.archived=0 ${scopeSql}`).get(...params) as any;
  const byPriority = db.prepare(`SELECT t.priority AS name,COUNT(*) AS value FROM tasks t JOIN boards b ON b.id=t.board_id JOIN teams tm ON tm.id=b.team_id JOIN workspace_members wm ON wm.workspace_id=tm.workspace_id AND wm.user_id=? WHERE t.archived=0 ${scopeSql} GROUP BY t.priority ORDER BY value DESC`).all(...params);
  const byStatus = db.prepare(`SELECT s.name,COUNT(t.id) AS value FROM sections s JOIN boards b ON b.id=s.board_id JOIN teams tm ON tm.id=b.team_id JOIN workspace_members wm ON wm.workspace_id=tm.workspace_id AND wm.user_id=? LEFT JOIN tasks t ON t.section_id=s.id AND t.archived=0 WHERE 1=1 ${workspaceId ? "AND tm.workspace_id=?" : ""} GROUP BY s.id,s.name,s.position ORDER BY s.position`).all(...params);
  const workload = db.prepare(`SELECT u.id,u.name,COUNT(DISTINCT a.task_id) AS assigned, SUM(CASE WHEN s.is_done=1 THEN 1 ELSE 0 END) AS completed
    FROM users u JOIN task_assignees a ON a.user_id=u.id JOIN tasks t ON t.id=a.task_id JOIN sections s ON s.id=t.section_id JOIN boards b ON b.id=t.board_id JOIN teams tm ON tm.id=b.team_id JOIN workspace_members wm ON wm.workspace_id=tm.workspace_id AND wm.user_id=? WHERE t.archived=0 ${scopeSql} GROUP BY u.id,u.name ORDER BY assigned DESC LIMIT 10`).all(...params);
  const timeline = db.prepare(`SELECT date(t.completed_at) AS day,COUNT(*) AS value FROM tasks t JOIN boards b ON b.id=t.board_id JOIN teams tm ON tm.id=b.team_id JOIN workspace_members wm ON wm.workspace_id=tm.workspace_id AND wm.user_id=? WHERE t.archived=0 AND t.completed_at IS NOT NULL AND t.completed_at>=date('now','-13 days') ${scopeSql} GROUP BY date(t.completed_at) ORDER BY day`).all(...params);
  const teamPerformance = db.prepare(`SELECT tm2.name,COUNT(t.id) AS total,SUM(CASE WHEN s.is_done=1 THEN 1 ELSE 0 END) AS completed FROM teams tm2 LEFT JOIN boards b ON b.team_id=tm2.id LEFT JOIN tasks t ON t.board_id=b.id AND t.archived=0 LEFT JOIN sections s ON s.id=t.section_id JOIN workspace_members wm ON wm.workspace_id=tm2.workspace_id AND wm.user_id=? WHERE 1=1 ${workspaceId ? "AND tm2.workspace_id=?" : ""} GROUP BY tm2.id,tm2.name ORDER BY total DESC`).all(...params);
  res.json({ data: { totals, byPriority, byStatus, workload, timeline, teamPerformance } });
});
app.get("/api/v1/reports/export.csv", auth, (req: AuthRequest, res) => {
  const workspaceId = String(req.query.workspaceId || "");
  if (workspaceId && !isWorkspaceMember(workspaceId, req.user!.id)) return res.status(404).end();
  if (workspaceId && !can(req.user!.id, "reports.view", { workspaceId })) return res.status(403).end();
  const rows = db.prepare(`SELECT t.title,t.priority,s.name AS status,t.due_date,u.name AS creator,b.name AS board,tm.name AS team FROM tasks t JOIN sections s ON s.id=t.section_id JOIN users u ON u.id=t.created_by JOIN boards b ON b.id=t.board_id JOIN teams tm ON tm.id=b.team_id JOIN workspace_members wm ON wm.workspace_id=tm.workspace_id AND wm.user_id=? WHERE t.archived=0 ${workspaceId ? "AND tm.workspace_id=?" : ""} ORDER BY t.created_at DESC`).all(...(workspaceId ? [req.user!.id, workspaceId] : [req.user!.id])) as any[];
  const escape = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const csv = ["Task,Priority,Status,Due date,Creator,Board,Team", ...rows.map((r) => [r.title, r.priority, r.status, r.due_date, r.creator, r.board, r.team].map(escape).join(","))].join("\r\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", "attachment; filename=task-report.csv");
  res.send("\uFEFF" + csv);
});

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  const message = err?.message === "INVALID_ASSIGNEE" ? "یکی از مسئولان انتخاب‌شده عضو این محدوده نیست." : "خطای داخلی سرور رخ داد.";
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message } });
});
export { app };
