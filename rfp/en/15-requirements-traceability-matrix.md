# 15 — Requirements Traceability Matrix
| ID | Requirement | Module | API/Screen | Acceptance | Status |
|---|---|---|---|---|---|
| FR-AUTH-001 | Sign in | Auth | POST /auth/login | valid/invalid credentials | Implemented; automated test pending |
| FR-WS-001 | Create workspace | Workspace | POST /workspaces | creator becomes owner | Implemented |
| FR-TEAM-001 | Create team | Team | POST /workspaces/:id/teams | workspace membership | Implemented |
| FR-BOARD-001 | Create board | Board | POST /teams/:id/boards | team membership | Implemented |
| FR-TASK-001 | Create task | Task | POST /boards/:id/tasks | section/board match | Implemented |
| FR-TASK-002 | Move task | Task | PATCH /tasks/:id | reject foreign section | Implemented |
| FR-COM-001 | Comment | Collaboration | POST /tasks/:id/comments | task access | Implemented |
| FR-SEARCH-001 | Search tasks | Search | GET /search | team scoping | Implemented |
| FR-FILE-001 | Secure attachment | Files | — | MIME/size/access | Planned |
| FR-NOTIF-001 | Event notification | Notifications | GET /notifications | domain events | Partial table/list API; event production incomplete |
