# 09 — مشخصات API
Base URL: `/api/v1`. بدنه‌ها JSON هستند. موفقیت با `{data: ...}` و خطا با `{error:{code,message,details}}` پاسخ داده می‌شود.

| Method | Endpoint | کاربرد | دسترسی |
|---|---|---|---|
| GET | `/health` | سلامت سرویس | عمومی |
| POST | `/auth/register` | ثبت‌نام | عمومی |
| POST | `/auth/login` | ورود | عمومی |
| GET | `/me` | پروفایل جاری | Bearer |
| GET/POST | `/workspaces` | فهرست/ایجاد Workspace | Bearer |
| GET/POST | `/workspaces/:id/teams` | فهرست/ایجاد Team | عضو/مالک |
| GET/POST | `/teams/:id/boards` | فهرست/ایجاد Board | عضو تیم |
| GET | `/boards/:id` | جزئیات Board و Taskها | عضو تیم |
| POST | `/boards/:id/sections` | ایجاد Section | عضو تیم |
| POST | `/boards/:id/tasks` | ایجاد Task | عضو تیم |
| PATCH/DELETE | `/tasks/:id` | ویرایش/آرشیو Task | عضو تیم |
| GET/POST | `/tasks/:id/comments` | مشاهده/ثبت نظر | عضو تیم |
| GET | `/search?q=` | جست‌وجوی Task | Bearer |
| GET | `/notifications` | فهرست اعلان‌ها | Bearer |
| PATCH | `/notifications/:id/read` | خواندن اعلان | مالک اعلان |
| GET | `/reports/summary` | شاخص خلاصه | Bearer |

## اعتبارسنجی و وضعیت‌ها
400 ورودی نامعتبر؛ 401 نشست نامعتبر؛ 403 مجوز ناکافی؛ 404 منبع خارج از محدوده/یافت‌نشده؛ 409 ایمیل تکراری؛ 500 خطای داخلی. ورودی‌ها با Zod بررسی می‌شوند.

## نمونه
`POST /boards/{boardId}/tasks`
```json
{"sectionId":"<uuid>","title":"Prepare release","priority":"high"}
```
پاسخ موفق: `{ "data": { "id": "...", "title": "Prepare release" } }`.

## محدودیت
Swagger/OpenAPI اجرایی هنوز افزوده نشده؛ این جدول قرارداد API نسخه حاضر است و باید هم‌زمان با توسعه به OpenAPI تبدیل شود.
