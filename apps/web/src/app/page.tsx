"use client";

import { useCallback, useEffect, useMemo, useState, type DragEvent, type FormEvent } from "react";
import {
  Activity, AlertCircle, Archive, ArrowDown, ArrowUpRight, BarChart3, Bell, CalendarDays, Check,
  CheckCircle2, CheckSquare, ChevronDown, ChevronLeft, ChevronRight, Circle, CircleDot,
  Clock3, Columns3, Crown, Download, Filter, FolderKanban, Globe, GripVertical, Inbox,
  LayoutDashboard, List, LogOut, Menu, MessageSquare, Moon, MoreHorizontal, Plus, Search,
  Send, Settings, ShieldCheck, SlidersHorizontal, Sparkles, Sun, Trash2, UserPlus, Pencil,
  Users, X, Zap, ListChecks,
} from "lucide-react";

const API = process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === "production" ? "/api/v1" : "http://localhost:4000/api/v1");

type User = { id: string; name: string; email: string; role?: string; title?: string };
type Workspace = { id: string; name: string; description?: string; role?: string };
type Team = { id: string; name: string; description?: string; color?: string; parent_team_id?: string | null; parent_name?: string; board_count?: number; member_count?: number };
type Board = { id: string; team_id: string; name: string; description?: string; parent_board_id?: string | null; task_count?: number; parent_name?: string };
type Section = { id: string; name: string; position: number; color: string; is_done?: number; wip_limit?: number | null };
type Task = {
  id: string; board_id?: string; parent_task_id?: string | null; title: string; description?: string; priority: string; section_id: string; section_name?: string;
  section_color?: string; is_done?: number; due_date?: string | null; start_date?: string | null;
  assignee_ids?: string | null; assignee_names?: string | null; comments_count?: number;
  subtasks_count?: number; subtasks_done?: number; creator_name?: string; board_name?: string;
  team_name?: string; estimated_hours?: number | null;
};
type Notification = { id: string; title: string; body?: string; read_at?: string | null; created_at: string };
type Member = { id: string; name: string; email: string; title?: string; role: string; joined_at?: string; permissions?: Record<string, boolean>; permissionOverrides?: Array<{ permission: string; allowed: number }> };
type View = "overview" | "all-tasks" | "my-tasks" | "inbox" | "calendar" | "boards" | "teams" | "members" | "reports" | "activity" | "settings";
type Modal = "workspace" | "team" | "board" | "task" | "member" | "section" | null;

async function request<T = any>(token: string, path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const json = response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json?.error?.message || json?.error?.code || "درخواست ناموفق بود.");
  return json.data as T;
}

const faPriority: Record<string, string> = { lowest: "خیلی کم", low: "کم", normal: "معمولی", high: "زیاد", urgent: "فوری", critical: "بحرانی" };
const enPriority: Record<string, string> = { lowest: "Lowest", low: "Low", normal: "Normal", high: "High", urgent: "Urgent", critical: "Critical" };
const faRoles: Record<string, string> = { owner: "مالک", admin: "مدیر", workspace_admin: "مدیر فضای کاری", manager: "مدیر", team_admin: "مدیر تیم", project_manager: "مدیر پروژه", board_admin: "مدیر تابلو", member: "عضو", viewer: "مشاهده‌گر", guest: "مهمان" };
const enRoles: Record<string, string> = { owner: "Owner", admin: "Admin", workspace_admin: "Workspace admin", manager: "Manager", team_admin: "Team admin", project_manager: "Project manager", board_admin: "Board admin", member: "Member", viewer: "Viewer", guest: "Guest" };
const permissionGroups = [
  { title: "فضای کاری", items: ["workspace.view", "workspace.update", "workspace.delete", "workspace.manage_members"] },
  { title: "تیم‌ها", items: ["team.view", "team.create", "team.update", "team.delete", "team.manage_members"] },
  { title: "تابلوها", items: ["board.view", "board.create", "board.update", "board.delete", "board.manage_members"] },
  { title: "وظایف", items: ["task.view", "task.create", "task.update", "task.delete", "task.assign", "task.move", "task.comment", "task.attach", "task.archive"] },
  { title: "گزارش و مدیریت", items: ["reports.view", "activity.view", "settings.manage"] },
];
const permissionLabelsEn: Record<string, string> = {
  "workspace.view": "View workspace", "workspace.update": "Edit workspace", "workspace.delete": "Delete workspace", "workspace.manage_members": "Manage workspace members",
  "team.view": "View teams", "team.create": "Create teams", "team.update": "Edit teams", "team.delete": "Delete teams", "team.manage_members": "Manage team members",
  "board.view": "View boards", "board.create": "Create boards", "board.update": "Edit boards", "board.delete": "Delete boards", "board.manage_members": "Manage board members",
  "task.view": "View tasks", "task.create": "Create tasks", "task.update": "Edit tasks", "task.delete": "Delete tasks", "task.assign": "Assign tasks", "task.move": "Move tasks", "task.comment": "Comment on tasks", "task.attach": "Attach files", "task.archive": "Archive tasks",
  "reports.view": "View reports", "activity.view": "View activity history", "settings.manage": "Manage settings",
};
const permissionLabels: Record<string, string> = {
  "workspace.view": "مشاهده فضای کاری", "workspace.update": "ویرایش فضای کاری", "workspace.delete": "حذف فضای کاری", "workspace.manage_members": "مدیریت اعضای فضای کاری",
  "team.view": "مشاهده تیم‌ها", "team.create": "ایجاد تیم", "team.update": "ویرایش تیم", "team.delete": "حذف تیم", "team.manage_members": "مدیریت اعضای تیم",
  "board.view": "مشاهده تابلوها", "board.create": "ایجاد تابلو", "board.update": "ویرایش تابلو", "board.delete": "حذف تابلو", "board.manage_members": "مدیریت اعضای تابلو",
  "task.view": "مشاهده وظایف", "task.create": "ایجاد وظیفه", "task.update": "ویرایش وظیفه", "task.delete": "حذف وظیفه", "task.assign": "تخصیص وظیفه", "task.move": "جابجایی وظیفه", "task.comment": "ثبت دیدگاه", "task.attach": "افزودن فایل", "task.archive": "بایگانی وظیفه",
  "reports.view": "مشاهده گزارش‌ها", "activity.view": "مشاهده تاریخچه فعالیت", "settings.manage": "مدیریت تنظیمات",
};

function BrandMark({ large = false }: { large?: boolean }) {
  return <div className={`brand-mark ${large ? "brand-mark-large" : ""}`} aria-label="MR logo">
    <svg viewBox="0 0 64 64" role="img" aria-hidden="true">
      <defs><linearGradient id="mr-gradient" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#b9adff"/><stop offset=".55" stopColor="#8173ef"/><stop offset="1" stopColor="#5a4bd0"/></linearGradient></defs>
      <path d="M10 46V17l15 19 8-11 0 21" fill="none" stroke="url(#mr-gradient)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M39 46V18h8c7 0 10 4 10 9 0 5-3 8-8 9l8 10" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  </div>;
}
function Avatar({ name, size = "md" }: { name?: string; size?: "sm" | "md" | "lg" }) {
  const initials = (name || "MR").trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();
  return <span className={`avatar avatar-${size}`}>{initials || "MR"}</span>;
}
function formatDate(value?: string | null, locale = "fa") {
  if (!value) return "بدون موعد";
  const parsed = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-US", { month: "short", day: "numeric" }).format(parsed);
}
function isLate(task: Task) { return !!task.due_date && task.due_date < new Date().toISOString().slice(0, 10) && !task.is_done; }

