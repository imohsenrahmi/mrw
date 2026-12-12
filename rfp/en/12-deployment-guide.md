# 12 — Deployment Guide
## Requirements
Node.js 20.10+, npm 10+ and persistent disk for SQLite.

## Local Setup
```bash
cp .env.example .env
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

Next.js listens on port 3000; Express listens on port 4000. Configure `CORS_ORIGIN` to match the frontend origin.

## Environment
Set `PORT`, `HOST`, `WEB_URL`, `API_BASE_URL`, `DATABASE_URL`, `JWT_SECRET`, `ACCESS_TOKEN_EXPIRES_IN`, `UPLOAD_DIR`, `MAX_UPLOAD_SIZE`, `CORS_ORIGIN` and `LOG_LEVEL`.

## Backups
Use SQLite's backup API or a safe quiesced backup process. Do not copy a live database file while writes are in progress. Include the database and uploaded files in the backup policy.

Run migrations before deployment. Keep `.env`, database files and uploads outside source control. Seed demo data only in development.
