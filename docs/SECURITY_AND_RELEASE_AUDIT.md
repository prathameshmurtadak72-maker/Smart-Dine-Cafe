# Smart Dine Cafe — Security and Release Audit

Audit date: 19 December 2026  
Branch reviewed: `main`  
Scope: source-level review of authentication, authorization, tenant scoping, staff workflows, public APIs and release configuration. This is not a penetration test or production verification.

## Verified controls in source

- Passwords are BCrypt-encoded before persistence.
- JWTs are signed and expire after one hour.
- The JWT filter reloads the persisted user and checks current active status, role, restaurant ID and token version against the token claims. Staff role changes, password resets, deactivation and reactivation increment tokenVersion, preventing old tokens from becoming valid again if a staff member later returns to a previous role or is reactivated.
- Password changes require the current password, increment the account token version and revoke previous sessions.
- `/api/v1/owner/**` is restricted to `ROLE_RESTAURANT_OWNER`.
- Owner-managed staff creation, listing, role changes, password resets and activation/deactivation are implemented under `/api/v1/owner/staff`. Staff accounts are bound to the authenticated owner's restaurant and owner/super-admin accounts cannot be modified through staff endpoints.
- Kitchen, manager, waiter and cashier endpoints use separate role restrictions. Staff order responses omit customer name, phone number and payment method.
- Public order creation, tracking, history and UPI payment QR responses use `Cache-Control: no-store`. Guest Wi-Fi reveal also uses `no-store`.
- Owner Wi-Fi settings no longer return the stored password. The API returns only whether a password is configured; blank input preserves it unless the owner explicitly selects clear.
- Owner menu, table, order and settings handlers use the authenticated principal's restaurant ID; repository access patterns include restaurant-scoped lookups.
- Public order tracking verifies that the order belongs to the table resolved from the supplied QR token.
- Flyway manages schema changes. The user token-version field is added by migration; do not manually edit production schema.
- Render configuration keeps database URL, username and password as externally supplied environment variables. Deployment was not performed as part of this audit.

## Implemented staff workflows

- Owner can create MANAGER, KITCHEN, WAITER and CASHIER accounts with unique email and temporary password.
- Owner can change staff roles, reset staff passwords and activate/deactivate staff accounts. Password resets increment token version and revoke old sessions.
- Kitchen uses `/kitchen`; manager, waiter and cashier use `/staff-portal`.
- Manager can progress allowed order states; waiter can mark READY orders SERVED; cashier can confirm PAID only after verifying receipt.
- Signed-in users can change their own password at `/change-password`. A self-service email recovery flow for owner accounts is not yet included.

## CI evidence

Backend CI for commit `5ffe62e` completed successfully with **118 tests, 0 failures, 0 errors and 0 skipped**. The job also verified migration upgrade, PostgreSQL order persistence/tenant isolation and isolated backup/restore. Build Verification passed for that commit.

## Remaining release risks and work

1. **Public endpoint abuse controls:** A Redis-backed fixed-window limiter is now implemented in the security filter chain for `/api/v1/public/**`: order creation defaults to 10 requests per client per 60 seconds; other public reads default to 60 per client per 60 seconds. Redis uses an atomic Lua increment/expiry operation. Requests over quota receive HTTP 429 with `Retry-After`; when rate limiting is enabled but Redis is unavailable, public requests fail closed with HTTP 503. The feature is deliberately disabled by default and is not active until `RATE_LIMIT_ENABLED=true` and a shared `REDIS_URL` are configured. Forwarded client IP support is opt-in and should only be enabled behind a proxy that overwrites `X-Forwarded-For`. CI tests cover allow, limit, Redis failure and bypass behavior. Production Redis connectivity and abuse monitoring still need verification.
2. **Role authorization regression coverage:** A 15-case MVC role matrix verifies owner-only staff/order administration, manager order access, kitchen display access, waiter service actions, cashier payment confirmation and cross-role denials. An additional owner-route MVC test verifies owner access to menu, table, billing and Wi-Fi settings, and denies all four staff roles plus SUPER_ADMIN on those owner routes. Controller tests also cover staff tenant isolation. Expand the matrix as new endpoints or roles are added; not every owner endpoint has a separate route test.
3. **Database-backed integration tests:** GitHub Actions runs a Flyway migration-upgrade test against disposable PostgreSQL 16, starting at schema V7, inserting an existing user, applying V8/V9 and verifying the user remains active with token version zero. A real PostgreSQL SpringBoot integration test creates a restaurant/menu/table/order, verifies tax and status/payment persistence, and rejects cross-restaurant order access. The same job performs a PostgreSQL custom-format backup and restores it into a separate database, verifying order row counts. Broader API/order workflows against PostgreSQL and production-like browser/device acceptance tests remain. Do not use production for tests.
4. **Backup and restore:** GitHub Actions runs `pg_dump` and restores the archive into a separate disposable PostgreSQL database, then verifies restored order row counts. The [Windows PowerShell runbook](./DATABASE_BACKUP_RESTORE.md) and guarded scripts are syntax-validated in Windows PowerShell 5.1 CI, but have not been executed against the user's local database or a managed staging database. Never test restore over the live database.
5. **Password recovery:** Forgot/reset API and UI are implemented for all active account roles. The one-time token is hashed in PostgreSQL, expires after 15 minutes, is consumed atomically, and successful reset revokes old JWT sessions. SMTP delivery is intentionally disabled until valid provider settings are supplied; delivery must be tested before relying on it in production.
6. **Payment settlement:** UPI QR generation does not confirm bank settlement. Payment remains manually confirmed after receipt verification.
7. **Production verification:** Confirm Render database connectivity and environment configuration without exposing secrets, then perform a live smoke test only when deployment is explicitly resumed.

A first-shop browser/device and role-based acceptance procedure is documented in [`FIRST_SHOP_ACCEPTANCE_CHECKLIST.md`](./FIRST_SHOP_ACCEPTANCE_CHECKLIST.md). It is a test procedure only; no real-device execution is claimed.

## Release checklist (deployment remains last)

- [x] Add configurable Redis-backed public API rate limiting and automated filter tests.
- [ ] Configure the shared Redis URL and enable the limiter in the hosting environment; verify real client IP handling and production behavior.
- [ ] Expand the role-to-endpoint authorization matrix to all owner APIs and cross-tenant identifier cases.
- [x] Run disposable-PostgreSQL migration, order persistence/tenant-isolation and backup/restore integration tests in CI.
- [x] Verify PostgreSQL backup and restore in an isolated CI database.
- [x] Add checksum-verified local backup and daily Windows Task Scheduler scripts; preserve older backups by default.
- [ ] Register the daily task on the user's Windows PC and verify a scheduled run.
- [ ] Verify managed production database backup retention and restore access in a separate staging instance.
- [ ] Verify environment configuration and database connectivity without displaying secrets.
- [ ] Deploy only after the above checks; then test customer QR ordering, owner management, kitchen, staff roles, payment confirmation and guest Wi-Fi on the live site.

## Important limitations

This audit records source-level controls and repository tests only. It does not establish that production infrastructure is configured correctly, that a live database backup exists, or that browser/device workflows have passed end-to-end testing.
