# راهنمای استقرار MR Workspace روی Render

این نسخه برای استقرار دو سرویس مستقل (API و وب) آماده شده است. برای نصب و Build محلی روی ویندوز نیازی به Python نیست؛ نصب وابستگی‌های native مانند `better-sqlite3` در محیط لینوکسی Render انجام می‌شود.

## ۱) API

یک سرویس از نوع **Web Service** بسازید:

- Root Directory: خالی (ریشه مخزن)
- Runtime: Node
- Build Command:

```bash
npm ci --include=dev --no-audit --no-fund && npm run build -w @tmp/api
```

- Start Command:

```bash
node apps/api/dist/migrate.js && node apps/api/dist/seed.js && node apps/api/dist/server.js
```

Environment Variables:

| Key | Value |
|---|---|
| `NODE_ENV` | `production` |
| `HOST` | `0.0.0.0` |
| `DATABASE_URL` | `/var/data/app.sqlite` |
| `JWT_SECRET` | یک مقدار تصادفی و محرمانه با حداقل ۳۲ کاراکتر |
| `DEMO_PASSWORD` | رمز قوی و اختصاصی برای حساب دمو |
| `CORS_ORIGIN` | آدرس کامل سرویس وب، مانند `https://mr-workspace-web.onrender.com` |

برای سرویس API یک **Persistent Disk** اضافه کنید:

- Mount Path: `/var/data`
- Size: متناسب با نیاز پروژه

بدون دیسک پایدار، فایل SQLite ممکن است با جایگزینی یا راه‌اندازی مجدد سرویس از بین برود.

## ۲) وب

یک Web Service جداگانه بسازید:

- Root Directory: خالی (ریشه مخزن)
- Runtime: Node
- Build Command:

```bash
npm ci --include=dev --no-audit --no-fund && npm run build -w @tmp/web
```

- Start Command:

```bash
npx next start apps/web -p $PORT -H 0.0.0.0
```

Environment Variable:

| Key | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | آدرس API به‌همراه `/api/v1`، مانند `https://mr-workspace-api.onrender.com/api/v1` |

پس از استقرار وب، مقدار `CORS_ORIGIN` در API را دقیقاً برابر آدرس سرویس وب قرار دهید و API را مجدداً Deploy کنید.

## ۳) حساب دمو

فرمان Start سرویس API ابتدا migrationها را اجرا می‌کند و سپس `seed` را اجرا می‌کند. در نتیجه حساب زیر ایجاد یا رمز آن مطابق `DEMO_PASSWORD` به‌روزرسانی می‌شود:

- Email: `demo@example.com`
- Password: مقدار متغیر محیطی `DEMO_PASSWORD`

Seed فقط حساب دمو را ایجاد/به‌روزرسانی می‌کند و فضای کاری، تیم، تابلو یا وظیفه نمونه نمی‌سازد. رمز پیش‌فرض داخل کد برای استقرار عمومی مناسب نیست؛ حتماً `DEMO_PASSWORD` را در Render تنظیم کنید.

## ۴) انتشار تغییرات

پس از جایگزین‌کردن فایل‌های این بسته با فایل‌های پروژه فعلی، در PowerShell و از ریشه مخزن:

```powershell
git add .
git commit -m "Fix Render deployment configuration"
git push
```

برای این اصلاحات لازم نیست روی ویندوز `npm install` اجرا کنید. Render وابستگی‌ها را هنگام Build در محیط لینوکسی نصب می‌کند.

## نکات

- نسخه Node با فایل `.node-version` روی `24.13.1` پین شده است تا Render به‌صورت ناخواسته Node 26 انتخاب نکند.
- Build API از `--include=dev` استفاده می‌کند؛ چون TypeScript و تایپ‌های موردنیاز در `devDependencies` قرار دارند.
- `better-sqlite3` یک ماژول native است و باید برای سیستم‌عامل/نسخه Node مقصد نصب یا ساخته شود؛ وابستگی‌های ویندوز را به Render منتقل نکنید.
- این راهنما پیکربندی استقرار را مشخص می‌کند؛ موفقیت Build و اجرای نهایی باید از لاگ‌های هر دو سرویس در Render تأیید شود.
