import bcrypt from "bcryptjs";
import { db } from "./db.js";
import { migrate } from "./schema.js";

migrate();

const email = "demo@example.com";
const password = process.env.DEMO_PASSWORD || "Demo1234!";
const passwordHash = bcrypt.hashSync(password, 12);

// Deliberately destructive. This command is separate from db:seed so normal
// password/bootstrap operations never erase real workspace data.
const reset = db.transaction(() => {
  db.exec(`
    DELETE FROM checklist_items;
    DELETE FROM checklists;
    DELETE FROM task_dependencies;
    DELETE FROM task_labels;
    DELETE FROM task_assignees;
    DELETE FROM comments;
    DELETE FROM subtasks;
    DELETE FROM labels;
    DELETE FROM notifications;
    DELETE FROM notification_preferences;
    DELETE FROM activity_logs;
    DELETE FROM invitations;
    DELETE FROM board_member_permissions;
    DELETE FROM team_member_permissions;
    DELETE FROM workspace_member_permissions;
    DELETE FROM board_members;
    DELETE FROM team_members;
    DELETE FROM workspace_members;
    DELETE FROM tasks;
    DELETE FROM sections;
    DELETE FROM boards;
    DELETE FROM teams;
    DELETE FROM workspaces;
    DELETE FROM users WHERE lower(email) <> lower('${email}');
  `);
  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role)
    VALUES (lower(hex(randomblob(16))), 'Demo User', ?, ?, 'owner')
    ON CONFLICT(email) DO UPDATE SET
      name=excluded.name, password_hash=excluded.password_hash, role='owner'
  `).run(email, passwordHash);
});

reset();
console.log("Database reset completed.");
console.log("All workspaces and application data were removed.");
console.log(`Only demo owner remains: ${email} / ${password}`);
