# 04 — Software Requirements Specification
## Functional Requirements
| ID | Requirement | Priority | Status |
|---|---|---|---|
| FR-AUTH-001 | Email/password sign-in with hashed password | High | Implemented |
| FR-WS-001 | Create/list accessible workspaces | High | Implemented |
| FR-TEAM-001 | Create/list teams in a workspace | High | Implemented |
| FR-BOARD-001 | Create board with initial sections | High | Implemented |
| FR-TASK-001 | Create/update/archive tasks | High | Implemented |
| FR-TASK-002 | Move task within its board | High | Implemented |
| FR-COM-001 | Add/list task comments | Medium | Implemented |
| FR-SEARCH-001 | Search task titles in member teams | Medium | Implemented |
| FR-REPORT-001 | Basic task summary metrics | Medium | Basic |
| FR-FILE-001 | Secure attachment upload | Medium | Future |
| FR-I18N-001 | Complete Persian/English localization | High | Partial |
| FR-NOTIF-001 | Event-driven notifications | Medium | Future |

## Non-Functional Requirements
NFR-SEC-001 bcrypt password hashing; NFR-SEC-002 server-side team access checks; NFR-DATA-001 foreign keys and transactions; NFR-PERF-001 indexes and server-side pagination; NFR-UX-001 responsive UI; NFR-I18N-001 RTL/LTR support.

## Acceptance
A task cannot reference a section from another board; non-members cannot read team boards; task changes persist; invalid payloads return structured errors.
