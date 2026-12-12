# Changelog

## 1.0.0 unreleased · 13 December 2026

- Restored CLI startup, seeder exports and templates. Added named and multi-database selection. The existing test project now declares its local framework dependency.
- Added a migration lock and PostgreSQL transactional history. Production database CLI access is disabled. Existing migration files remain intact.
- Added CommonJS JavaScript and native TypeScript scaffolding, MVC descriptors, CRUD, constrained list queries and resource documentation.
- Added authentication, rotating refresh sessions, role and permission middleware, rate limits, authenticated encryption and request IDs.
- Added Redis, BullMQ, cron coordination, SMTP, Excel, PNG upload and Socket.IO services.
- Added generated deployment files, Node tests, packaged installation checks, VitePress and a verification workflow.
- Updated Node compatibility ranges to match installed tooling. ExcelJS is an optional peer. Projects provide their own ORM and SQL driver. Run npm install in generated projects after updating dependencies.

This version remains private. Review TEST_REPORT.md and PROGRESS.md before release.
