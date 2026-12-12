# 07 — Business Process Documentation
## Authentication
Validate email/password payload → compare bcrypt hash → issue signed JWT on success.

## Workspace Setup
User creates a workspace and becomes its owner → creates a team → creates a board → default workflow sections are inserted.

## Task Creation and Movement
Member selects a board → submits title, section and priority → API checks membership and section ownership → task is persisted. Movement validates the destination section against the task's existing board.

## Comments and Search
Comments are accepted only for accessible tasks. Search is limited to tasks in teams where the user is a member.

## Future Processes
Invitations, password recovery, secure file upload, scheduled notifications and approval workflows remain future implementation work.
