# Sportex quality rules

## Code

- TypeScript strict mode. No `any`.
- Check the current docs before using a library API. Pin exact versions.
- No hard-coded screen data. Everything comes from the database.
- Zod schemas are shared by client and server. The server validates every input.
- Business logic lives in `src/server/<module>` services. Route handlers and pages only call them.
- Database: must work on XAMPP (MariaDB 10.4), MySQL 8 and PostgreSQL. No raw SQL that only one accepts.
- A schema change needs a migration for both engines: `pnpm db:diff <name>`.
- No Docker.

## Access and privacy

- Every query on a club-owned table is limited to the session's `club_id`.
- Every route checks the role on the server. Hiding a button is not access control.
- Coaches read only Cleared or Medical hold. Never send them a diagnosis or a medical record.
- Diagnosis and records: only the doctor, the player, and the parent of a player under 18.
- Write every medical read to `audit_logs`.
- No Financial Staff role and no "Management" user.
- Never log passwords, codes, tokens or medical text.

## Interface

- Every page has loading, empty and error states.
- Text contrast at least 4.5:1. Touch targets at least 44 px.
- Icon buttons have labels. Everything works with a keyboard and shows focus.
- Every button, form and tab does something real.

## Done

- Business rules have unit tests. Workflows have Playwright tests.
- Type check, lint and tests pass before a commit.
- New pages were opened in a browser and compared with their Figma frame.
- Report a failing or skipped check as it is.
