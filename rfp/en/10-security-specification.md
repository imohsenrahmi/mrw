# 10 — Security Specification
## Assets and Threats
User credentials, workspace/task content, bearer tokens and future attachments. Threats include session theft, cross-team access, injection, XSS, CSRF, unsafe uploads and denial of service.

## Implemented Controls
bcrypt hashing, environment-based JWT secret, Helmet, restricted CORS, API rate limiting, parameterized SQL, Zod validation, team membership checks and SQLite foreign keys.

## Production Requirements
Secure HttpOnly cookies, CSRF tokens, HTTPS, session revocation/rotation, optional MFA, secret management, security audit events, private file storage and MIME/size scanning.

Never log passwords, tokens or secrets. Audit log access and retention must be explicitly governed.
