# 05 — معماری نرم‌افزار
## نمای کلان
Monorepo مبتنی بر npm workspaces شامل Next.js در `apps/web` و Express در `apps/api` است. Frontend فقط از REST API برای عملیات دامنه استفاده می‌کند.

## لایه‌ها
- Presentation: صفحات و کامپوننت‌های React
- API: Express routes و middleware
- Validation: Zod schemas
- Domain/Access: کنترل عضویت و قواعد تعلق
- Persistence: better-sqlite3 و SQL پارامتری
- Storage: مسیر محلی رزروشده برای فایل‌ها

## تصمیمات معماری (ADR)
- ADR-001: جداسازی Next و Express برای استقلال چرخه توسعه.
- ADR-002: SQLite برای نصب ساده نسخه تک‌نمونه‌ای؛ WAL و Foreign Keys فعال.
- ADR-003: UUID برای شناسه موجودیت‌ها.
- ADR-004: REST نسخه‌دار زیر `/api/v1`.
- ADR-005: bcrypt برای Hash رمز و JWT برای نشست API در نسخه اولیه.

## امنیت
Helmet، CORS محدود، Rate Limit، اعتبارسنجی ورودی و کنترل عضویت در API فعال است. نسخه Production نیازمند Cookie HttpOnly، CSRF، HTTPS، مدیریت چرخش توکن و بازبینی امنیتی است.
