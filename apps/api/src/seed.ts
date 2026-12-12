import bcrypt from "bcryptjs";
import { db } from "./db.js";
import { migrate } from "./schema.js";

migrate();

// A clean bootstrap creates exactly one account. No workspace, team, board,
// task, comment, notification, or other demonstration records are generated.
const email = "demo@example.com";
const password = process.env.DEMO_PASSWORD || "Demo1234!";
const passwordHash = bcrypt.hashSync(password, 12);

db.prepare(`
  INSERT INTO users (id, name, email, password_hash, role)
  VALUES (lower(hex(randomblob(16))), 'Demo User', ?, ?, 'owner')
  ON CONFLICT(email) DO UPDATE SET
    name = excluded.name,
    password_hash = excluded.password_hash,
    role = 'owner'
`).run(email, passwordHash);

console.log("Seed completed. Only the demo owner account was ensured.");
console.log(`Demo login: ${email} / ${password}`);
