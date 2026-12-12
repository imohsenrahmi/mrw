# 15 — ماتریس ردیابی نیازمندی‌ها (RTM)
| ID | نیازمندی | ماژول | API/صفحه | تست پذیرش | وضعیت |
|---|---|---|---|---|---|
| FR-AUTH-001 | ورود امن | Auth | POST /auth/login | رمز صحیح/غلط | پیاده‌سازی‌شده؛ تست خودکار افزوده نشده |
| FR-WS-001 | ایجاد Workspace | Workspace | POST /workspaces | مالکیت ایجادکننده | پیاده‌سازی‌شده |
| FR-TEAM-001 | ایجاد Team | Team | POST /workspaces/:id/teams | عضویت/نقش | پیاده‌سازی‌شده |
| FR-BOARD-001 | ایجاد Board | Board | POST /teams/:id/boards | عضویت Team | پیاده‌سازی‌شده |
| FR-TASK-001 | ایجاد Task | Task | POST /boards/:id/tasks | تطبیق Section/Board | پیاده‌سازی‌شده |
| FR-TASK-002 | انتقال Task | Task | PATCH /tasks/:id | رد Section بیگانه | پیاده‌سازی‌شده |
| FR-COM-001 | ثبت نظر | Collaboration | POST /tasks/:id/comments | دسترسی به Task | پیاده‌سازی‌شده |
| FR-SEARCH-001 | جست‌وجو | Search | GET /search | محدودیت تیم | پیاده‌سازی‌شده |
| FR-FILE-001 | پیوست امن | Files | — | MIME/size/access | برنامه‌ریزی‌شده |
| FR-NOTIF-001 | اعلان واقعی | Notifications | GET /notifications | رویدادهای دامنه | پایه جدول/API فهرست؛ تولید رویداد ناقص |
