# 06 — Database Design
SQLite is configured with foreign keys, WAL and a busy timeout. UUIDs identify entities.

| Table | Purpose | Key relationships |
|---|---|---|
| users | User identity | PK id, unique email |
| workspaces | Workspace | owner_id → users |
| workspace_members | Workspace membership | composite PK |
| teams | Team | workspace_id → workspaces |
| team_members | Team membership | composite PK |
| boards | Board | team_id → teams |
| board_members | Board membership | composite PK |
| sections | Board columns | board_id → boards |
| tasks | Work items | board_id, section_id, created_by |
| task_assignees | Task assignment | composite PK |
| comments | Task discussion | task_id, user_id |
| activity_logs | Audit events | actor and entity reference |
| notifications | User notifications | user_id |
| labels/task_labels | Labels and task links | many-to-many |
| subtasks | Child tasks | task_id |
| checklists/items | Task checklists | task/checklist FK |
| task_dependencies | Task relationships | two task FKs |

Cardinality: Workspace 1:N Team; Team 1:N Board; Board 1:N Section and Task; Section 1:N Task; Task 1:N Comment/Subtask/Checklist. User-to-workspace/team/board relationships use junction tables.

The API validates that a task section belongs to the same board. A future migration should enforce this relationship with a composite database constraint as well.
