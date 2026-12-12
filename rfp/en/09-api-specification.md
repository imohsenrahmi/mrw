# 09 — API Specification
Base path: `/api/v1`. JSON requests and responses. Success envelope: `{data: ...}`; error envelope: `{error:{code,message,details}}`.

| Method | Endpoint | Purpose | Access |
|---|---|---|---|
| GET | `/health` | Health check | Public |
| POST | `/auth/register` | Register | Public |
| POST | `/auth/login` | Sign in | Public |
| GET | `/me` | Current profile | Bearer |
| GET/POST | `/workspaces` | List/create workspace | Bearer |
| GET/POST | `/workspaces/:id/teams` | List/create team | Member/owner |
| GET/POST | `/teams/:id/boards` | List/create board | Team member |
| GET | `/boards/:id` | Board, sections and tasks | Team member |
| POST | `/boards/:id/sections` | Create section | Team member |
| POST | `/boards/:id/tasks` | Create task | Team member |
| PATCH/DELETE | `/tasks/:id` | Update/archive task | Team member |
| GET/POST | `/tasks/:id/comments` | List/create comment | Team member |
| GET | `/search?q=` | Search task title | Bearer |
| GET | `/notifications` | List notifications | Bearer |
| PATCH | `/notifications/:id/read` | Mark read | Owner |
| GET | `/reports/summary` | Summary metrics | Bearer |

400 validation error; 401 authentication failure; 403 forbidden; 404 unavailable resource; 409 duplicate email; 500 internal error. Zod validates request payloads. OpenAPI/Swagger generation is not yet included.
