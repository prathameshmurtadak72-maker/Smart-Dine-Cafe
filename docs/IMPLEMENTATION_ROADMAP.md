# Smart Dine Cafe — Implementation Roadmap

This roadmap reflects the repository source and GitHub Actions evidence reviewed on 19 December 2026. A feature marked implemented means code exists in the repository; it does not mean every production scenario has been verified.

## Delivery status

| Architecture milestone | Status | Evidence / remaining work |
|---|---|---|
| 1. Foundation | Implemented | Spring Boot, React/Vite, PostgreSQL, Flyway, JWT authentication, Docker build and GitHub Actions build verification. |
| 2. Restaurant configuration | Partially implemented | Owner registration, restaurant settings, billing/GST/UPI settings and guest Wi-Fi settings exist. Review validation, setup flow and tenant isolation end-to-end. |
| 3. Menu + QR | Implemented in code | Owner menu category/item management, availability controls, table management, QR generation and public QR table lookup exist. Verify all routes and QR scans in production later. |
| 4. Ordering | Implemented in code | Customer menu/cart/order placement and owner order listing/status workflow exist. Verify concurrency, invalid input and full customer-to-owner flow. |
| 5. Kitchen + waiter | Partially implemented | A dedicated `/kitchen` display now shows active orders, refreshes every 5 seconds and lets the signed-in restaurant owner accept, start and mark orders ready. The owner dashboard links to it. It is owner-session protected, not a separate staff login; KITCHEN/WAITER account provisioning, role-specific API permissions and waiter handoff screen remain pending. Live updates are polling, not push. |
| 6. Billing + payment + WhatsApp | Partially implemented | Order totals, GST/tax, UPI payment QR configuration, payment status, bill printing and WhatsApp bill/thank-you actions exist. Payment gateway/webhook settlement and invoice compliance need review; UPI QR does not itself confirm payment. |
| 7. Inventory / CRM / analytics | Partially implemented / audit required | Owner order/customer search and dashboard analytics are present. Inventory stock movement, purchase/low-stock workflows and complete CRM/analytics coverage need source audit or implementation. |
| 8. SaaS admin | Not confirmed / pending | Super-admin portal, multi-restaurant administration, subscription plans, billing and tenant lifecycle controls are not confirmed in the reviewed source. |
| 9. Testing + deployment | In progress | Nine backend test classes are present: AuthServiceTest, MenuControllerTenantIsolationTest, PublicMenuWifiControllerTest, OrderLifecycleTest, PublicOrderPaymentControllerTest, RestaurantBillingSettingsControllerTest, RestaurantWifiSettingsControllerTest, JwtFilterTest and TableControllerTest. The latest Backend CI run (commit 013662b5) executed 68 tests with 0 failures, 0 errors and 0 skipped. Build Verification also passed for the kitchen route/security updates. The build workflow's backend package step skips tests, so the separate backend-ci result is the test evidence. Broader database-backed integration/browser tests, production database connection and live deployment verification remain. Deployment is intentionally deferred until the end. |

## Priority work order

1. Complete a source-level audit of modules, endpoints, migrations, frontend routes and tests without changing existing data.
2. Close security and correctness gaps: tenant isolation, role checks, input validation, order/payment state transitions, privacy and error handling.
3. Add or improve automated backend tests for critical workflows and regression cases.
4. Add frontend/API integration and end-to-end checks for customer ordering and owner order management.
5. Complete the first-shop scope: kitchen/waiter workflow and permissions; audit inventory/CRM/analytics and implement only the required shop operations. SaaS subscription administration is not a blocker for a single-shop handover unless explicitly brought into scope.
6. Update operational documentation, environment-variable examples, backup/restore and shop-owner handover instructions.
7. **Deployment last:** repair production database authentication, deploy, verify health, then test the public customer and owner flows against production.

## Working rules

- Preserve the existing Git history, PostgreSQL data and working features.
- Do not commit secrets, .env files, database passwords, API keys or real customer data.
- Do not mark a feature production-ready solely because its source code exists.
- Do not reset, truncate or recreate an existing database as a troubleshooting shortcut.
- Keep deployment until the final phase, as requested.

## Security audit

A source-level security and release audit is available in [`SECURITY_AND_RELEASE_AUDIT.md`](./SECURITY_AND_RELEASE_AUDIT.md). It records verified controls and the concrete blockers around staff provisioning/permissions, JWT revocation, public-data privacy review, database-backed integration testing and non-destructive backup/restore. These items remain open; they are not marked complete by documentation alone.
