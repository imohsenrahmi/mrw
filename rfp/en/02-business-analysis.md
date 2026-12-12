# 02 — Business Analysis
## Business Need
Teams need a common workspace, clear ownership, visible progress and traceable collaboration.

## Objectives
- Centralize operational tasks.
- Clarify team and task ownership.
- Improve project status visibility.
- Establish an extensible product foundation.

## Stakeholders
Workspace owner, team admin, member, viewer and platform administrator.

## Business Rules
1. A workspace has an owner.
2. A team belongs to one workspace.
3. A board belongs to one team.
4. A section belongs to one board.
5. A task's section must belong to its board.
6. API access must verify the caller's team membership.
7. Task deletion is soft archival in the delivered version.

## Core Process
Sign in → select/create workspace → create team → create board → create sections/tasks → track and move tasks → comment.

Organization-specific process discovery requires stakeholder interviews and is outside this generic baseline.
