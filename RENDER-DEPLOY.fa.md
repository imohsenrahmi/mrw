# راهنمای استقرار MR Workspace روی Render (یک Web Service)

این نسخه Frontend مبتنی بر Next.js و API مبتنی بر Express را در **یک پردازش و یک Web Service** اجرا می‌کند. مسیرهای API با `/api/v1` و رابط کاربری از ریشه دامنه در دسترس هستند.

## ۱) ساخت Web Service

در Render یک سرویس از نوع **Web Service** بسازید و Repository پروژه را متصل کنید:

- Root Directory: خالی (ریشه مخزن)
- Runtime: Node
- Build Command:

```bash
npm ci --include=dev --no-audit --no-fund && npm run build
```

- Start Command:

```bash
npm start
```

## ۲) متغیرهای محیطی

در بخش Environment سرویس، این مقادیر را اضافه کنید:

| Key | Value |
|---|---|
| `NODE_ENV` | `production` |
| `HOST` | `0.0.0.0` |
| `DATABASE_URL` | `/var/data/app.sqlite` |
| `JWT_SECRET` | یک مقدار تصادفی محرمانه با حداقل ۳۲ کاراکتر |
| `ACCESS_TOKEN_EXPIRES_IN` | `8h` |
| `DEMO_PASSWORD` | یک رمز قوی و اختصاصی |
| `NEXT_PUBLIC_API_URL` | `/api/v1` |
| `CORS_ORIGIN` | آدرس سرویس Render خودتان، مانند `https://mr-workspace.onrender.com` |

`NEXT_PUBLIC_API_URL` از یک مسیر نسبی استفاده می‌کند؛ بنابراین وب‌سایت و API روی همان دامنه کار می‌کنند و به سرویس دوم نیاز نیست.

## ۳) ذخیره دائمی دیتابیس SQLite

در همان Web Service، از قسمت **Disks** یک Persistent Disk اضافه کنید:

- Name: `mrw-data`
- Mount Path: `/var/data`
- Size: متناسب با نیاز پروژه

مقدار `DATABASE_URL` باید دقیقاً `/var/data/app.sqlite` باشد. بدون Persistent Disk، فایل دیتابیس ممکن است با Deploy یا جایگزینی نمونه سرویس از بین برود. Persistent Disk در Render برای Web Serviceهای پولی در دسترس است؛ در پلن رایگان برای حفظ دائمی SQLite نمی‌توان به آن تکیه کرد.

## ۴) انتشار و تست

پس از Push کردن تغییرات به GitHub، Render را Deploy کنید. در پایان این دو آدرس را تست کنید:

- وب‌سایت: `https://YOUR-SERVICE.onrender.com`
- سلامت API: `https://YOUR-SERVICE.onrender.com/api/v1/health`

پاسخ سلامت API باید شامل `status: ok` باشد.

## ۵) حساب دمو

هنگام Start، ابتدا migrationها اجرا و سپس حساب دمو ایجاد/به‌روزرسانی می‌شود:

- Email: `demo@example.com`
- Password: مقدار متغیر محیطی `DEMO_PASSWORD`

حتماً `DEMO_PASSWORD` را در Render تعیین کنید و از رمز پیش‌فرض محلی استفاده نکنید.

## نکات

- نسخه Node از فایل `.node-version` خوانده می‌شود.
- Build ابتدا API را با TypeScript کامپایل می‌کند و سپس Next.js را Build می‌کند.
- فایل `server.mjs` فقط یک listener روی پورت اختصاص‌داده‌شده توسط Render باز می‌کند؛ Express مسیرهای API را مدیریت می‌کند و Next.js بقیه درخواست‌ها را پاسخ می‌دهد.
- `better-sqlite3` یک ماژول native است؛ وابستگی‌ها باید در محیط لینوکسی Render نصب شوند.
