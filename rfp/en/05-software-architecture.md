# 05 — Software Architecture
## Overview
An npm-workspaces monorepo hosts Next.js App Router in `apps/web` and an independent Express API in `apps/api`.

## Layers
Presentation, REST API, Zod validation, domain/access checks, SQLite persistence and a reserved local file-storage boundary.

## Architecture Decisions
- ADR-001: Separate frontend and backend deployment concerns.
- ADR-002: SQLite for low-friction single-instance deployment; WAL and foreign keys enabled.
- ADR-003: UUID identifiers.
- ADR-004: Versioned REST API under `/api/v1`.
- ADR-005: bcrypt password hashing and JWT bearer authentication for the initial version.

## Production Hardening
Move tokens to secure HttpOnly cookies, add CSRF protection, HTTPS, token rotation/revocation and a security review before production use.