export default function Home() {
  const [token, setToken] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authName, setAuthName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [team, setTeam] = useState<Team | null>(null);
  const [boards, setBoards] = useState<Board[]>([]);
  const [allBoards, setAllBoards] = useState<Board[]>([]);
  const [board, setBoard] = useState<Board | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [workspaceTasks, setWorkspaceTasks] = useState<Task[]>([]);
  const [theme, setTheme] = useState("light");
  const [locale, setLocale] = useState("fa");
  const [view, setView] = useState<View>("overview");
  const [boardMode, setBoardMode] = useState<"board" | "list">("board");
  const [query, setQuery] = useState("");
  const [boardSearch, setBoardSearch] = useState("");
  const [globalResults, setGlobalResults] = useState<Task[]>([]);
  const [showSearch, setShowSearch] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [dueFilter, setDueFilter] = useState("all");
  const [stateFilter, setStateFilter] = useState("all");
  const [modal, setModal] = useState<Modal>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [openNavGroup, setOpenNavGroup] = useState("work");
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [permissions, setPermissions] = useState<Record<string, boolean>>({});
  const [report, setReport] = useState<any>(null);
  const [activity, setActivity] = useState<any[]>([]);
  const [myTasks, setMyTasks] = useState<Task[]>([]);
  const [taskHubFilter, setTaskHubFilter] = useState<"all" | "overdue" | "today" | "unassigned" | "urgent">("all");
  const [taskHubSearch, setTaskHubSearch] = useState("");
  const [taskDetail, setTaskDetail] = useState<any>(null);
  const [taskPanel, setTaskPanel] = useState(false);
  const [taskEditMode, setTaskEditMode] = useState(false);
  const [taskEditForm, setTaskEditForm] = useState({ title: "", description: "" });
  const [comment, setComment] = useState("");
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [calendarDate, setCalendarDate] = useState(new Date());
  const [expandedTeams, setExpandedTeams] = useState<string[]>([]);
  const [expandedBoards, setExpandedBoards] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [permissionEdit, setPermissionEdit] = useState<Member | null>(null);
  const [permissionDraft, setPermissionDraft] = useState<Record<string, boolean>>({});
  const t = (fa: string, en: string) => locale === "fa" ? fa : en;

  const unreadCount = useMemo(() => notifications.filter((item) => !item.read_at).length, [notifications]);
  // The dashboard numbers are workspace-wide, not limited to the currently selected board.
  const stats = useMemo(() => {
    const done = workspaceTasks.filter((item) => item.is_done).length;
    return {
      total: workspaceTasks.length,
      done,
      open: workspaceTasks.length - done,
      late: workspaceTasks.filter(isLate).length,
      critical: workspaceTasks.filter((item) => ["urgent", "critical"].includes(item.priority)).length,
      unassigned: workspaceTasks.filter((item) => !(item.assignee_ids || "").trim()).length,
      today: workspaceTasks.filter((item) => item.due_date === new Date().toISOString().slice(0, 10) && !item.is_done).length,
    };
  }, [workspaceTasks]);
  const taskHubRows = useMemo(() => workspaceTasks.filter((task) => {
    if (taskHubFilter === "overdue" && !isLate(task)) return false;
    if (taskHubFilter === "today" && (task.due_date !== new Date().toISOString().slice(0, 10) || task.is_done)) return false;
    if (taskHubFilter === "unassigned" && (task.assignee_ids || "").trim()) return false;
    if (taskHubFilter === "urgent" && !["urgent", "critical"].includes(task.priority)) return false;
    const term = taskHubSearch.trim().toLowerCase();
    if (term && !`${task.title} ${task.description || ""} ${task.board_name || ""} ${task.team_name || ""}`.toLowerCase().includes(term)) return false;
    return true;
  }), [workspaceTasks, taskHubFilter, taskHubSearch]);
  const reportTimeline = useMemo(() => {
    const values = new Map<string, number>((report?.timeline || []).map((item: any) => [item.day, Number(item.value || 0)] as [string, number]));
    const today = new Date();
    const rows: Array<{ day: string; value: number }> = [];
    for (let offset = 13; offset >= 0; offset--) {
      const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset));
      const day = date.toISOString().slice(0, 10);
      rows.push({ day, value: values.get(day) || 0 });
    }
    return rows;
  }, [report]);
  const filteredTasks = useMemo(() => tasks.filter((task) => {
    if (priorityFilter !== "all" && task.priority !== priorityFilter) return false;
    if (assigneeFilter !== "all" && !(task.assignee_ids || "").split(",").includes(assigneeFilter)) return false;
    if (dueFilter === "overdue" && !isLate(task)) return false;
    if (dueFilter === "today" && task.due_date !== new Date().toISOString().slice(0, 10)) return false;
    if (dueFilter === "week" && (!task.due_date || task.due_date < new Date().toISOString().slice(0, 10) || task.due_date > new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10))) return false;
    if (stateFilter === "open" && task.is_done) return false;
    if (stateFilter === "done" && !task.is_done) return false;
    if (boardSearch.trim() && !`${task.title} ${task.description || ""}`.toLowerCase().includes(boardSearch.trim().toLowerCase())) return false;
    return true;
  }), [tasks, priorityFilter, assigneeFilter, dueFilter, stateFilter, boardSearch]);

  const loadNotifications = useCallback(async (authToken: string) => {
    try { setNotifications(await request<Notification[]>(authToken, "/notifications")); } catch { /* remain usable if notifications are unavailable */ }
  }, []);
  const loadWorkspace = useCallback(async (authToken: string, selected: Workspace) => {
    try {
      const [teamRows, permRows, summary, memberData, taskRows] = await Promise.all([
        request<Team[]>(authToken, `/workspaces/${selected.id}/teams`),
        request<Record<string, boolean>>(authToken, `/workspaces/${selected.id}/my-permissions`),
        request<any>(authToken, `/workspaces/${selected.id}/summary`),
        request<any>(authToken, `/workspaces/${selected.id}/members`),
        request<Task[]>(authToken, `/workspaces/${selected.id}/tasks`),
      ]);
      const boardGroups = await Promise.all(teamRows.map((teamItem) => request<Board[]>(authToken, `/teams/${teamItem.id}/boards`).catch(() => [])));
      const boardRows = boardGroups.flat();
      setAllBoards(boardRows);
      setMembers(memberData.members || []); setInvitations(memberData.invitations || []); setWorkspaceTasks(taskRows || []);
      setTeams(teamRows); setPermissions(permRows); setReport((current: any) => current || { totals: summary });
      setTeam((current) => teamRows.find((item) => item.id === current?.id) || teamRows[0] || null);
      // Keep the hierarchy focused: expand only the first team until the user explores it.
      setExpandedTeams(teamRows[0] ? [teamRows[0].id] : []);
      setExpandedBoards([]);
    } catch (e: any) { setError(e.message); }
  }, []);
  const loadBoard = useCallback(async (authToken: string, selected: Board) => {
    try {
      const data = await request<any>(authToken, `/boards/${selected.id}`);
      setSections(data.sections || []); setTasks(data.tasks || []);
      setExpandedBoards((current) => current.includes(selected.id) ? current : [...current, selected.id]);
    } catch (e: any) { setError(e.message); }
  }, []);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>(".global-search input")?.focus();
      }
      if (event.key === "Escape") { setShowSearch(false); setNotificationOpen(false); setModal(null); setTaskPanel(false); setPermissionEdit(null); setMobileSidebar(false); }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);
  useEffect(() => {
    const savedToken = localStorage.getItem("mr-task-token") || "";
    const savedTheme = localStorage.getItem("mr-task-theme") || "light";
    const savedLocale = localStorage.getItem("mr-task-locale") || "fa";
    setTheme(savedTheme); setLocale(savedLocale);
    document.documentElement.dataset.theme = savedTheme;
    document.documentElement.dir = savedLocale === "fa" ? "rtl" : "ltr";
    document.documentElement.lang = savedLocale;
    if (savedToken) setToken(savedToken);
    if (new URLSearchParams(window.location.search).get("invite")) { setAuthOpen(true); setAuthMode("register"); }
  }, []);

  useEffect(() => {
    if (!token) return;
    const refresh = () => {
      if (document.visibilityState === "visible") loadNotifications(token);
    };
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [token, loadNotifications]);
  useEffect(() => {
    if (!token) return;
    let alive = true;
    Promise.all([request<User>(token, "/me"), request<Workspace[]>(token, "/workspaces")]).then(([currentUser, rows]) => {
      if (!alive) return;
      setUser(currentUser); setWorkspaces(rows);
      setWorkspace((current) => rows.find((item) => item.id === current?.id) || rows[0] || null);
      loadNotifications(token);
    }).catch((e: any) => {
      if (!alive) return;
      setError(e.message); setToken(""); setUser(null); localStorage.removeItem("mr-task-token");
    });
    return () => { alive = false; };
  }, [token, loadNotifications]);
  useEffect(() => {
    if (!token || typeof window === "undefined") return;
    const inviteToken = new URLSearchParams(window.location.search).get("invite");
    if (!inviteToken) return;
    request<any>(token, "/invitations/accept", "POST", { token: inviteToken }).then(() => {
      window.history.replaceState({}, "", window.location.pathname);
      notifyMessage(t("دعوت‌نامه با موفقیت پذیرفته شد.", "Invitation accepted successfully."));
      request<Workspace[]>(token, "/workspaces").then((rows) => { setWorkspaces(rows); setWorkspace(rows[0] || null); });
    }).catch((e: any) => setError(e.message));
  }, [token]);
  useEffect(() => { if (token && workspace) loadWorkspace(token, workspace); }, [token, workspace, loadWorkspace]);
  useEffect(() => {
    if (!token || !team) { setBoards([]); setBoard(null); return; }
    let alive = true;
    request<Board[]>(token, `/teams/${team.id}/boards`).then((rows) => {
      if (!alive) return;
      setBoards(rows); setBoard((current) => rows.find((item) => item.id === current?.id) || rows[0] || null);
    }).catch((e: any) => alive && setError(e.message));
    return () => { alive = false; };
  }, [token, team]);
  useEffect(() => { if (token && board) loadBoard(token, board); else { setSections([]); setTasks([]); } }, [token, board, loadBoard]);
  useEffect(() => { setBoardSearch(""); setPriorityFilter("all"); setAssigneeFilter("all"); setDueFilter("all"); setStateFilter("all"); }, [board?.id]);
  useEffect(() => {
    if (!token || !workspace) return;
    if (view === "my-tasks") request<Task[]>(token, `/my/tasks?workspaceId=${workspace.id}`).then(setMyTasks).catch((e: any) => setError(e.message));
    if (view === "members") request<any>(token, `/workspaces/${workspace.id}/members`).then((data) => { setMembers(data.members || []); setInvitations(data.invitations || []); }).catch((e: any) => setError(e.message));
    if (view === "reports") request<any>(token, `/reports/summary?workspaceId=${workspace.id}`).then(setReport).catch((e: any) => setError(e.message));
    if (view === "activity") request<any[]>(token, `/activity?limit=60&workspaceId=${workspace.id}`).then(setActivity).catch((e: any) => setError(e.message));
  }, [token, workspace, view]);

  const refreshBoard = async () => { if (token && board) await loadBoard(token, board); };
  const refreshWorkspaceTasks = async () => { if (token && workspace) setWorkspaceTasks(await request<Task[]>(token, `/workspaces/${workspace.id}/tasks`)); };
  const refreshNotifications = () => token && loadNotifications(token);
  const canDo = (permission: string) => permissions[permission] ?? false;
  const notifyMessage = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(""), 3300); };

  async function login(event: FormEvent) {
    event.preventDefault(); setLoading(true); setError("");
    try {
      const result = await request<any>("", authMode === "register" ? "/auth/register" : "/auth/login", "POST", authMode === "register" ? { name: authName.trim(), email: email.trim(), password } : { email: email.trim(), password });
      localStorage.setItem("mr-task-token", result.token); setToken(result.token); setUser(result.user); setAuthOpen(false); setError("");
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }
  function logout() {
    localStorage.removeItem("mr-task-token"); setToken(""); setUser(null); setWorkspaces([]); setWorkspace(null); setTeams([]); setTeam(null); setBoards([]); setBoard(null); setTasks([]); setView("overview"); setOpenNavGroup("work");
  }
  function changeTheme() {
    const next = theme === "light" ? "dark" : "light"; setTheme(next); document.documentElement.dataset.theme = next; localStorage.setItem("mr-task-theme", next);
  }
  function changeLocale() {
    const next = locale === "fa" ? "en" : "fa"; setLocale(next); document.documentElement.dir = next === "fa" ? "rtl" : "ltr"; document.documentElement.lang = next; localStorage.setItem("mr-task-locale", next);
  }
  function openModal(kind: Modal) { setForm({}); setError(""); setModal(kind); }
  async function submitModal(event: FormEvent) {
    event.preventDefault(); setError(""); setLoading(true);
    try {
      if (modal === "workspace") {
        const created = await request<Workspace>(token, "/workspaces", "POST", form);
        const rows = await request<Workspace[]>(token, "/workspaces"); setWorkspaces(rows); setWorkspace(rows.find((item) => item.id === created.id) || created);
      }
      if (modal === "team" && workspace) {
        const createdTeam = await request<Team>(token, `/workspaces/${workspace.id}/teams`, "POST", { ...form, parentTeamId: form.parentTeamId || null });
        await loadWorkspace(token, workspace);
        setTeam(createdTeam);
        setExpandedTeams((current) => current.includes(createdTeam.id) ? current : [...current, createdTeam.id]);
      }
      if (modal === "board" && team) {
        const created = await request<Board>(token, `/teams/${team.id}/boards`, "POST", { ...form, parentBoardId: form.parentBoardId || null });
        const rows = await request<Board[]>(token, `/teams/${team.id}/boards`);
        setBoards(rows);
        setBoard(rows.find((item) => item.id === created.id) || rows[0] || null);
        setExpandedBoards((current) => current.includes(created.id) ? current : [...current, created.id]);
        if (workspace) await loadWorkspace(token, workspace);
      }
      if (modal === "task" && board) {
        await request(token, `/boards/${board.id}/tasks`, "POST", { ...form, sectionId: form.sectionId || sections[0]?.id, assigneeIds: form.assigneeIds || [] });
        await refreshBoard(); await refreshWorkspaceTasks();
        notifyMessage(t("وظیفه با موفقیت ایجاد شد.", "Task created successfully."));
      }
      if (modal === "section" && board) {
        await request(token, `/boards/${board.id}/sections`, "POST", { name: form.name?.trim(), color: form.color || "#8992a6", isDone: !!form.isDone });
        await refreshBoard();
        notifyMessage(t("ستون جدید اضافه شد.", "Column added successfully."));
      }
      if (modal === "member" && workspace) {
        if (form.createInvite) {
          const invite = await request<any>(token, `/workspaces/${workspace.id}/invitations`, "POST", { email: form.email, role: form.role || "member" });
          await navigator.clipboard?.writeText(`${window.location.origin}/?invite=${invite.token}`).catch(() => undefined);
          notifyMessage(t("دعوت‌نامه ساخته شد؛ لینک دعوت در کلیپ‌بورد قرار گرفت.", "Invitation created; link copied to clipboard."));
        } else {
          await request(token, `/workspaces/${workspace.id}/members`, "POST", { email: form.email, role: form.role || "member" });
          notifyMessage(t("عضو به فضای کاری اضافه شد.", "Member added to workspace."));
        }
        const data = await request<any>(token, `/workspaces/${workspace.id}/members`); setMembers(data.members || []); setInvitations(data.invitations || []);
      }
      setModal(null); setForm({});
    } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }
  async function moveTask(task: Task, sectionId: string, targetPosition?: number) {
    const before = tasks.slice();
    const moving = { ...task, section_id: sectionId, is_done: sections.find((section) => section.id === sectionId)?.is_done ? 1 : 0 };
    const destination = before.filter((item) => item.section_id === sectionId && item.id !== task.id).sort((a, b) => (a as any).position - (b as any).position);
    const insertAt = targetPosition === undefined ? destination.length : Math.max(0, Math.min(targetPosition, destination.length));
    destination.splice(insertAt, 0, moving);
    const otherSections = before.filter((item) => item.section_id !== sectionId && item.id !== task.id);
    const normalized = destination.map((item, index) => ({ ...item, position: index } as Task));
    setTasks([...otherSections, ...normalized]);
    try { await request(token, `/tasks/${task.id}`, "PATCH", { sectionId, position: insertAt }); await refreshBoard(); await refreshWorkspaceTasks(); }
    catch (e: any) { setTasks(before); setError(e.message); }
  }
  async function openTask(task: Task) {
    try {
      const detail = await request(token, `/tasks/${task.id}`);
      const taskBoard = allBoards.find((item) => item.id === detail.task.board_id);
      if (taskBoard) {
        const taskTeam = teams.find((item) => item.id === taskBoard.team_id);
        if (taskTeam) setTeam(taskTeam);
        setBoard(taskBoard);
        const boardData = await request<any>(token, `/boards/${taskBoard.id}`);
        setSections(boardData.sections || []);
      }
      setTaskDetail(detail); setTaskEditForm({ title: detail.task.title || "", description: detail.task.description || "" });
      setTaskEditMode(false); setTaskPanel(true); setComment(""); setSubtaskTitle("");
    } catch (e: any) { setError(e.message); }
  }
  async function saveTaskChanges(event: FormEvent) {
    event.preventDefault();
    if (!taskDetail || !taskEditForm.title.trim()) return;
    try {
      await request(token, `/tasks/${taskDetail.task.id}`, "PATCH", { title: taskEditForm.title.trim(), description: taskEditForm.description });
      const detail = await request(token, `/tasks/${taskDetail.task.id}`);
      setTaskDetail(detail); setTaskEditMode(false); await refreshBoard(); await refreshWorkspaceTasks();
      notifyMessage(t("جزئیات وظیفه ذخیره شد.", "Task details saved."));
    } catch (e: any) { setError(e.message); }
  }
  async function archiveTask() {
    if (!taskDetail || !window.confirm(t("این وظیفه بایگانی شود؟", "Archive this task?"))) return;
    try {
      await request(token, `/tasks/${taskDetail.task.id}`, "DELETE");
      setTaskPanel(false); setTaskDetail(null); await refreshBoard(); await refreshWorkspaceTasks();
      notifyMessage(t("وظیفه به بایگانی منتقل شد.", "Task archived."));
    } catch (e: any) { setError(e.message); }
  }
  async function addComment(event: FormEvent) {
    event.preventDefault(); if (!taskDetail || !comment.trim()) return;
    try { await request(token, `/tasks/${taskDetail.task.id}/comments`, "POST", { body: comment.trim() }); setComment(""); setTaskDetail(await request(token, `/tasks/${taskDetail.task.id}`)); await refreshNotifications(); }
    catch (e: any) { setError(e.message); }
  }
  async function addSubtask(event: FormEvent) {
    event.preventDefault(); if (!taskDetail || !subtaskTitle.trim()) return;
    try { await request(token, `/tasks/${taskDetail.task.id}/subtasks`, "POST", { title: subtaskTitle.trim() }); setSubtaskTitle(""); setTaskDetail(await request(token, `/tasks/${taskDetail.task.id}`)); }
    catch (e: any) { setError(e.message); }
  }
  async function toggleSubtask(subtask: any) {
    try { await request(token, `/subtasks/${subtask.id}`, "PATCH", { done: !subtask.done }); setTaskDetail(await request(token, `/tasks/${taskDetail.task.id}`)); }
    catch (e: any) { setError(e.message); }
  }
  async function searchGlobal(event: FormEvent) {
    event.preventDefault(); if (query.trim().length < 2) { setGlobalResults([]); setShowSearch(false); return; }
    try { setGlobalResults(await request<Task[]>(token, `/search?q=${encodeURIComponent(query.trim())}`)); setShowSearch(true); }
    catch (e: any) { setError(e.message); }
  }
  async function markAllRead() {
    try { await request(token, "/notifications/read-all", "PATCH", {}); await refreshNotifications(); }
    catch (e: any) { setError(e.message); }
  }
  async function savePermissions() {
    if (!permissionEdit || !workspace) return;
    try {
      await request(token, `/workspaces/${workspace.id}/members/${permissionEdit.id}`, "PATCH", { permissions: permissionDraft });
      const data = await request<any>(token, `/workspaces/${workspace.id}/members`); setMembers(data.members || []); setPermissionEdit(null); notifyMessage(t("دسترسی‌ها ذخیره شد.", "Permissions saved."));
    } catch (e: any) { setError(e.message); }
  }
  async function changeMemberRole(member: Member, role: string) {
    if (!workspace) return;
    try { await request(token, `/workspaces/${workspace.id}/members/${member.id}`, "PATCH", { role }); const data = await request<any>(token, `/workspaces/${workspace.id}/members`); setMembers(data.members || []); }
    catch (e: any) { setError(e.message); }
  }
  async function exportReport() {
    try {
      const response = await fetch(`${API}/reports/export.csv?workspaceId=${workspace?.id || ""}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("خروجی گزارش دریافت نشد.");
      const blob = await response.blob(); const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "task-report.csv"; anchor.click(); URL.revokeObjectURL(url);
    } catch (e: any) { setError(e.message); }
  }
  function changeView(next: View) {
    const groups: Record<View, string> = {
      overview: "work", "all-tasks": "work", "my-tasks": "work", inbox: "work",
      calendar: "planning", boards: "planning", teams: "organization", members: "organization",
      reports: "insights", activity: "insights", settings: "settings",
    };
    setView(next); setOpenNavGroup(groups[next]); setMobileSidebar(false); setNotificationOpen(false); setError("");
  }
  function openTaskHub(filter: "all" | "overdue" | "today" | "unassigned" | "urgent") {
    setTaskHubFilter(filter);
    setTaskHubSearch("");
    changeView("all-tasks");
  }

  function startBoardCreation() {
    if (!teams.length) { openModal("team"); return; }
    const targetTeam = team && teams.some((item) => item.id === team.id) ? team : teams[0];
    setTeam(targetTeam);
    setBoards(allBoards.filter((item) => item.team_id === targetTeam.id));
    setForm({}); setError(""); setModal("board");
  }

  async function startTaskCreation() {
    if (!workspace) { openModal("workspace"); return; }
    if (!teams.length) { openModal("team"); return; }
    if (!allBoards.length) { startBoardCreation(); return; }
    const targetBoard = board && allBoards.some((item) => item.id === board.id) ? board : allBoards[0];
    const targetTeam = teams.find((item) => item.id === targetBoard.team_id) || teams[0];
    setTeam(targetTeam); setBoard(targetBoard); changeView("boards");
    try {
      const data = await request<any>(token, `/boards/${targetBoard.id}`);
      setSections(data.sections || []); setTasks(data.tasks || []);
      setForm({ sectionId: data.sections?.[0]?.id || "" }); setError(""); setModal("task");
    } catch (e: any) { setError(e.message); }
  }

  const navItems: Array<{ id: View; label: string; en: string; icon: any; section?: string }> = [
    { id: "overview", label: "نمای کلی", en: "Overview", icon: LayoutDashboard, section: "فضای کاری" },
    { id: "all-tasks", label: "همه وظایف", en: "All tasks", icon: ListChecks },
    { id: "my-tasks", label: "وظایف من", en: "My tasks", icon: CheckSquare },
    { id: "inbox", label: "صندوق اعلان‌ها", en: "Inbox", icon: Inbox },
    { id: "calendar", label: "تقویم", en: "Calendar", icon: CalendarDays, section: "برنامه‌ریزی" },
    { id: "boards", label: "تابلوها", en: "Boards", icon: Columns3 },
    { id: "teams", label: "ساختار تیمی", en: "Teams", icon: Users, section: "سازمان" },
    { id: "members", label: "اعضا و دسترسی‌ها", en: "Members & access", icon: ShieldCheck },
    { id: "reports", label: "گزارش‌ها", en: "Reports", icon: BarChart3, section: "بینش و کنترل" },
    { id: "activity", label: "فعالیت‌ها", en: "Activity", icon: Activity },
    { id: "settings", label: "تنظیمات", en: "Settings", icon: Settings, section: "شخصی‌سازی" },
  ];
  const requiredPermission: Partial<Record<View, string>> = {
    overview: "workspace.view", "all-tasks": "task.view", "my-tasks": "task.view", inbox: "workspace.view", calendar: "task.view",
    boards: "board.view", teams: "team.view", members: "workspace.manage_members", reports: "reports.view", activity: "activity.view",
  };
  const visibleNavItems = navItems.filter((item) => !requiredPermission[item.id] || canDo(requiredPermission[item.id]!));
  const navSections = [
    { id: "work", label: t("کارهای روزانه", "MY WORK"), ids: ["overview", "all-tasks", "my-tasks", "inbox"] },
    { id: "planning", label: t("برنامه‌ریزی", "PLANNING"), ids: ["boards", "calendar"] },
    { id: "organization", label: t("تیم و اعضا", "ORGANIZATION"), ids: ["teams", "members"] },
    { id: "insights", label: t("گزارش و فعالیت", "INSIGHTS"), ids: ["reports", "activity"] },
    { id: "settings", label: t("تنظیمات", "SETTINGS"), ids: ["settings"] },
  ].map((group) => ({ ...group, items: visibleNavItems.filter((item) => group.ids.includes(item.id)) })).filter((group) => group.items.length > 0);
  const renderTaskTree = (node: Task, depth = 0): any => <div className="tree-task-branch" key={node.id}>
    <button className="tree-task" style={{ paddingInlineStart: `${8 + depth * 12}px` }} onClick={() => openTask(node)}><CircleDot size={11}/><span>{node.title}</span></button>
    {depth < 4 && tasks.filter((child) => child.parent_task_id === node.id).map((child) => renderTaskTree(child, depth + 1))}
  </div>;
  const renderBoardTree = (node: Board, ownerTeam: Team): any => <div className="tree-board-group" key={node.id}>
    <div className="tree-board-row">
      <button className={`tree-board ${board?.id === node.id ? "selected" : ""}`} onClick={() => { setTeam(ownerTeam); setBoard(node); setExpandedTeams((rows) => rows.includes(ownerTeam.id) ? rows : [...rows, ownerTeam.id]); setExpandedBoards((rows) => rows.includes(node.id) ? rows : [...rows, node.id]); changeView("boards"); }}><FolderKanban size={14}/><span>{node.name}</span><small className="tree-count">{node.task_count || 0}</small></button>
      <button className="tree-expand" aria-label={t("نمایش وظایف تابلو", "Expand board tasks")} onClick={() => setExpandedBoards((rows) => rows.includes(node.id) ? rows.filter((id) => id !== node.id) : [...rows, node.id])}><ChevronDown size={12} className={expandedBoards.includes(node.id) ? "" : "rotated"}/></button>
    </div>
    {expandedBoards.includes(node.id) && <div className="tree-task-list">
      {board?.id === node.id ? tasks.filter((task) => !task.parent_task_id).slice(0, 6).map((task) => renderTaskTree(task)) : <small className="tree-hint">{t("برای مشاهده وظایف، تابلو را باز کنید.", "Open this board to preview its tasks.")}</small>}
      {allBoards.filter((child) => child.parent_board_id === node.id).map((child) => renderBoardTree(child, ownerTeam))}
    </div>}
  </div>;
  const renderOrgBoard = (node: Board, ownerTeam: Team, depth = 0): any => <div className="org-board-branch" key={node.id}>
    <button className={`org-board-node ${depth > 0 ? "org-board-child" : ""} ${board?.id === node.id ? "selected" : ""}`} style={{ marginInlineStart: depth ? `${depth * 18}px` : undefined }} onClick={() => { setTeam(ownerTeam); setBoard(node); changeView("boards"); }}>
      <FolderKanban size={15}/><span><b>{node.name}</b><small>{node.task_count || 0} {t("وظیفه", "tasks")}</small></span><ArrowUpRight size={14}/>
    </button>
    {board?.id === node.id && <div className="org-task-list">{tasks.filter((task) => !task.parent_task_id).slice(0, 5).map((task) => renderTaskTree(task))}</div>}
    {allBoards.filter((child) => child.parent_board_id === node.id).map((child) => renderOrgBoard(child, ownerTeam, depth + 1))}
  </div>;
  const renderOrgTeam = (node: Team, depth = 0): any => <div className={`org-branch ${depth ? "org-nested-branch" : ""}`} key={node.id}>
    <div className={`org-node ${team?.id === node.id ? "selected" : ""}`} style={{ marginInlineStart: depth ? `${depth * 8}px` : undefined }} role="button" tabIndex={0} aria-pressed={team?.id === node.id} aria-label={`${t("انتخاب تیم", "Select team")}: ${node.name}`} onClick={() => setTeam(node)} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); setTeam(node); } }}>
      <span className="org-node-badge" style={{ background: node.color || "#8273ef" }}><Users size={17}/></span>
      <div><small>{depth ? "SUB-TEAM" : "TEAM"}</small><b>{node.name}</b><span>{node.member_count || 1} {t("عضو", "members")} · {node.board_count || 0} {t("تابلو", "boards")}</span></div>
      <button className="icon-button tiny" disabled={!canDo("team.create")} aria-label={t("افزودن زیرتیم", "Add sub-team")} onClick={(event) => { event.stopPropagation(); setTeam(node); setForm({ parentTeamId: node.id }); setModal("team"); }}><Plus size={15}/></button>
    </div>
    <div className="org-children">
      {allBoards.filter((item) => item.team_id === node.id && !item.parent_board_id).map((boardItem) => renderOrgBoard(boardItem, node))}
      {teams.filter((child) => child.parent_team_id === node.id).map((child) => renderOrgTeam(child, depth + 1))}
      <button className="org-add" disabled={!canDo("board.create")} onClick={() => { setTeam(node); setBoards(allBoards.filter((item) => item.team_id === node.id)); setForm({}); setModal("board"); }}><Plus size={14}/>{t("افزودن تابلو", "Add board")}</button>
    </div>
  </div>;
  const renderTeamTree = (node: Team, depth = 0): any => <div className="tree-group" key={node.id}>
    <button className={`tree-team ${team?.id === node.id ? "selected" : ""}`} style={{ paddingInlineStart: `${12 + depth * 12}px` }} onClick={() => { setTeam(node); setExpandedTeams((rows) => rows.includes(node.id) ? rows.filter((id) => id !== node.id) : [...rows, node.id]); }}><span className="tree-color" style={{ background: node.color || "#8c7cf6" }}/><span className="tree-team-name">{node.name}<small>{node.board_count || 0} {t("تابلو", "boards")}</small></span><ChevronDown size={13} className={expandedTeams.includes(node.id) ? "" : "rotated"}/></button>
    {expandedTeams.includes(node.id) && <div className="tree-children">
      {allBoards.filter((item) => item.team_id === node.id && !item.parent_board_id).map((item) => renderBoardTree(item, node))}
      {teams.filter((child) => child.parent_team_id === node.id).map((child) => renderTeamTree(child, depth + 1))}
      <button className="tree-add" disabled={!canDo("team.create")} onClick={() => { setTeam(node); setForm({ parentTeamId: node.id }); setModal("team"); }}>+ {t("تیم زیرمجموعه", "Sub-team")}</button>
    </div>}
  </div>;
  const heading = navItems.find((item) => item.id === view);

  if (!token || !user) {
    return <main className="landing-minimal-shell">
      <header className="landing-minimal-nav">
        <div className="landing-minimal-brand"><BrandMark/><div><strong>MR Workspace</strong><span>Work, with clarity.</span></div></div>
        <div className="landing-minimal-tools">
          <button className="icon-button" onClick={changeTheme} aria-label={t("تغییر پوسته", "Toggle theme")}>{theme === "light" ? <Moon size={17}/> : <Sun size={17}/>}</button>
          <button className="icon-button landing-language" onClick={changeLocale} aria-label={t("تغییر زبان", "Change language")}><Globe size={16}/><span>{locale === "fa" ? "EN" : "FA"}</span></button>
        </div>
      </header>
      <section className="landing-minimal-center">
        <div className="landing-minimal-logo"><BrandMark large/></div>
        <span className="landing-minimal-eyebrow">MR WORKSPACE</span>
        <h1>{t("کارها، با وضوح بیشتر.", "Work, with more clarity.")}</h1>
        <p>{t("فضای متمرکز شما برای ساخت تیم، سازمان‌دهی پروژه و پیشبرد کارها.", "Your focused space to build teams, organize projects, and move work forward.")}</p>
        <button className="button button-primary landing-minimal-cta" onClick={() => { setAuthMode("login"); setAuthOpen(true); }}>
          {t("ورود به فضای کاری", "Sign in to workspace")} <ArrowUpRight size={17}/>
        </button>
        <div className="landing-minimal-footnote"><ShieldCheck size={14}/><span>{t("امن، ساده و آماده برای شروع از صفر", "Secure, simple, and ready for a clean start")}</span></div>
      </section>
      <footer className="landing-minimal-footer"><span>© {new Date().getFullYear()} MR Workspace</span><span>{t("تمرکز روی کارهای مهم", "Focus on what matters")}</span></footer>
      {authOpen && <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setAuthOpen(false)}><form className="auth-modal" onSubmit={login}><button type="button" className="close-button" onClick={() => setAuthOpen(false)}><X size={18}/></button><BrandMark large/><span className="eyebrow">MR WORKSPACE</span><h2>{authMode === "login" ? t("به فضای کاری خوش آمدید", "Welcome back") : t("ساخت حساب کاربری", "Create your account")}</h2><p>{authMode === "login" ? t("برای ادامه، وارد حساب کاربری خود شوید.", "Sign in to continue to your workspace.") : t("حساب خود را بسازید و فضای کاری اختصاصی‌تان را شروع کنید.", "Create an account and start your own workspace.")}</p>{authMode === "register" && <><label>{t("نام و نام خانوادگی", "Full name")}</label><input className="input-control" value={authName} onChange={(event) => setAuthName(event.target.value)} required minLength={2}/></>}<label>{t("ایمیل سازمانی", "Work email")}</label><input className="input-control" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required/><label>{t("رمز عبور", "Password")}</label><input className="input-control" type="password" autoComplete={authMode === "login" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8}/>{error && <div className="inline-error">{error}</div>}<button className="button button-primary button-full" disabled={loading}>{loading ? t("در حال پردازش...", "Please wait...") : authMode === "login" ? t("ورود به حساب", "Sign in") : t("ساخت حساب و ورود", "Create account")} <ArrowUpRight size={17}/></button><div className="auth-switch">{authMode === "login" ? t("حساب ندارید؟", "New to MR Workspace?") : t("قبلاً حساب ساخته‌اید؟", "Already have an account?")} <button type="button" onClick={() => { setAuthMode(authMode === "login" ? "register" : "login"); setError(""); }}>{authMode === "login" ? t("ثبت‌نام", "Create an account") : t("ورود", "Sign in")}</button></div></form></div>}
    </main>;
  }

  return <div className={`app-shell view-${view} ${sidebarCollapsed ? "sidebar-is-collapsed" : ""}`}>
    {mobileSidebar && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileSidebar(false)}/>}
    <aside className={`app-sidebar ${mobileSidebar ? "mobile-open" : ""}`}>
      <div className="sidebar-brand"><BrandMark/><div className="sidebar-brand-copy"><strong>MR Workspace</strong><span>Work with clarity</span></div><button className="collapse-button" onClick={() => setSidebarCollapsed(!sidebarCollapsed)} title={t("جمع کردن منو", "Collapse sidebar")}><ChevronRight size={16}/></button></div>
      <div className="workspace-switcher"><span className="workspace-avatar">{(workspace?.name || "W").slice(0, 1)}</span><div className="workspace-switcher-info"><small>{t("فضای کاری فعال", "ACTIVE WORKSPACE")}</small><select value={workspace?.id || ""} onChange={(event) => setWorkspace(workspaces.find((item) => item.id === event.target.value) || null)} aria-label="Select workspace"><option value="">{t("فضای کاری انتخاب نشده", "No workspace selected")}</option>{workspaces.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div><ChevronDown size={14}/></div>
      <button className="sidebar-create" onClick={() => openModal("workspace")}><Plus size={16}/><span>{t("فضای کاری جدید", "New workspace")}</span></button>
      <nav className="sidebar-nav" aria-label={t("ناوبری فضای کاری", "Workspace navigation")}>
        {navSections.map((group) => <section className={`nav-group ${openNavGroup === group.id ? "is-open" : ""}`} key={group.id}>
          <button type="button" className="nav-group-heading" aria-expanded={openNavGroup === group.id} onClick={() => setOpenNavGroup((current) => current === group.id ? "" : group.id)}>
            <span>{group.label}</span><small>{group.items.length}</small><ChevronDown size={14}/>
          </button>
          {(openNavGroup === group.id || sidebarCollapsed) && <div className="nav-group-items">{group.items.map((item) => <button key={item.id} title={sidebarCollapsed ? t(item.label, item.en) : undefined} aria-current={view === item.id ? "page" : undefined} className={`nav-item ${view === item.id ? "active" : ""}`} onClick={() => changeView(item.id)}><item.icon size={18}/><span>{t(item.label, item.en)}</span>{item.id === "inbox" && unreadCount > 0 && <em>{unreadCount}</em>}</button>)}</div>}
        </section>)}
      </nav>
      <div className="sidebar-tree">
        <div className="tree-head"><span>{t("ساختار سازمانی", "WORKSPACE TREE")}</span><button disabled={!workspace || !canDo("team.create")} onClick={() => openModal("team")} title={t("افزودن تیم", "Add team")}><Plus size={14}/></button></div>
        <div className="tree-scroll">{teams.filter((item) => !item.parent_team_id).map((rootTeam) => renderTeamTree(rootTeam))}{workspace && !teams.length && <div className="tree-empty"><span>{t("هنوز تیمی ساخته نشده", "No teams yet")}</span><button disabled={!canDo("team.create")} onClick={() => openModal("team")}>{t("ساخت اولین تیم", "Create first team")}</button></div>}{!workspace && <div className="tree-empty"><span>{t("ابتدا یک فضای کاری بسازید", "Create a workspace first")}</span></div>}</div>
      </div>
      <div className="sidebar-bottom"><div className="help-card"><div className="help-card-icon"><Sparkles size={16}/></div><div><b>{t("فضای کاری شما", "Your workspace")}</b><span>{t("کارها را شفاف و هم‌مسیر پیش ببرید.", "Keep your team aligned.")}</span></div></div><div className="user-profile"><Avatar name={user.name}/><div className="user-profile-text"><b>{user.name}</b><span>{user.title || user.email}</span></div><button className="icon-button tiny" onClick={logout} title={t("خروج", "Sign out")}><LogOut size={16}/></button></div></div>
    </aside>

    <nav className="mobile-bottom-nav" aria-label={t("ناوبری اصلی", "Primary navigation")}>
      {[
        { id: "overview" as View, icon: LayoutDashboard, label: t("خانه", "Home") },
        { id: "all-tasks" as View, icon: ListChecks, label: t("وظایف", "Tasks") },
        { id: "boards" as View, icon: Columns3, label: t("تابلوها", "Boards") },
        { id: "teams" as View, icon: Users, label: t("تیم‌ها", "Teams") },
        { id: "calendar" as View, icon: CalendarDays, label: t("تقویم", "Calendar") },
      ].filter((item) => !requiredPermission[item.id] || canDo(requiredPermission[item.id]!)).map((item) => (
        <button key={item.id} className={view === item.id ? "active" : ""} onClick={() => changeView(item.id)}><item.icon size={19}/><span>{item.label}</span></button>
      ))}
    </nav>

    <main className="app-main">
      <header className="app-header">
        <div className="header-left"><button className="icon-button mobile-menu-button" aria-label={t("باز کردن منو", "Open navigation")} onClick={() => setMobileSidebar(true)}><Menu size={19}/></button><div className="breadcrumb"><span>{workspace?.name || t("فضای کاری", "Workspace")}</span><ChevronLeft size={13}/><strong>{heading ? t(heading.label, heading.en) : t("نمای کلی", "Overview")}</strong>{view === "boards" && board && <><ChevronLeft size={13}/><strong>{board.name}</strong></>}</div></div>
        <div className="header-actions"><form className="global-search" onSubmit={searchGlobal}><Search size={16}/><input aria-label={t("جست‌وجوی وظایف", "Search tasks")} value={query} onChange={(event) => setQuery(event.target.value)} onFocus={() => setShowSearch(false)} placeholder={t("جست‌وجوی وظایف...", "Search tasks...")}/><kbd>Ctrl / ⌘ K</kbd><button type="submit" aria-label="Search"><ArrowUpRight size={14}/></button></form>
          {showSearch && <div className="search-popover">{globalResults.length ? globalResults.slice(0, 7).map((item) => <button key={item.id} onClick={() => { openTask(item); setShowSearch(false); }}><CheckSquare size={15}/><span>{item.title}</span><small>{item.section_name}</small></button>) : <div className="empty-state compact">{t("نتیجه‌ای پیدا نشد.", "No results found.")}</div>}</div>}
          <button className="icon-button" onClick={changeTheme} title={t("تغییر پوسته", "Toggle theme")}>{theme === "light" ? <Moon size={18}/> : <Sun size={18}/>}</button><button className="icon-button language-button" onClick={changeLocale}><Globe size={17}/><span>{locale === "fa" ? "EN" : "FA"}</span></button>
          <div className="notification-anchor"><button className={`icon-button notification-button ${notificationOpen ? "pressed" : ""}`} onClick={() => { setNotificationOpen(!notificationOpen); if (!notificationOpen) refreshNotifications(); }}><Bell size={18}/>{unreadCount > 0 && <i>{unreadCount > 9 ? "9+" : unreadCount}</i>}</button>{notificationOpen && <div className="notification-popover"><div className="popover-heading"><div><b>{t("اعلان‌ها", "Notifications")}</b><span>{unreadCount} {t("خوانده‌نشده", "unread")}</span></div><button onClick={markAllRead}>{t("خواندن همه", "Mark all read")}</button></div><div className="notification-list">{notifications.length ? notifications.slice(0, 8).map((item) => <div className={`notification-item ${!item.read_at ? "unread" : ""}`} key={item.id}><span className="notification-icon"><Bell size={15}/></span><div><b>{item.title}</b><p>{item.body}</p><small>{formatDate(item.created_at, locale)}</small></div></div>) : <div className="empty-state compact">{t("اعلان جدیدی ندارید.", "You are all caught up.")}</div>}</div><button className="popover-footer" onClick={() => { changeView("inbox"); setNotificationOpen(false); }}>{t("مشاهده همه اعلان‌ها", "View all notifications")} <ArrowUpRight size={14}/></button></div>}</div>
          <button className="header-create" aria-label={!workspace ? t("فضای کاری جدید", "New workspace") : !teams.length ? t("ایجاد تیم", "Create team") : !allBoards.length ? t("ایجاد تابلو", "Create board") : t("وظیفه جدید", "New task")} onClick={startTaskCreation} disabled={!!workspace && (!teams.length ? !canDo("team.create") : !allBoards.length ? !canDo("board.create") : !canDo("task.create"))}><Plus size={16}/><span>{!workspace ? t("فضای کاری جدید", "New workspace") : !teams.length ? t("ایجاد تیم", "Create team") : !allBoards.length ? t("ایجاد تابلو", "Create board") : t("وظیفه جدید", "New task")}</span></button>
        </div>
      </header>

      <div className="page-content">
        {error && <div className="error-banner"><AlertCircle size={16}/><span>{error}</span><button onClick={() => setError("")}><X size={15}/></button></div>}
        {notice && <div className="notice-banner"><CheckCircle2 size={16}/>{notice}</div>}
        <div className="page-heading"><div><div className="page-kicker">{t("فضای کاری / مدیریت و پایش", "WORKSPACE / OPERATIONS")}</div><h1>{heading ? t(heading.label, heading.en) : t("نمای کلی", "Overview")}</h1><p>{view === "overview" ? t("یک نمای روشن از وضعیت کارها، تیم و مسیر پیشرفت داشته باشید.", "A clear overview of your work, teams, and progress.") : t("همه اطلاعات و ابزارهای موردنیاز، در یک فضای منظم.", "The information and tools you need, in one organized place.")}</p></div><div className="heading-actions">{view === "boards" && <><button className={`view-toggle ${boardMode === "board" ? "selected" : ""}`} onClick={() => setBoardMode("board")}><Columns3 size={15}/>{t("برد", "Board")}</button><button className={`view-toggle ${boardMode === "list" ? "selected" : ""}`} onClick={() => setBoardMode("list")}><List size={15}/>{t("فهرست", "List")}</button></>}{view === "boards" && canDo("task.create") && <button className="button button-primary" onClick={startTaskCreation} disabled={!board}><Plus size={16}/>{t("ایجاد وظیفه", "Create task")}</button>}{view === "teams" && canDo("team.create") && <button className="button button-primary" onClick={() => openModal("team")}><Plus size={16}/>{t("تیم جدید", "New team")}</button>}{view === "members" && canDo("workspace.manage_members") && <button className="button button-primary" onClick={() => openModal("member")}><UserPlus size={16}/>{t("افزودن عضو", "Add member")}</button>}{view === "reports" && <button className="button button-outline" onClick={exportReport}><Download size={15}/>{t("خروجی CSV", "Export CSV")}</button>}</div></div>

        {!workspace && <section className="workspace-empty panel">
          <div className="workspace-empty-logo"><BrandMark large/></div>
          <span className="page-kicker">MR WORKSPACE / GET STARTED</span>
          <h2>{t("فضای کاری شما هنوز ساخته نشده است", "Your workspace is ready to be created")}</h2>
          <p>{t("از یک فضای خالی شروع کنید؛ نام سازمان را مشخص کنید و سپس تیم‌ها، تابلوها و وظایف را مطابق ساختار خود بسازید.", "Start with a blank workspace. Name it, then create teams, boards, and tasks to match the way you work.")}</p>
          <button className="button button-primary" onClick={() => openModal("workspace")}><Plus size={16}/>{t("ساخت اولین فضای کاری", "Create your first workspace")}</button>
          <div className="workspace-empty-steps"><span><b>01</b>{t("فضای کاری", "Workspace")}</span><i/><span><b>02</b>{t("تیم‌ها", "Teams")}</span><i/><span><b>03</b>{t("تابلوها و وظایف", "Boards & tasks")}</span></div>
        </section>}

        {workspace && view === "overview" && (!teams.length || !allBoards.length || !workspaceTasks.length) && <section className="onboarding-card" aria-label={t("راهنمای شروع فضای کاری", "Workspace setup guide")}>
          <div className="onboarding-intro"><span className="onboarding-icon"><Sparkles size={20}/></span><div><span className="page-kicker">GETTING STARTED</span><h2>{t("راه‌اندازی فضای کاری", "Set up your workspace")}</h2><p>{t("سه گام ساده تا شروع همکاری تیمی؛ هر مرحله فقط اقدام بعدی را نشان می‌دهد.", "Three clear steps to get your team working. Your next action is highlighted below.")}</p></div></div>
          <div className="onboarding-steps">
            <div className={`onboarding-step ${teams.length ? "is-complete" : "is-current"}`}><span className="step-number">{teams.length ? <Check size={15}/> : "01"}</span><div><b>{t("ساخت تیم", "Create a team")}</b><small>{teams.length ? t(`${teams.length} تیم ساخته شده`, `${teams.length} team(s) created`) : t("گروه کاری خود را مشخص کنید", "Define your working group")}</small></div></div>
            <div className={`onboarding-step ${allBoards.length ? "is-complete" : teams.length ? "is-current" : ""}`}><span className="step-number">{allBoards.length ? <Check size={15}/> : "02"}</span><div><b>{t("ایجاد تابلو", "Create a board")}</b><small>{allBoards.length ? t(`${allBoards.length} تابلو آماده است`, `${allBoards.length} board(s) ready`) : t("جریان کار تیم را بسازید", "Set up the team's workflow")}</small></div></div>
            <div className={`onboarding-step ${workspaceTasks.length ? "is-complete" : allBoards.length ? "is-current" : ""}`}><span className="step-number">{workspaceTasks.length ? <Check size={15}/> : "03"}</span><div><b>{t("ثبت اولین وظیفه", "Add the first task")}</b><small>{workspaceTasks.length ? t(`${workspaceTasks.length} وظیفه ثبت شده`, `${workspaceTasks.length} task(s) created`) : t("کار را به مسئول و موعد متصل کنید", "Give work an owner and a due date")}</small></div></div>
          </div>
          <div className="onboarding-action">{!teams.length ? <><div><b>{t("از ساخت اولین تیم شروع کنید", "Start by creating your first team")}</b><span>{t("بعداً می‌توانید تیم‌ها و زیرتیم‌های بیشتری اضافه کنید.", "You can add more teams and sub-teams later.")}</span></div><button className="button button-primary" onClick={() => openModal("team")} disabled={!canDo("team.create")}><Plus size={16}/>{t("ایجاد تیم", "Create team")}</button></> : !allBoards.length ? <><div><b>{t("حالا جریان کاری تیم را بسازید", "Now create the team's workflow")}</b><span>{t("یک تابلو ایجاد کنید تا ستون‌های وضعیت و وظایف در آن مدیریت شوند.", "A board gives the team a place to organize tasks by status.")}</span></div><button className="button button-primary" onClick={startBoardCreation} disabled={!canDo("board.create")}><Plus size={16}/>{t("ایجاد تابلو", "Create board")}</button></> : <><div><b>{t("ساختار آماده است؛ اولین کار را ثبت کنید", "Your structure is ready — add the first task")}</b><span>{t("عنوان، مسئول و موعد انجام را مشخص کنید تا پیگیری کار شروع شود.", "Add a title, an owner, and a due date to start tracking work.")}</span></div><button className="button button-primary" onClick={startTaskCreation} disabled={!canDo("task.create")}><Plus size={16}/>{t("ثبت اولین وظیفه", "Add first task")}</button></>}</div>
        </section>}

        {workspace && view === "overview" && teams.length > 0 && allBoards.length > 0 && workspaceTasks.length > 0 && <>
          <div className="welcome-banner"><div><span className="welcome-label"><Sparkles size={14}/>{t("شروع یک روز هدفمند", "A focused day starts here")}</span><h2>{t(`سلام ${user.name.split(" ")[0]}، آماده‌ای؟`, `Good to see you, ${user.name.split(" ")[0]}.`)}</h2><p>{t("اولویت‌ها را مشخص کنید و پیشرفت تیم را با یک نگاه دنبال کنید.", "Set priorities and keep an eye on your team's progress.")}</p></div><div className="welcome-art"><span className="welcome-ring ring-one"/><span className="welcome-ring ring-two"/><div><CheckCircle2 size={32}/></div></div></div>
          <div className="stats-grid"><StatCard label={t("کل وظایف", "Total tasks")} value={stats.total} hint={t("در کل فضای کاری", "Across this workspace")} icon={CheckSquare} accent="violet"/><StatCard label={t("تکمیل‌شده", "Completed")} value={stats.done} hint={`${stats.total ? Math.round(stats.done / stats.total * 100) : 0}% ${t("از کل وظایف", "of all tasks")}`} icon={CheckCircle2} accent="green"/><StatCard label={t("باز / در جریان", "Open / active")} value={stats.open} hint={t("نیازمند پیگیری", "Needs attention")} icon={Clock3} accent="blue"/><StatCard label={t("عقب‌افتاده", "Overdue")} value={stats.late} hint={t("نیازمند اقدام فوری", "Needs action now")} icon={AlertCircle} accent="orange"/></div>
          <section className="quick-access-panel"><div className="quick-access-heading"><div><span className="page-kicker">QUICK ACCESS</span><h3>{t("دسترسی سریع", "Quick access")}</h3><p>{t("با یک کلیک، فهرست کامل موارد نیازمند پیگیری را باز کنید.", "Open the full list of work that needs your attention.")}</p></div><button className="subtle-link" onClick={() => openTaskHub("all")}>{t("همه وظایف", "All tasks")} <ArrowUpRight size={14}/></button></div><div className="quick-access-grid">
            <button className="quick-access-card overdue" onClick={() => openTaskHub("overdue")}><span className="quick-access-icon"><AlertCircle size={18}/></span><span><b>{t("وظایف عقب‌افتاده", "Overdue tasks")}</b><small>{t("همه موارد با موعد گذشته", "All tasks past their due date")}</small></span><strong>{stats.late}</strong><ChevronLeft size={16}/></button>
            <button className="quick-access-card today" onClick={() => openTaskHub("today")}><span className="quick-access-icon"><CalendarDays size={18}/></span><span><b>{t("موعد امروز", "Due today")}</b><small>{t("کارهایی که امروز باید تمام شوند", "Tasks due today")}</small></span><strong>{stats.today}</strong><ChevronLeft size={16}/></button>
            <button className="quick-access-card unassigned" onClick={() => openTaskHub("unassigned")}><span className="quick-access-icon"><UserPlus size={18}/></span><span><b>{t("بدون مسئول", "Unassigned")}</b><small>{t("نیازمند تعیین مسئول", "Need an owner")}</small></span><strong>{stats.unassigned}</strong><ChevronLeft size={16}/></button>
            <button className="quick-access-card urgent" onClick={() => openTaskHub("urgent")}><span className="quick-access-icon"><Zap size={18}/></span><span><b>{t("اولویت فوری", "Urgent priority")}</b><small>{t("فوری و بحرانی", "Urgent and critical")}</small></span><strong>{stats.critical}</strong><ChevronLeft size={16}/></button>
          </div></section>
          <div className="dashboard-grid"><section className="panel panel-main"><div className="panel-heading"><div><h3>{t("نمای کلی وظایف", "Task overview")}</h3><p>{t("توزیع وضعیت در تابلوی فعال", "Status distribution in the active board")}</p></div><button className="subtle-link" onClick={() => changeView("boards")}>{t("مشاهده تابلو", "View board")} <ArrowUpRight size={14}/></button></div><div className="status-overview">{sections.map((section) => { const count = tasks.filter((task) => task.section_id === section.id).length; const percent = tasks.length ? count / tasks.length * 100 : 0; return <div className="status-row" key={section.id}><div className="status-label"><i style={{ background: section.color || "#8b7cf6" }}/><b>{section.name}</b><span>{count}</span></div><div className="status-track"><span style={{ width: `${percent}%`, background: section.color || "#8b7cf6" }}/></div></div>; })}{!sections.length && <div className="empty-state">{t("هنوز تابلویی انتخاب نشده است.", "No active board selected yet.")}</div>}</div><div className="panel-divider"/><div className="panel-heading slim"><div><h3>{t("وظایف اخیر", "Recent tasks")}</h3><p>{t("آخرین موارد ثبت‌شده در تابلو", "Latest items in this board")}</p></div></div><div className="recent-task-list">{workspaceTasks.slice(0, 5).map((task) => <TaskRow key={task.id} task={task} locale={locale} onOpen={() => openTask(task)}/>)}</div></section><section className="panel panel-side"><div className="panel-heading"><div><h3>{t("اولویت‌های مهم", "Focus items")}</h3><p>{t("موارد نیازمند توجه", "Items that need attention")}</p></div><span className="panel-mini-icon"><Zap size={15}/></span></div><div className="focus-items">{workspaceTasks.filter((task) => isLate(task) || ["urgent", "critical"].includes(task.priority)).slice(0, 5).map((task) => <button className="focus-item" key={task.id} onClick={() => openTask(task)}><span className={`priority-mark ${isLate(task) ? "late" : "high"}`}/><span><b>{task.title}</b><small>{isLate(task) ? t("مهلت گذشته", "Overdue") : faPriority[task.priority] || task.priority} · {formatDate(task.due_date, locale)}</small></span><ChevronLeft size={15}/></button>)}{!workspaceTasks.some((task) => isLate(task) || ["urgent", "critical"].includes(task.priority)) && <div className="calm-state"><CheckCircle2 size={24}/><b>{t("همه‌چیز تحت کنترل است", "You're in good shape")}</b><span>{t("فعلاً اولویت بحرانی ندارید.", "No urgent work to chase right now.")}</span></div>}</div><div className="panel-divider"/><div className="panel-heading slim"><div><h3>{t("فضای کاری", "Workspace")}</h3><p>{workspace?.name}</p></div></div><div className="workspace-mini-stats"><div><Users size={15}/><span>{teams.length} {t("تیم", "teams")}</span></div><div><FolderKanban size={15}/><span>{allBoards.length} {t("تابلو", "boards")}</span></div></div></section></div>
        </>}

        {workspace && view === "boards" && <section className="panel board-panel"><div className="board-toolbar"><div className="board-context"><span className="board-context-icon"><FolderKanban size={18}/></span><div><b>{board?.name || t("تابلویی انتخاب نشده", "No board selected")}</b><small>{team?.name || "—"} / {workspace?.name || "—"}</small></div><select className="board-select" value={board?.id || ""} onChange={(event) => setBoard(boards.find((item) => item.id === event.target.value) || null)} aria-label={t("انتخاب تابلو", "Select board")}><option value="">{t("انتخاب تابلو", "Select a board")}</option>{boards.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div><div className="filter-bar">
          <div className="filter-search"><Search size={16}/><input value={boardSearch} onChange={(event) => setBoardSearch(event.target.value)} placeholder={t("جست‌وجو در این تابلو", "Search this board")}/></div>
          <details className="board-filter-menu">
            <summary><Filter size={15}/>{t("فیلترها", "Filters")}<span>{[priorityFilter !== "all", dueFilter !== "all", stateFilter !== "all", assigneeFilter !== "all"].filter(Boolean).length || ""}</span></summary>
            <div className="board-filter-options">
              <label>{t("اولویت", "Priority")}<select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)} aria-label="Priority filter"><option value="all">{t("همه اولویت‌ها", "All priorities")}</option>{Object.entries(faPriority).map(([key, value]) => <option key={key} value={key}>{t(value, enPriority[key])}</option>)}</select></label>
              <label>{t("موعد", "Due date")}<select value={dueFilter} onChange={(event) => setDueFilter(event.target.value)} aria-label="Due filter"><option value="all">{t("همه موعدها", "All due dates")}</option><option value="overdue">{t("عقب‌افتاده", "Overdue")}</option><option value="today">{t("امروز", "Today")}</option><option value="week">{t("این هفته", "This week")}</option></select></label>
              <label>{t("وضعیت", "Status")}<select value={stateFilter} onChange={(event) => setStateFilter(event.target.value)} aria-label="State filter"><option value="all">{t("همه وضعیت‌ها", "All states")}</option><option value="open">{t("باز / در جریان", "Open / in progress")}</option><option value="done">{t("تکمیل‌شده", "Completed")}</option></select></label>
              <label>{t("مسئول", "Assignee")}<select value={assigneeFilter} onChange={(event) => setAssigneeFilter(event.target.value)} aria-label="Assignee filter"><option value="all">{t("همه مسئولان", "All assignees")}</option>{members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
              <button className="filter-reset" onClick={() => { setPriorityFilter("all"); setDueFilter("all"); setAssigneeFilter("all"); setStateFilter("all"); setBoardSearch(""); }}>{t("پاک‌سازی فیلترها", "Clear filters")}</button>
            </div>
          </details>
        </div></div>{!board ? <div className="board-empty-state"><span className="board-empty-icon"><FolderKanban size={25}/></span><h3>{t("هنوز تابلویی برای این تیم انتخاب نشده است", "No board selected for this team")}</h3><p>{t("برای مدیریت وظایف، ابتدا یک تابلو بسازید یا از ساختار تیمی، تابلو دیگری را انتخاب کنید.", "Create a board for this team, or choose an existing board from the workspace tree.")}</p><button className="button button-primary" onClick={startBoardCreation} disabled={!canDo("board.create")}><Plus size={16}/>{t("ایجاد تابلو", "Create board")}</button></div> : boardMode === "board" ? <div className="kanban-board">{sections.map((section) => <div className="kanban-column" key={section.id} onDragOver={(event) => event.preventDefault()} onDrop={(event: DragEvent<HTMLDivElement>) => { event.preventDefault(); const taskId = event.dataTransfer.getData("text/task-id"); const moved = filteredTasks.find((item) => item.id === taskId); if (moved && moved.section_id !== section.id) moveTask(moved, section.id); }}><div className="column-heading"><div><i style={{ background: section.color || "#8b7cf6" }}/><h3>{section.name}</h3><span>{filteredTasks.filter((task) => task.section_id === section.id).length}</span></div><button className="icon-button tiny" onClick={() => { setForm({ sectionId: section.id }); setModal("task"); }} disabled={!canDo("task.create")}><Plus size={16}/></button></div>{filteredTasks.filter((task) => task.section_id === section.id).map((task) => <article className="task-card" key={task.id} role="button" tabIndex={0} aria-label={`${t("باز کردن وظیفه", "Open task")}: ${task.title}`} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); openTask(task); } }} draggable={canDo("task.move")} onDragStart={(event) => event.dataTransfer.setData("text/task-id", task.id)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); event.stopPropagation(); const draggedId = event.dataTransfer.getData("text/task-id"); const moved = filteredTasks.find((item) => item.id === draggedId); if (moved) moveTask(moved, section.id, tasks.filter((item) => item.section_id === section.id).findIndex((item) => item.id === task.id)); }} onClick={() => openTask(task)}><div className="task-card-top"><span className={`priority-chip priority-${task.priority}`}>{t(faPriority[task.priority] || task.priority, enPriority[task.priority] || task.priority)}</span><button className="task-more" onClick={(event) => { event.stopPropagation(); openTask(task); }}><MoreHorizontal size={17}/></button></div><h4>{task.title}</h4>{task.description && <p>{task.description}</p>}<div className="task-card-footer"><div className="task-meta">{task.due_date && <span className={isLate(task) ? "late-text" : ""}><CalendarDays size={13}/>{formatDate(task.due_date, locale)}</span>}{(task.comments_count || 0) > 0 && <span><MessageSquare size={13}/>{task.comments_count}</span>}{(task.subtasks_count || 0) > 0 && <span><CheckSquare size={13}/>{task.subtasks_done || 0}/{task.subtasks_count}</span>}</div><div className="avatar-stack">{(task.assignee_names || "").split(", ").filter(Boolean).slice(0, 3).map((name, index) => <Avatar key={`${name}-${index}`} name={name} size="sm"/>)}{!task.assignee_names && <span className="unassigned-avatar">—</span>}</div></div></article>)}{!filteredTasks.some((task) => task.section_id === section.id) && <div className="column-empty">{t("وظیفه‌ای در این بخش نیست", "No tasks here yet")}</div>}<button className="add-task-inline" onClick={() => { setForm({ sectionId: section.id }); setModal("task"); }} disabled={!canDo("task.create")}><Plus size={14}/>{t("افزودن وظیفه", "Add task")}</button></div>)}{canDo("board.update") && <button className="add-column" onClick={() => { setForm({ name: "", color: "#8992a6", isDone: false }); setError(""); setModal("section"); }}><Plus size={17}/>{t("افزودن ستون", "Add column")}</button>}</div> : <div className="table-wrap"><table className="tasks-table"><thead><tr><th>{t("وظیفه", "Task")}</th><th>{t("وضعیت", "Status")}</th><th>{t("اولویت", "Priority")}</th><th>{t("مسئولان", "Assignees")}</th><th>{t("موعد", "Due date")}</th><th>{t("گفت‌وگو", "Discussion")}</th></tr></thead><tbody>{filteredTasks.map((task) => <tr key={task.id} onClick={() => openTask(task)}><td><div className="table-task-title"><span className="table-task-icon"><CheckSquare size={15}/></span><b>{task.title}</b></div></td><td><span className="status-chip" style={{ borderColor: task.section_color || "var(--line)" }}>{task.section_name}</span></td><td><span className={`priority-chip priority-${task.priority}`}>{t(faPriority[task.priority] || task.priority, enPriority[task.priority] || task.priority)}</span></td><td>{task.assignee_names || t("تخصیص‌نیافته", "Unassigned")}</td><td className={isLate(task) ? "late-text" : ""}>{formatDate(task.due_date, locale)}</td><td><MessageSquare size={14}/> {task.comments_count || 0}</td></tr>)}</tbody></table>{!filteredTasks.length && <div className="empty-state">{t("با این فیلتر، وظیفه‌ای پیدا نشد.", "No tasks match these filters.")}</div>}</div>}</section>}

        {workspace && view === "all-tasks" && <section className="panel all-tasks-panel"><div className="panel-heading"><div><h3>{t("همه وظایف فضای کاری", "All workspace tasks")}</h3><p>{t("فهرست یکپارچه وظایف در تمام تابلوهای قابل دسترس شما.", "One list across every board you can access.")}</p></div><div className="all-tasks-search"><Search size={15}/><input value={taskHubSearch} onChange={(event) => setTaskHubSearch(event.target.value)} placeholder={t("جست‌وجو در وظایف...", "Search tasks...")}/></div></div><div className="task-hub-filters"><button className={`filter-pill ${taskHubFilter === "all" ? "active" : ""}`} onClick={() => setTaskHubFilter("all")}>{t("همه", "All")} <b>{workspaceTasks.length}</b></button><button className={`filter-pill ${taskHubFilter === "overdue" ? "active" : ""}`} onClick={() => setTaskHubFilter("overdue")}>{t("عقب‌افتاده", "Overdue")} <b>{stats.late}</b></button><button className={`filter-pill ${taskHubFilter === "today" ? "active" : ""}`} onClick={() => setTaskHubFilter("today")}>{t("موعد امروز", "Due today")} <b>{stats.today}</b></button><button className={`filter-pill ${taskHubFilter === "unassigned" ? "active" : ""}`} onClick={() => setTaskHubFilter("unassigned")}>{t("بدون مسئول", "Unassigned")} <b>{stats.unassigned}</b></button><button className={`filter-pill ${taskHubFilter === "urgent" ? "active" : ""}`} onClick={() => setTaskHubFilter("urgent")}>{t("فوری", "Urgent")} <b>{stats.critical}</b></button></div><div className="table-wrap"><table className="tasks-table"><thead><tr><th>{t("وظیفه", "Task")}</th><th>{t("فضا / تابلو", "Team / board")}</th><th>{t("وضعیت", "Status")}</th><th>{t("اولویت", "Priority")}</th><th>{t("مسئولان", "Assignees")}</th><th>{t("موعد", "Due date")}</th></tr></thead><tbody>{taskHubRows.map((task) => <tr key={task.id} onClick={() => openTask(task)}><td><div className="table-task-title"><span className="table-task-icon"><CheckSquare size={15}/></span><b>{task.title}</b></div></td><td>{task.team_name || "—"}<small className="table-subline">{task.board_name || "—"}</small></td><td><span className="status-chip">{task.section_name || "—"}</span></td><td><span className={`priority-chip priority-${task.priority}`}>{t(faPriority[task.priority] || task.priority, enPriority[task.priority] || task.priority)}</span></td><td>{task.assignee_names || t("تخصیص‌نیافته", "Unassigned")}</td><td className={isLate(task) ? "late-text" : ""}>{formatDate(task.due_date, locale)}</td></tr>)}</tbody></table>{!taskHubRows.length && <div className="empty-state"><CheckCircle2 size={26}/><b>{t("وظیفه‌ای با این فیلتر پیدا نشد.", "No tasks match this filter.")}</b><span>{t("فیلتر دیگری را امتحان کنید یا یک وظیفه جدید بسازید.", "Try another filter or create a task.")}</span></div>}</div></section>}

        {workspace && view === "my-tasks" && <section className="panel"><div className="panel-heading"><div><h3>{t("کارهایی که باید پیگیری کنید", "Work assigned to you")}</h3><p>{t("وظایفی که به شما تخصیص داده شده یا ایجاد کرده‌اید.", "Tasks assigned to you or created by you.")}</p></div><div className="inline-filters"><button className={`filter-pill ${stateFilter === "all" ? "active" : ""}`} onClick={() => setStateFilter("all")}>{t("همه", "All")}</button><button className={`filter-pill ${stateFilter === "open" ? "active" : ""}`} onClick={() => setStateFilter("open")}>{t("باز", "Open")}</button><button className={`filter-pill ${stateFilter === "done" ? "active" : ""}`} onClick={() => setStateFilter("done")}>{t("انجام‌شده", "Done")}</button></div></div><div className="table-wrap"><table className="tasks-table"><thead><tr><th>{t("عنوان وظیفه", "Task")}</th><th>{t("تابلو / بخش", "Board / status")}</th><th>{t("اولویت", "Priority")}</th><th>{t("موعد", "Due")}</th><th>{t("توضیحات", "Details")}</th></tr></thead><tbody>{myTasks.filter((task) => stateFilter === "all" || (stateFilter === "open" ? !task.is_done : !!task.is_done)).map((task) => <tr key={task.id} onClick={() => openTask(task)}><td><b>{task.title}</b></td><td>{task.board_name || task.section_name}</td><td><span className={`priority-chip priority-${task.priority}`}>{t(faPriority[task.priority] || task.priority, enPriority[task.priority] || task.priority)}</span></td><td className={isLate(task) ? "late-text" : ""}>{formatDate(task.due_date, locale)}</td><td>{task.description || "—"}</td></tr>)}</tbody></table>{!myTasks.length && <div className="empty-state"><CheckCircle2 size={28}/><b>{t("هنوز وظیفه‌ای به شما متصل نشده است.", "No tasks assigned to you yet.")}</b></div>}</div></section>}

        {workspace && view === "inbox" && <section className="panel"><div className="panel-heading"><div><h3>{t("اعلان‌های شما", "Your notifications")}</h3><p>{t("رویدادها و تغییرات مهم فضای کاری", "Important changes and workspace events")}</p></div><button className="button button-outline" onClick={markAllRead}>{t("علامت‌گذاری همه به‌عنوان خوانده‌شده", "Mark all as read")}</button></div><div className="inbox-list">{notifications.map((item) => <article className={`inbox-item ${!item.read_at ? "unread" : ""}`} key={item.id}><div className="inbox-icon"><Bell size={18}/></div><div className="inbox-copy"><b>{item.title}</b><p>{item.body}</p><span>{formatDate(item.created_at, locale)}</span></div><div className="inbox-actions">{!item.read_at && <button className="icon-button tiny" onClick={async () => { await request(token, `/notifications/${item.id}/read`, "PATCH", {}); refreshNotifications(); }} title={t("خوانده شد", "Mark read")}><Check size={16}/></button>}<button className="icon-button tiny" onClick={async () => { await request(token, `/notifications/${item.id}`, "DELETE"); refreshNotifications(); }} title={t("حذف", "Delete")}><Trash2 size={15}/></button></div></article>)}{!notifications.length && <div className="empty-state"><Inbox size={29}/><b>{t("صندوق اعلان شما خالی است.", "Your inbox is empty.")}</b></div>}</div></section>}

        {workspace && view === "calendar" && <section className="panel calendar-panel"><div className="panel-heading"><div><h3>{t("برنامه زمانی وظایف", "Task calendar")}</h3><p>{t("مهلت‌ها و برنامه تحویل را در یک نگاه ببینید.", "See upcoming deadlines at a glance.")}</p></div><div className="calendar-controls"><button className="icon-button" onClick={() => setCalendarDate(shiftCalendarMonth(calendarDate, -1, locale))}><ChevronRight size={17}/></button><b>{new Intl.DateTimeFormat(locale === "fa" ? "fa-IR-u-ca-persian" : "en-US", { month: "long", year: "numeric" }).format(calendarDate)}</b><button className="icon-button" onClick={() => setCalendarDate(shiftCalendarMonth(calendarDate, 1, locale))}><ChevronLeft size={17}/></button></div></div><CalendarGrid tasks={workspaceTasks} date={calendarDate} locale={locale} onOpen={openTask}/></section>}

        {workspace && view === "teams" && <div className="teams-layout"><section className="panel tree-panel"><div className="panel-heading"><div><h3>{t("ساختار سازمانی", "Organization structure")}</h3><p>{t("از فضای کاری تا تیم‌ها، تابلوها و وظایف", "From workspace to teams, boards, and tasks")}</p></div><span className="panel-mini-icon"><Users size={16}/></span></div><div className="org-tree"><div className="org-node org-root"><BrandMark/><div><small>WORKSPACE</small><b>{workspace?.name}</b></div><span className="org-count">{teams.length} {t("تیم", "teams")}</span></div>{!teams.length && <div className="org-empty-state"><Users size={26}/><b>{t("هنوز تیمی ساخته نشده است", "No teams yet")}</b><span>{t("اولین تیم را ایجاد کنید تا ساختار سازمانی شما شکل بگیرد.", "Create the first team to start building your organization.")}</span><button className="button button-primary" onClick={() => openModal("team")} disabled={!canDo("team.create")}><Plus size={15}/>{t("ایجاد اولین تیم", "Create first team")}</button></div>}{teams.filter((item) => !item.parent_team_id).map((rootTeam) => renderOrgTeam(rootTeam))}</div></section><section className="panel hierarchy-side"><div className="panel-heading"><div><h3>{t("جزئیات تیم فعال", "Active team")}</h3><p>{t("مدیریت سریع اجزای تیم", "Quick team workspace")}</p></div></div><div className="team-summary"><div className="team-large-icon"><Users size={24}/></div><h3>{team?.name || t("تیمی انتخاب نشده", "No team selected")}</h3><p>{team?.description || t("توضیحی برای این تیم ثبت نشده است.", "No description has been added.")}</p></div><div className="team-summary-grid"><div><b>{boards.filter((item) => item.team_id === team?.id).length}</b><span>{t("تابلو", "Boards")}</span></div><div><b>{team?.member_count || "—"}</b><span>{t("عضو", "Members")}</span></div></div><button className="button button-primary button-full" onClick={() => openModal("board")} disabled={!team || !canDo("board.create")}><Plus size={16}/>{t("ایجاد تابلو برای این تیم", "Create board for this team")}</button></section></div>}

        {workspace && view === "members" && <section className="panel members-panel"><div className="panel-heading"><div><h3>{t("اعضای فضای کاری", "Workspace members")}</h3><p>{t("نقش، محدوده مسئولیت و مجوزهای مستقل هر عضو را مدیریت کنید.", "Manage each member's role, responsibility scope, and custom permissions.")}</p></div><div className="member-search"><Search size={15}/><input value={memberSearch} onChange={(event) => setMemberSearch(event.target.value)} placeholder={t("جست‌وجوی عضو", "Find a member")}/></div></div><div className="role-info-strip"><ShieldCheck size={18}/><div><b>{t("کنترل دسترسی چندلایه", "Multi-layer access control")}</b><span>{t("مجوزهای اختصاصی هر عضو بر نقش پایه اولویت دارند و در سمت سرور نیز کنترل می‌شوند.", "Individual permission overrides take precedence over the base role and are enforced by the API.")}</span></div></div><div className="members-table">{members.filter((member) => `${member.name} ${member.email}`.toLowerCase().includes(memberSearch.toLowerCase())).map((member) => <div className="member-row" key={member.id}><div className="member-identity"><Avatar name={member.name}/><div><b>{member.name}</b><span>{member.email}</span></div></div><span className={`role-tag role-${member.role}`}>{t(faRoles[member.role] || member.role, enRoles[member.role] || member.role)}</span><div className="member-role-select"><select value={member.role} disabled={!canDo("workspace.manage_members") || member.role === "owner"} onChange={(event) => changeMemberRole(member, event.target.value)}><option value="admin">{t("مدیر", "Admin")}</option><option value="workspace_admin">{t("مدیر فضای کاری", "Workspace admin")}</option><option value="manager">{t("مدیر", "Manager")}</option><option value="team_admin">{t("مدیر تیم", "Team admin")}</option><option value="project_manager">{t("مدیر پروژه", "Project manager")}</option><option value="member">{t("عضو", "Member")}</option><option value="viewer">{t("مشاهده‌گر", "Viewer")}</option><option value="guest">{t("مهمان", "Guest")}</option></select></div><button className="button button-outline small-button" disabled={!canDo("workspace.manage_members") || member.role === "owner"} onClick={() => { setPermissionEdit(member); const current: Record<string, boolean> = {}; for (const group of permissionGroups) for (const permission of group.items) current[permission] = member.permissions?.[permission] ?? (member.permissionOverrides?.find((row) => row.permission === permission)?.allowed === 1); setPermissionDraft(current); }}>{t("مجوزها", "Permissions")}</button></div>)}{!members.length && <div className="empty-state">{t("هنوز عضوی در این فضای کاری ثبت نشده است.", "No workspace members yet.")}</div>}</div><div className="pending-invites"><div><h4>{t("دعوت‌نامه‌های فعال", "Active invitations")}</h4><p>{t("دعوت‌ها به‌صورت لینک امن و هفت‌روزه ساخته می‌شوند.", "Invitations are generated as secure seven-day links.")}</p></div>{invitations.map((invite) => <span key={invite.id}>{invite.email} · {invite.role}</span>)}</div></section>}

        {workspace && view === "reports" && <><div className="stats-grid report-stats"><StatCard label={t("کل وظایف", "Total tasks")} value={report?.totals?.total ?? 0} hint={t("ثبت‌شده در فضای کاری", "In this workspace")} icon={CheckSquare} accent="violet"/><StatCard label={t("تکمیل‌شده", "Completed")} value={report?.totals?.completed ?? 0} hint={t("خروجی موفق", "Delivered work")} icon={CheckCircle2} accent="green"/><StatCard label={t("عقب‌افتاده", "Overdue")} value={report?.totals?.overdue ?? 0} hint={t("نیازمند اقدام", "Needs action")} icon={AlertCircle} accent="orange"/><StatCard label={t("بدون مسئول", "Unassigned")} value={report?.totals?.unassigned ?? 0} hint={t("نیازمند تخصیص", "Needs an owner")} icon={Users} accent="blue"/></div><div className="report-grid"><section className="panel"><div className="panel-heading"><div><h3>{t("وظایف بر اساس وضعیت", "Tasks by status")}</h3><p>{t("مقایسه حجم کار در ستون‌ها", "Workload across workflow stages")}</p></div></div><div className="report-bars">{(report?.byStatus || []).map((item: any, index: number) => <div className="report-bar-row" key={item.name}><div><span>{item.name}</span><b>{item.value}</b></div><div className="report-bar-track"><span style={{ width: `${Math.max(3, (item.value / Math.max(1, report?.totals?.total || 1)) * 100)}%`, background: ["#8978ed", "#62a3ed", "#e7aa62", "#51b88a"][index % 4] }}/></div></div>)}{!report?.byStatus?.length && <div className="empty-state compact">{t("داده‌ای برای نمایش وجود ندارد.", "No data to display.")}</div>}</div></section><section className="panel"><div className="panel-heading"><div><h3>{t("ترکیب اولویت‌ها", "Priority distribution")}</h3><p>{t("توزیع وظایف بر اساس اهمیت", "Tasks grouped by priority")}</p></div></div><div className="priority-distribution">{(report?.byPriority || []).map((item: any) => <div className="priority-distribution-row" key={item.name}><span className={`priority-bullet priority-${item.name}`}/><b>{t(faPriority[item.name] || item.name, enPriority[item.name] || item.name)}</b><span>{item.value}</span></div>)}{!report?.byPriority?.length && <div className="empty-state compact">{t("داده‌ای برای نمایش وجود ندارد.", "No data to display.")}</div>}</div></section><section className="panel"><div className="panel-heading"><div><h3>{t("روند تکمیل وظایف", "Task completion trend")}</h3><p>{t("وظایف تکمیل‌شده در ۱۴ روز اخیر", "Completed tasks over the last 14 days")}</p></div><span className="panel-mini-icon"><Activity size={15}/></span></div><div className="timeline-chart">{reportTimeline.map((item) => { const max = Math.max(1, ...reportTimeline.map((row) => row.value)); return <div className="timeline-bar" key={item.day} title={`${formatDate(item.day, locale)} · ${item.value}`}><div className="timeline-bar-track"><span style={{ height: `${Math.max(4, item.value / max * 100)}%` }}/></div><small>{new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-US", { day: "numeric" }).format(new Date(`${item.day}T12:00:00`))}</small></div>; })}</div><div className="timeline-foot"><span>{t("۱۴ روز گذشته", "Last 14 days")}</span><b>{reportTimeline.reduce((sum, item) => sum + item.value, 0)} {t("وظیفه تکمیل‌شده", "completed")}</b></div></section><section className="panel report-wide"><div className="panel-heading"><div><h3>{t("ظرفیت اعضا", "Member workload")}</h3><p>{t("تعداد کارهای تخصیص‌یافته و تکمیل‌شده", "Assigned and completed work")}</p></div></div><div className="workload-list">{(report?.workload || []).map((person: any) => <div className="workload-row" key={person.id}><Avatar name={person.name}/><b>{person.name}</b><div className="workload-track"><span style={{ width: `${person.assigned ? person.completed / person.assigned * 100 : 0}%` }}/></div><small>{person.completed}/{person.assigned}</small></div>)}{!report?.workload?.length && <div className="empty-state compact">{t("هنوز وظیفه‌ای به اعضا تخصیص نیافته است.", "No assigned work yet.")}</div>}</div></section><section className="panel report-wide"><div className="panel-heading"><div><h3>{t("عملکرد تیم‌ها", "Team performance")}</h3><p>{t("مقایسه کارهای تکمیل‌شده و کل وظایف", "Completed work compared with total tasks")}</p></div></div><div className="team-performance-list">{(report?.teamPerformance || []).map((item: any) => <div className="performance-row" key={item.name}><div><b>{item.name}</b><span>{item.completed || 0} / {item.total || 0}</span></div><div className="report-bar-track"><span style={{ width: `${item.total ? item.completed / item.total * 100 : 0}%` }}/></div></div>)}</div></section></div></>}

        {workspace && view === "activity" && <section className="panel"><div className="panel-heading"><div><h3>{t("تاریخچه فعالیت‌ها", "Activity history")}</h3><p>{t("ردیابی رویدادها و تغییرات ثبت‌شده در فضای کاری", "A trace of recorded events across your workspace")}</p></div><span className="panel-mini-icon"><Activity size={17}/></span></div><div className="activity-feed">{activity.map((item) => <div className="activity-row" key={item.id}><span className="activity-dot"><Activity size={14}/></span><div><b>{item.actor_name || t("کاربر", "User")} <span>{activityText(item.action, locale)}</span></b><small>{item.entity_type} · {formatDate(item.created_at, locale)}</small></div></div>)}{!activity.length && <div className="empty-state"><Activity size={27}/><b>{t("هنوز فعالیتی ثبت نشده است.", "No activity recorded yet.")}</b></div>}</div></section>}

        {workspace && view === "settings" && <div className="settings-grid"><section className="panel settings-profile"><div className="panel-heading"><div><h3>{t("پروفایل کاربری", "Profile")}</h3><p>{t("اطلاعات پایه حساب خود را مدیریت کنید.", "Manage your account information.")}</p></div></div><div className="profile-preview"><Avatar name={user.name} size="lg"/><div><b>{user.name}</b><span>{user.email}</span><small>{user.role || "member"}</small></div></div><form onSubmit={async (event) => { event.preventDefault(); try { const updated = await request<User>(token, "/me", "PATCH", { name: form.name || user.name, title: form.title || user.title || "" }); setUser(updated); notifyMessage(t("پروفایل به‌روزرسانی شد.", "Profile updated.")); } catch (e: any) { setError(e.message); } }}><label>{t("نام نمایشی", "Display name")}</label><input className="input-control" defaultValue={user.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}/><label>{t("عنوان شغلی", "Job title")}</label><input className="input-control" defaultValue={user.title || ""} placeholder={t("مثلاً مدیر محصول", "e.g. Product manager")} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}/><button className="button button-primary">{t("ذخیره تغییرات", "Save changes")}</button></form></section><section className="panel settings-preferences"><div className="panel-heading"><div><h3>{t("ترجیحات محیط", "Workspace preferences")}</h3><p>{t("ظاهر و زبان محیط را مطابق ترجیح خود تنظیم کنید.", "Personalize your language and appearance.")}</p></div></div><div className="preference-row"><div className="preference-icon"><Moon size={18}/></div><div><b>{t("پوسته نمایشی", "Appearance")}</b><span>{t("حالت روشن یا تاریک", "Light or dark mode")}</span></div><button className="toggle-control" onClick={changeTheme}><span className={theme === "dark" ? "active" : ""}/></button></div><div className="preference-row"><div className="preference-icon"><Globe size={18}/></div><div><b>{t("زبان رابط کاربری", "Interface language")}</b><span>{locale === "fa" ? "فارسی · راست‌چین" : "English · Left to right"}</span></div><button className="button button-outline small-button" onClick={changeLocale}>{locale === "fa" ? "English" : "فارسی"}</button></div><div className="preference-row"><div className="preference-icon"><ShieldCheck size={18}/></div><div><b>{t("مدیریت دسترسی", "Access management")}</b><span>{t("نقش و مجوز اعضای فضای کاری", "Roles and member permissions")}</span></div><button className="button button-outline small-button" onClick={() => changeView("members")}>{t("مدیریت", "Manage")}</button></div><div className="preference-row"><div className="preference-icon"><Download size={18}/></div><div><b>{t("پشتیبان گزارش‌ها", "Report export")}</b><span>{t("دریافت خروجی CSV از وظایف", "Download tasks as CSV")}</span></div><button className="button button-outline small-button" onClick={exportReport}>{t("دریافت", "Export")}</button></div></section><section className="panel settings-about"><BrandMark large/><div><h3>MR Workspace</h3><p>{t("فضایی برای تمرکز، همکاری و تحویل بهتر.", "A workspace for focus, collaboration, and better delivery.")}</p><small>Version 1.2.1 · SQLite edition</small></div></section></div>}
      </div>
      <footer className="app-footer"><span>© {new Date().getFullYear()} MR Workspace</span><span>{t("شفافیت در کار، آرامش در اجرا", "Clarity in work. Confidence in delivery.")}</span><button type="button" className="footer-link" onClick={() => changeView("settings")}>{t("تنظیمات و امنیت", "Settings & security")}</button></footer>
    </main>

    {taskPanel && taskDetail && <div className="drawer-overlay" onMouseDown={(event) => event.target === event.currentTarget && setTaskPanel(false)}><aside className="task-drawer" role="dialog" aria-modal="true" aria-label={t("جزئیات وظیفه", "Task details")}><div className="drawer-header"><span className="drawer-kicker"><CheckSquare size={14}/>{t("جزئیات وظیفه", "TASK DETAILS")}</span><button className="icon-button" onClick={() => setTaskPanel(false)}><X size={18}/></button></div><div className="drawer-content"><div className="task-detail-heading"><div className="task-detail-heading-top"><span className={`priority-chip priority-${taskDetail.task.priority}`}>{t(faPriority[taskDetail.task.priority] || taskDetail.task.priority, enPriority[taskDetail.task.priority] || taskDetail.task.priority)}</span><div className="task-detail-tools"><button className="icon-button tiny" disabled={!canDo("task.update")} onClick={() => { setTaskEditForm({ title: taskDetail.task.title || "", description: taskDetail.task.description || "" }); setTaskEditMode(!taskEditMode); }} title={t("ویرایش وظیفه", "Edit task")}><Pencil size={14}/></button><button className="icon-button tiny danger-icon" disabled={!canDo("task.archive")} onClick={archiveTask} title={t("بایگانی", "Archive task")}><Archive size={14}/></button></div></div>{taskEditMode ? <form className="task-edit-form" onSubmit={saveTaskChanges}><input className="input-control" value={taskEditForm.title} onChange={(event) => setTaskEditForm((current) => ({ ...current, title: event.target.value }))} maxLength={200} required/><textarea className="input-control" rows={4} value={taskEditForm.description} onChange={(event) => setTaskEditForm((current) => ({ ...current, description: event.target.value }))} maxLength={10000} placeholder={t("توضیحات وظیفه", "Task description")}/><div><button type="button" className="button button-outline small-button" onClick={() => setTaskEditMode(false)}>{t("لغو", "Cancel")}</button><button className="button button-primary small-button">{t("ذخیره", "Save")}</button></div></form> : <><h2>{taskDetail.task.title}</h2><p>{taskDetail.task.description || t("توضیحی برای این وظیفه ثبت نشده است.", "No description yet.")}</p></>}</div><div className="task-detail-fields"><div><small>{t("وضعیت", "Status")}</small><select className="input-control" value={taskDetail.task.section_id} disabled={!canDo("task.move")} onChange={async (event) => { try { await request(token, `/tasks/${taskDetail.task.id}`, "PATCH", { sectionId: event.target.value }); setTaskDetail(await request(token, `/tasks/${taskDetail.task.id}`)); await refreshBoard(); await refreshWorkspaceTasks(); } catch (e: any) { setError(e.message); } }}>{sections.map((section) => <option key={section.id} value={section.id}>{section.name}</option>)}</select></div><div><small>{t("اولویت", "Priority")}</small><select className="input-control" value={taskDetail.task.priority} disabled={!canDo("task.update")} onChange={async (event) => { try { await request(token, `/tasks/${taskDetail.task.id}`, "PATCH", { priority: event.target.value }); setTaskDetail(await request(token, `/tasks/${taskDetail.task.id}`)); await refreshBoard(); await refreshWorkspaceTasks(); } catch (e: any) { setError(e.message); } }}>{Object.entries(faPriority).map(([key, value]) => <option key={key} value={key}>{t(value, enPriority[key])}</option>)}</select></div><div><small>{t("مهلت انجام", "Due date")}</small><input type="date" className="input-control" disabled={!canDo("task.update")} value={taskDetail.task.due_date || ""} onChange={async (event) => { try { await request(token, `/tasks/${taskDetail.task.id}`, "PATCH", { dueDate: event.target.value || null }); setTaskDetail(await request(token, `/tasks/${taskDetail.task.id}`)); await refreshBoard(); await refreshWorkspaceTasks(); } catch (e: any) { setError(e.message); } }}/></div></div>{taskDetail.childTasks?.length > 0 && <div className="drawer-section"><div className="drawer-section-heading"><h3>{t("وظایف زیرمجموعه", "Child tasks")}</h3><span>{taskDetail.childTasks.length}</span></div><div className="child-task-list">{taskDetail.childTasks.map((child: Task) => <button key={child.id} onClick={() => openTask(child)}><CircleDot size={14}/><span>{child.title}</span><ChevronLeft size={13}/></button>)}</div></div>}<div className="drawer-section"><div className="drawer-section-heading"><h3>{t("مسئولان", "Assignees")}</h3><span>{taskDetail.assignees.length}</span></div><div className="assignee-picker detail-assignee-picker">{members.map((member) => <label key={member.id}><input type="checkbox" disabled={!canDo("task.assign")} checked={taskDetail.assignees.some((item: any) => item.id === member.id)} onChange={async (event) => { const ids = taskDetail.assignees.map((item: any) => item.id); const next = event.target.checked ? [...ids, member.id] : ids.filter((id: string) => id !== member.id); try { await request(token, `/tasks/${taskDetail.task.id}`, "PATCH", { assigneeIds: next }); setTaskDetail(await request(token, `/tasks/${taskDetail.task.id}`)); await refreshBoard(); await refreshWorkspaceTasks(); await refreshNotifications(); } catch (e: any) { setError(e.message); } }}/><Avatar name={member.name} size="sm"/><span>{member.name}</span></label>)}</div></div><div className="drawer-section"><div className="drawer-section-heading"><h3>{t("زیر‌وظایف", "Subtasks")}</h3><span>{taskDetail.subtasks.filter((item: any) => item.done).length}/{taskDetail.subtasks.length}</span></div><div className="subtask-progress"><span style={{ width: `${taskDetail.subtasks.length ? taskDetail.subtasks.filter((item: any) => item.done).length / taskDetail.subtasks.length * 100 : 0}%` }}/></div><div className="subtask-list">{taskDetail.subtasks.map((item: any) => <label className={`subtask-item ${item.done ? "completed" : ""}`} key={item.id}><input type="checkbox" disabled={!canDo("task.update")} checked={!!item.done} onChange={() => toggleSubtask(item)}/><span>{item.title}</span></label>)}</div><form className="subtask-form" onSubmit={addSubtask}><input className="input-control" disabled={!canDo("task.update")} value={subtaskTitle} onChange={(event) => setSubtaskTitle(event.target.value)} placeholder={t("افزودن زیر‌وظیفه...", "Add a subtask...")}/><button className="icon-button primary-icon" disabled={!canDo("task.update") || !subtaskTitle.trim()}><Plus size={16}/></button></form></div><div className="drawer-section"><div className="drawer-section-heading"><h3>{t("گفت‌وگو و دیدگاه‌ها", "Comments & discussion")}</h3><span>{taskDetail.comments.length}</span></div><div className="comment-list">{taskDetail.comments.map((item: any) => <div className="comment-item" key={item.id}><Avatar name={item.author} size="sm"/><div><div className="comment-meta"><b>{item.author}</b><small>{formatDate(item.created_at, locale)}</small></div><p>{item.body}</p></div></div>)}{!taskDetail.comments.length && <div className="empty-comments">{t("هنوز دیدگاهی ثبت نشده؛ گفتگو را شروع کنید.", "No comments yet. Start the conversation.")}</div>}</div><form className="comment-form" onSubmit={addComment}><textarea value={comment} disabled={!canDo("task.comment")} onChange={(event) => setComment(event.target.value)} placeholder={t("نظر خود را بنویسید...", "Write a comment...")} rows={3}/><button className="button button-primary" disabled={!canDo("task.comment") || !comment.trim()}><Send size={15}/>{t("ارسال دیدگاه", "Send comment")}</button></form></div><div className="drawer-section"><div className="drawer-section-heading"><h3>{t("تاریخچه این وظیفه", "Task activity")}</h3></div>{taskDetail.activities.map((item: any) => <div className="mini-activity" key={item.id}><span/><div><b>{item.actor_name || t("کاربر", "User")}</b><small>{activityText(item.action, locale)} · {formatDate(item.created_at, locale)}</small></div></div>)}</div></div></aside></div>}

    {permissionEdit && <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setPermissionEdit(null)}><div className="permission-modal" role="dialog" aria-modal="true" aria-label={t("مجوزهای اختصاصی", "Custom permissions")}><div className="modal-heading"><div><span className="eyebrow">ACCESS CONTROL</span><h2>{t("مجوزهای اختصاصی", "Custom permissions")}</h2><p>{permissionEdit.name} · {t(faRoles[permissionEdit.role] || permissionEdit.role, enRoles[permissionEdit.role] || permissionEdit.role)}</p></div><button className="icon-button" onClick={() => setPermissionEdit(null)}><X size={18}/></button></div><div className="permission-list">{permissionGroups.map((group) => <div className="permission-group" key={group.title}><h4>{t(group.title, group.title === "فضای کاری" ? "Workspace" : group.title === "تیم‌ها" ? "Teams" : group.title === "تابلوها" ? "Boards" : group.title === "وظایف" ? "Tasks" : "Reporting & administration")}</h4><div>{group.items.map((permission) => <label key={permission}><span>{t(permissionLabels[permission] || permission, permissionLabelsEn[permission] || permission)}</span><input type="checkbox" checked={!!permissionDraft[permission]} onChange={(event) => setPermissionDraft((current) => ({ ...current, [permission]: event.target.checked }))}/></label>)}</div></div>)}</div><div className="modal-actions"><button className="button button-outline" onClick={() => setPermissionEdit(null)}>{t("انصراف", "Cancel")}</button><button className="button button-primary" onClick={savePermissions}>{t("ذخیره دسترسی‌ها", "Save permissions")}</button></div></div></div>}

    {modal && <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setModal(null)}><form className="form-modal" role="dialog" aria-modal="true" aria-labelledby="create-dialog-title" onSubmit={submitModal}><div className="modal-heading"><div><span className="eyebrow">MR WORKSPACE / {t("ایجاد و راه‌اندازی", "CREATE & SET UP")}</span><h2 id="create-dialog-title">{modal === "workspace" ? t("فضای کاری جدید", "New workspace") : modal === "team" ? t("ایجاد تیم", "Create team") : modal === "board" ? t("ایجاد تابلو", "Create board") : modal === "task" ? t("ایجاد وظیفه", "Create task") : modal === "section" ? t("افزودن ستون", "Add column") : t("افزودن عضو", "Add member")}</h2><p>{t("اطلاعات موردنیاز را تکمیل کنید.", "Fill in the details to continue.")}</p></div><button type="button" className="icon-button" onClick={() => setModal(null)}><X size={18}/></button></div>
      {(modal === "workspace" || modal === "team" || modal === "board") && <><label>{t("نام", "Name")}</label><input className="input-control" value={form.name || ""} onChange={(event) => setForm({ ...form, name: event.target.value })} required minLength={2} placeholder={modal === "team" ? t("مثلاً تیم طراحی محصول", "e.g. Product design") : modal === "board" ? t("مثلاً نقشه راه محصول", "e.g. Product roadmap") : t("نام فضای کاری", "Workspace name")}/><label>{t("توضیحات", "Description")}</label><textarea className="input-control" rows={3} value={form.description || ""} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder={t("توضیح کوتاه و کاربردی...", "A short description...")}/></>}
      {modal === "team" && <><label>{t("تیم والد (اختیاری)", "Parent team (optional)")}</label><select className="input-control" value={form.parentTeamId || ""} onChange={(event) => setForm({ ...form, parentTeamId: event.target.value || null })}><option value="">{t("تیم سطح اول", "Top-level team")}</option>{teams.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><label>{t("رنگ شناسایی", "Team color")}</label><input className="color-input" type="color" value={form.color || "#8273ef"} onChange={(event) => setForm({ ...form, color: event.target.value })}/></>}
      {modal === "board" && <><label>{t("تیم", "Team")}</label><select className="input-control" value={team?.id || ""} disabled><option value={team?.id}>{team?.name}</option></select><label>{t("تابلوی والد (اختیاری)", "Parent board (optional)")}</label><select className="input-control" value={form.parentBoardId || ""} onChange={(event) => setForm({ ...form, parentBoardId: event.target.value || null })}><option value="">{t("بدون والد", "No parent")}</option>{boards.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></>}
      {modal === "task" && <>{board && <div className="form-context"><FolderKanban size={15}/><span>{team?.name || "—"}</span><ChevronLeft size={12}/><b>{board.name}</b></div>}<label>{t("عنوان وظیفه", "Task title")}</label><input className="input-control" value={form.title || ""} onChange={(event) => setForm({ ...form, title: event.target.value })} required maxLength={200} placeholder={t("چه کاری باید انجام شود؟", "What needs to be done?")}/><div className="form-two-col"><div><label>{t("وضعیت اولیه", "Initial status")}</label><select className="input-control" value={form.sectionId || sections[0]?.id || ""} onChange={(event) => setForm({ ...form, sectionId: event.target.value })}>{sections.map((section) => <option key={section.id} value={section.id}>{section.name}</option>)}</select></div><div><label>{t("اولویت", "Priority")}</label><select className="input-control" value={form.priority || "normal"} onChange={(event) => setForm({ ...form, priority: event.target.value })}>{Object.entries(faPriority).map(([key, value]) => <option key={key} value={key}>{t(value, enPriority[key])}</option>)}</select></div></div><label>{t("مهلت انجام", "Due date")}</label><input className="input-control" type="date" value={form.dueDate || ""} onChange={(event) => setForm({ ...form, dueDate: event.target.value || null })}/><label>{t("مسئولان وظیفه", "Assignees")} {(form.assigneeIds || []).length > 0 && <span className="field-count">({(form.assigneeIds || []).length})</span>}</label><div className="assignee-picker">{members.map((member) => <label key={member.id}><input type="checkbox" checked={(form.assigneeIds || []).includes(member.id)} onChange={(event) => setForm((current) => ({ ...current, assigneeIds: event.target.checked ? [...(current.assigneeIds || []), member.id] : (current.assigneeIds || []).filter((id: string) => id !== member.id) }))}/><Avatar name={member.name} size="sm"/><span>{member.name}</span></label>)}{!members.length && <small>{t("هنوز عضوی برای تخصیص وجود ندارد.", "No workspace members are available yet.")}</small>}</div><details className="advanced-task-fields"><summary>{t("جزئیات تکمیلی (اختیاری)", "Additional details (optional)")}</summary><label>{t("توضیحات", "Description")}</label><textarea className="input-control" rows={3} value={form.description || ""} onChange={(event) => setForm({ ...form, description: event.target.value })}/><label>{t("تاریخ شروع", "Start date")}</label><input className="input-control" type="date" value={form.startDate || ""} onChange={(event) => setForm({ ...form, startDate: event.target.value || null })}/><label>{t("ساعت تخمینی", "Estimated hours")}</label><input className="input-control" type="number" min="0" step="0.5" value={form.estimatedHours || ""} onChange={(event) => setForm({ ...form, estimatedHours: event.target.value ? Number(event.target.value) : undefined })}/><label>{t("وظیفه والد (اختیاری)", "Parent task (optional)")}</label><select className="input-control" value={form.parentTaskId || ""} onChange={(event) => setForm({ ...form, parentTaskId: event.target.value || null })}><option value="">{t("بدون والد", "No parent")}</option>{tasks.filter((item) => !item.parent_task_id).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></details></>}
      {modal === "section" && <><label>{t("نام ستون", "Column name")}</label><input className="input-control" value={form.name || ""} onChange={(event) => setForm({ ...form, name: event.target.value })} required minLength={1} maxLength={80} autoFocus placeholder={t("مثلاً در انتظار تأیید", "e.g. Awaiting approval")}/><label>{t("رنگ ستون", "Column color")}</label><input className="color-input" type="color" value={form.color || "#8992a6"} onChange={(event) => setForm({ ...form, color: event.target.value })}/><label className="checkbox-row"><input type="checkbox" checked={!!form.isDone} onChange={(event) => setForm({ ...form, isDone: event.target.checked })}/><span>{t("این ستون نشان‌دهنده کار تکمیل‌شده است", "Treat tasks in this column as completed")}</span></label></>}
      {modal === "member" && <><label>{t("ایمیل عضو", "Member email")}</label><input className="input-control" type="email" value={form.email || ""} onChange={(event) => setForm({ ...form, email: event.target.value })} required placeholder="name@company.com"/><label>{t("نقش پایه", "Base role")}</label><select className="input-control" value={form.role || "member"} onChange={(event) => setForm({ ...form, role: event.target.value })}><option value="admin">{t("مدیر", "Admin")}</option><option value="workspace_admin">{t("مدیر فضای کاری", "Workspace admin")}</option><option value="manager">{t("مدیر", "Manager")}</option><option value="team_admin">{t("مدیر تیم", "Team admin")}</option><option value="project_manager">{t("مدیر پروژه", "Project manager")}</option><option value="member">{t("عضو", "Member")}</option><option value="viewer">{t("مشاهده‌گر", "Viewer")}</option><option value="guest">{t("مهمان", "Guest")}</option></select><label className="checkbox-row"><input type="checkbox" checked={!!form.createInvite} onChange={(event) => setForm({ ...form, createInvite: event.target.checked })}/><span>{t("ایجاد لینک دعوت (برای کاربری که هنوز حساب ندارد)", "Create invite link (for a user without an account)")}</span></label><small className="form-hint">{t("اگر کاربر قبلاً ثبت‌نام کرده، ایمیل را مستقیم اضافه کنید. در غیر این صورت لینک دعوت امن ساخته می‌شود.", "Add an existing user directly, or generate a secure invitation link for a new user.")}</small></>}
      {error && <div className="inline-error">{error}</div>}<div className="modal-actions"><button type="button" className="button button-outline" onClick={() => setModal(null)}>{t("انصراف", "Cancel")}</button><button className="button button-primary" disabled={loading}>{loading ? t("در حال ایجاد...", "Creating...") : t("ایجاد", "Create")} <ArrowUpRight size={16}/></button></div>
    </form></div>}
  </div>;
}

function StatCard({ label, value, hint, icon: Icon, accent }: { label: string; value: number | string; hint: string; icon: any; accent: string }) {
  return <article className="stat-card"><div className={`stat-icon ${accent}`}><Icon size={18}/></div><div className="stat-label">{label}</div><div className="stat-value">{value ?? 0}</div><div className="stat-hint">{hint}</div><span className={`stat-decoration ${accent}`}/></article>;
}
function TaskRow({ task, locale, onOpen }: { task: Task; locale: string; onOpen: () => void }) {
  return <button className="recent-task-row" onClick={onOpen}><span className="recent-task-check"><Circle size={16}/></span><span className="recent-task-name"><b>{task.title}</b><small>{task.section_name || "—"}</small></span><span className={`priority-chip priority-${task.priority}`}>{locale === "fa" ? faPriority[task.priority] : enPriority[task.priority]}</span><span className={isLate(task) ? "late-text" : "recent-task-date"}><CalendarDays size={13}/>{formatDate(task.due_date, locale)}</span><ChevronLeft size={15}/></button>;
}
function persianCalendarParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", { year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date);
  return { year: Number(parts.find((part) => part.type === "year")?.value), month: Number(parts.find((part) => part.type === "month")?.value), day: Number(parts.find((part) => part.type === "day")?.value) };
}
function shiftCalendarMonth(date: Date, delta: number, locale: string) {
  if (locale !== "fa") return new Date(date.getFullYear(), date.getMonth() + delta, 1, 12);
  const current = persianCalendarParts(date);
  const start = new Date(date); start.setHours(12, 0, 0, 0); start.setDate(start.getDate() - current.day + 1);
  const target = new Date(start); target.setDate(target.getDate() + delta * 32);
  const targetParts = persianCalendarParts(target);
  target.setDate(target.getDate() - targetParts.day + 1);
  return target;
}
function CalendarGrid({ tasks, date, locale, onOpen }: { tasks: Task[]; date: Date; locale: string; onOpen: (task: Task) => void }) {
  const fa = locale === "fa";
  let days: number, offset: number, getDateKey: (day: number) => string;
  if (fa) {
    const parts = persianCalendarParts(date);
    const start = new Date(date); start.setHours(12, 0, 0, 0); start.setDate(start.getDate() - parts.day + 1);
    const sameMonth = (value: Date) => { const p = persianCalendarParts(value); return p.year === parts.year && p.month === parts.month; };
    days = 1; const cursor = new Date(start); cursor.setDate(cursor.getDate() + 1);
    while (sameMonth(cursor) && days < 32) { days++; cursor.setDate(cursor.getDate() + 1); }
    offset = (start.getDay() + 1) % 7;
    getDateKey = (day) => { const actual = new Date(start); actual.setDate(actual.getDate() + day - 1); return actual.toISOString().slice(0, 10); };
  } else {
    const year = date.getFullYear(), month = date.getMonth();
    days = new Date(year, month + 1, 0).getDate(); offset = new Date(year, month, 1).getDay();
    getDateKey = (day) => `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  const weekdays = fa ? ["ش", "ی", "د", "س", "چ", "پ", "ج"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const cells = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, index) => index + 1)];
  const todayKey = new Date().toISOString().slice(0, 10);
  return <div className="calendar-grid"><div className="calendar-weekdays">{weekdays.map((day) => <span key={day}>{day}</span>)}</div><div className="calendar-days">{cells.map((day, index) => { const key = day ? getDateKey(day) : ""; const dayTasks = day ? tasks.filter((task) => task.due_date === key) : []; const today = !!day && key === todayKey; return <div className={`calendar-cell ${!day ? "blank" : ""} ${today ? "today" : ""}`} key={`${day || "blank"}-${index}`}>{day && <><span className="calendar-day-number">{fa ? new Intl.NumberFormat("fa-IR").format(day) : day}</span><div className="calendar-events">{dayTasks.slice(0, 3).map((task) => <button key={task.id} className={`calendar-event ${task.is_done ? "done" : ""}`} onClick={() => onOpen(task)} title={task.title}><i style={{ background: task.section_color || "#8273ef" }}/><span>{task.title}</span></button>)}{dayTasks.length > 3 && <small>+{dayTasks.length - 3} {fa ? "مورد دیگر" : "more"}</small>}</div></>}</div>; })}</div></div>;
}
function activityText(action: string, locale: string) {
  const fa: Record<string, string> = { created: "ایجاد کرد", updated: "به‌روزرسانی کرد", archived: "بایگانی کرد", commented: "دیدگاه ثبت کرد", member_added: "عضو جدید افزود", member_permissions_updated: "دسترسی‌ها را تغییر داد", subtask_created: "زیر‌وظیفه ایجاد کرد", subtask_updated: "زیر‌وظیفه را تغییر داد" };
  const en: Record<string, string> = { created: "created", updated: "updated", archived: "archived", commented: "commented", member_added: "added a member", member_permissions_updated: "updated permissions", subtask_created: "created a subtask", subtask_updated: "updated a subtask" };
  return (locale === "fa" ? fa : en)[action] || action;
}
