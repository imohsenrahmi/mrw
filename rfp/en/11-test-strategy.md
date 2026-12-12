# 11 — Test Strategy
## Levels
Unit tests for validation/access rules; integration tests for auth and core resource APIs; E2E from registration through task movement; security tests for cross-team access and malicious inputs; responsive checks at 360, 390, 768, 1024 and 1440 pixels.

## Critical Acceptance Cases
1. Reject a task whose section belongs to another board.
2. Reject a non-member reading a board.
3. Reject moving a task to a section from another board.
4. Never issue a token for an invalid password.
5. Archive a task without physically deleting it.

## Commands
`npm test`, `npm run typecheck`, `npm run build`.

Vitest is configured but automated test cases have not yet been added. No test result should be treated as passed until executed.
