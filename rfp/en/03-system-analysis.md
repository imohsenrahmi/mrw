# 03 — System Analysis
## Subsystems
Identity, Workspace, Team, Board, Task, Collaboration, Search and Insights.

## Domain Relationships
Users join workspaces and teams through membership tables. A workspace has many teams; a team has many boards; a board has sections and tasks; a section has tasks; a task has comments.

## Data Flow
The browser calls the versioned REST API. Authentication middleware validates the bearer token. Zod validates payloads. Route-level access checks enforce membership and relationship rules. Parameterized SQLite queries persist changes.

## Constraints
The current deployment is single-instance SQLite. Email delivery, object storage, real-time collaboration and complete configurable RBAC are not included in the delivered implementation.
