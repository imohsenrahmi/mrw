import path from "node:path";
import { fileURLToPath } from "node:url";
import next from "next";
import { app } from "./apps/api/dist/server.js";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "0.0.0.0";
const webDir = path.join(rootDir, "apps", "web");

const nextApp = next({
  dev: process.env.NODE_ENV !== "production",
  dir: webDir,
});
const handleNextRequest = nextApp.getRequestHandler();

await nextApp.prepare();

// API routes are registered by the Express app first. All remaining requests
// (pages, Next assets, and static files) are delegated to Next.js.
app.use((req, res) => handleNextRequest(req, res));

app.listen(port, host, () => {
  console.log(`MR Workspace is listening at http://${host}:${port}`);
});
