# 12 — راهنمای استقرار و راه‌اندازی
## نیازمندی
Node.js 20.10+، npm 10+ و فضای دیسک پایدار برای SQLite.

## نصب محلی
```bash
cp .env.example .env
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

## سرویس‌ها
Next.js روی پورت 3000 و Express روی پورت 4000 اجرا می‌شوند. `CORS_ORIGIN` باید با دامنه Frontend منطبق باشد.

## متغیرهای محیطی
`PORT`, `HOST`, `WEB_URL`, `API_BASE_URL`, `DATABASE_URL`, `JWT_SECRET`, `ACCESS_TOKEN_EXPIRES_IN`, `UPLOAD_DIR`, `MAX_UPLOAD_SIZE`, `CORS_ORIGIN`, `LOG_LEVEL`.

## پشتیبان‌گیری
برای SQLite، ابتدا برنامه را در وضعیت سازگار قرار دهید یا از SQLite Backup API استفاده کنید؛ از کپی خام دیتابیس در زمان نوشتن فعال خودداری شود. فایل DB، WAL و مسیر ذخیره فایل‌ها باید در سیاست Backup لحاظ شوند.

## Production
`npm run build` و سپس سرویس API و Next را با Process Manager اجرا کنید. فایل `.env` و دیتابیس باید خارج از Git باشند. Seed آزمایشی فقط در محیط توسعه اجرا شود.
