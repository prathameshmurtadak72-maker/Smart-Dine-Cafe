# Smart Dine Cafe — Implementation Roadmap

This roadmap reflects the repository source and GitHub Actions evidence reviewed on 19 December 2026. A feature marked implemented means code exists in the repository; it does not mean every production scenario has been verified.

## Delivery status

| Architecture milestone | Status | Evidence / remaining work |
|---|---|---|
| 1. Foundation | Implemented | Spring Boot, React/Vite, PostgreSQL, Flyway, JWT authentication, Docker build and GitHub Actions build verification. |
| 2. Restaurant configuration | Partially implemented | Owner registration, restaurant settings, billing/GST/UPI settings and guest Wi-Fi settings exist. Review validation, setup flow and tenant isolation end-to-end. |
| 3. Menu + QR | Implemented in code | Owner menu category/item management, availability controls, table management, QR generation and public QR table lookup exist. Verify all routes and QR scans in production later. |
| 4. Ordering | Implemented in code | Customer menu/cart/order placement and owner order listing/status workflow exist. Verify concurrency, invalid input and full customer-to-owner flow. |
| 5. Kitchen + waiter | Implemented in source; acceptance testing pending | Owner-managed MANAGER, KITCHEN, WAITER and CASHIER accounts; role-specific kitchen/staff APIs; separate kitchen and staff portals; manager order progression, waiter served handoff and cashier manual payment confirmation. Staff APIs are tenant-scoped and return a reduced customer-data view. Polling is used rather than push. A 15-case Spring MVC role matrix covers core owner/manager/kitchen/waiter/cashier routes and actions. An additional owner-route authorization test verifies owner access to menu, table, billing and Wi-Fi settings routes, and rejects MANAGER, KITCHEN, WAITER, CASHIER and SUPER_ADMIN access; extend coverage as new protected endpoints are added. A first-shop browser/device acceptance checklist is available in `FIRST_SHOP_ACCEPTANCE_CHECKLIST.md`; those real-device checks have not yet been executed. Browser/device acceptance tests remain. |
| 6. Billing + payment + WhatsApp | Partially implemented | Order totals, GST/tax, UPI payment QR configuration, payment status, bill printing and WhatsApp bill/thank-you actions exist. Payment gateway/webhook settlement and invoice compliance need review; UPI QR does not itself confirm payment. |
| 7. Inventory / CRM / analytics | Basic CRM/analytics implemented; inventory optional | Owner customer/order search, customer history and dashboard analytics are present. Inventory stock movement, purchasing and low-stock alerts are not in the current first-shop QR ordering scope; treat them as a later optional module unless the cafe requires stock control. |
| 8. SaaS admin | Not confirmed / pending | Super-admin portal, multi-restaurant administration, subscription plans, billing and tenant lifecycle controls are not confirmed in the reviewed source. |
| 9. Testing + deployment | In progress | Seventeen backend test classes are present, covering auth, tenant isolation, order lifecycle/public APIs, billing/Wi-Fi settings, JWT filtering, tables, password changes, staff lifecycle, a Spring MVC role-authorization matrix, Flyway migration upgrade and real PostgreSQL order/payment integration. Backend CI for commit `5ffe62e` completed successfully with **118 tests, 0 failures, 0 errors and 0 skipped**. Its disposable PostgreSQL 16 service verifies migration from V7 to V9 while preserving a pre-existing user, creates and persists a real customer order, checks tax/order/payment persistence and cross-restaurant isolation, then performs `pg_dump` and restores into a separate database with order-row verification. The role matrix includes fifteen MockMvc allow/deny cases for owner, manager, kitchen, waiter and cashier routes/actions. Build Verification also passed. Broader database-backed menu/table/payment edge-case coverage and browser/device acceptance tests, production database connection and live deployment verification remain. Deployment is intentionally deferred until the end. |

## Priority work order

1. Complete a source-level audit of modules, endpoints, migrations, frontend routes and tests without changing existing data.
2. Close remaining security and correctness gaps: expand role-to-endpoint coverage to remaining owner endpoints, public API rate-limit/abuse review, tenant isolation, input validation, order/payment state transitions, privacy and error handling.
3. Add or improve automated backend tests for critical workflows and regression cases. Disposable-PostgreSQL migration upgrade, real order/payment persistence, archive backup/restore and fifteen-case Spring MVC role authorization tests now run in Backend CI.
4. Add frontend/API integration and end-to-end checks for customer ordering and owner order management.
5. Complete first-shop acceptance tests for owner, kitchen, manager, waiter and cashier workflows; confirm whether the shop needs optional inventory/purchasing; do not block the core QR ordering handover on an unrequested stock module. SaaS subscription administration is not a blocker for a single-shop handover unless explicitly brought into scope.
6. Update operational documentation, environment-variable examples, backup/restore and shop-owner handover instructions.
7. **Deployment last:** repair production database authentication, deploy, verify health, then test the public customer and owner flows against production.

## Working rules

- Preserve the existing Git history, PostgreSQL data and working features.
- Do not commit secrets, .env files, database passwords, API keys or real customer data.
- Do not mark a feature production-ready solely because its source code exists.
- Do not reset, truncate or recreate an existing database as a troubleshooting shortcut.
- Keep deployment until the final phase, as requested.

## Security audit

A source-level security and release audit is available in [`SECURITY_AND_RELEASE_AUDIT.md`](./SECURITY_AND_RELEASE_AUDIT.md). It records implemented staff provisioning/permissions, JWT revocation, role regression coverage and disposable-PostgreSQL migration/order/backup tests, alongside remaining Redis-backed public API rate limiting implemented (activation requires shared Redis environment configuration), browser/device acceptance, managed production backup verification and deployment blockers.
