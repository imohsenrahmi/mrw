# 08 — UI/UX Specification

## Experience Principles
- Keep the primary work hierarchy understandable: Workspace → Team → Board → Task.
- Use progressive disclosure so secondary controls do not compete with everyday actions.
- Every empty state should explain what is missing and identify the next useful action.
- Make the primary action contextual to the current page and user permissions.

## Information Architecture
Primary navigation is grouped into My Work, Planning, Organization, Insights, and Settings. The team/board hierarchy appears within the Boards view rather than permanently competing with the main navigation.

## Dashboard and Onboarding
New workspaces receive a guided setup sequence: create a team, create a board, and add the first task. Operational dashboard metrics are workspace-wide and appear after the workspace has teams, boards, and tasks.

## Task Management
- The task form prioritizes title, status, priority, due date, and assignees. Description, start date, estimated effort, and parent task are disclosed as optional advanced fields.
- Global search is explicitly task-focused; board search is scoped to the currently selected board.
- Priority, due date, status, and assignee filters are collapsed until requested.
- New board columns are created through an in-app dialog rather than a browser prompt.

## Desktop and Mobile
On desktop, the sidebar contains primary navigation and workspace context. On mobile, it becomes a drawer, complemented by a bottom navigation for frequent destinations. Kanban columns scroll horizontally and dialogs adapt to narrow viewports.

## Localization and Direction
Persian is the default RTL locale; English switches the document to LTR. New layout rules should prefer CSS logical properties such as `margin-inline` and `padding-inline`.

## Accessibility
Controls should have clear labels, visible keyboard focus, and accessible names. Core navigation and task cards support keyboard use; dialogs expose dialog semantics. A complete WCAG audit has not been performed.
