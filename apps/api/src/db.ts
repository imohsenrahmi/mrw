import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

// Resolve paths from the repository root, independent of whether the process
// was started from the repo root or from an npm workspace.
const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, "../../..");
dotenv.config({ path: path.join(projectRoot, ".env") });
const raw = process.env.DATABASE_URL || path.join(projectRoot, "database", "app.sqlite");
const dbPath = path.isAbsolute(raw) ? raw : path.resolve(projectRoot, raw);
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
export const db = new Database(dbPath);
db.pragma("foreign_keys = ON");
db.pragma("journal_mode = WAL");
db.pragma("busy_timeout = 5000");
