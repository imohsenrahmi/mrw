# 06 — طراحی پایگاه داده
## اصول
SQLite با Foreign Keys فعال، WAL، busy_timeout و ایندکس‌های عملیاتی. شناسه‌ها UUID هستند. جدول‌های واسط برای روابط چندبه‌چند استفاده شده‌اند.

## فرهنگ داده
| جدول | هدف | کلید/روابط اصلی |
|---|---|---|
| users | هویت کاربران | PK id، email یکتا |
| workspaces | فضای کاری | owner_id → users |
| workspace_members | عضویت فضای کاری | PK(workspace_id,user_id) |
| teams | تیم | workspace_id → workspaces |
| team_members | عضویت تیم | PK(team_id,user_id) |
| boards | تابلو | team_id → teams |
| board_members | اعضای تابلو | PK(board_id,user_id) |
| sections | ستون‌های تابلو | board_id → boards |
| tasks | وظایف | board_id، section_id، created_by |
| task_assignees | مسئولان وظیفه | PK(task_id,user_id) |
| comments | گفتگو | task_id، user_id |
| activity_logs | ممیزی | actor_id و شناسه موجودیت |
| notifications | اعلان کاربر | user_id |
| labels/task_labels | برچسب‌ها | رابطه چندبه‌چند |
| subtasks | زیرتسک | task_id |
| checklists/items | چک‌لیست | task_id و checklist_id |
| task_dependencies | وابستگی | دو FK به tasks |

## Cardinality
Workspace 1:N Team؛ Team 1:N Board؛ Board 1:N Section و Task؛ Section 1:N Task؛ Task 1:N Comment/Subtask/Checklist؛ User و Team/Workspace/Board از طریق جداول واسط چندبه‌چند.

## یکپارچگی
در API، Section هنگام ساخت Task با Board کنترل می‌شود و انتقال Task فقط به Section همان Board مجاز است. Foreign Keyها حذف رکوردهای یتیم را محدود می‌کنند. توسعه بعدی باید قید مرکب در سطح DB برای تطبیق Board/Section نیز اضافه کند.
