# Smart Dine Cafe — First-Shop Acceptance Checklist

**Purpose:** Record real browser/phone and shop-operations verification before the first cafe handover. This is a checklist, not evidence that these steps have already passed.

## Safety and test setup

- [ ] Use a dedicated staging/test restaurant and non-production customer accounts where available.
- [ ] Confirm a current backup exists before any test that changes data.
- [ ] Never use production customer data, real payment credentials or a private/admin Wi-Fi password.
- [ ] Do not test restore against the original database. Use a new database named with the `smartdine_restore_` prefix.
- [ ] Keep owner credentials private. Create separate staff accounts for each role.
- [ ] Record the tested build/commit, date, device/browser, tester and PASS/FAIL result without recording passwords, JWTs or payment secrets.

## A. Owner setup

- [ ] Owner can register a new test restaurant with valid details.
- [ ] Duplicate email registration is rejected with a safe error.
- [ ] Owner can sign in and sign out; invalid credentials are rejected.
- [ ] Owner can create, edit, disable/enable and price menu items.
- [ ] Owner can create, edit and delete test tables.
- [ ] Bulk table creation produces the expected labels and seat counts.
- [ ] Owner can configure tax/billing settings using the rate approved for the test cafe.
- [ ] Owner can configure UPI payee details using a test account/placeholder; no real transfer is required.
- [ ] Owner can configure guest Wi-Fi using a dedicated guest network.
- [ ] Owner Wi-Fi settings never return the saved password in the settings response.

## B. Customer QR journey (phone)

- [ ] Scan a printed/test QR code for Table A; the menu opens and identifies the correct table.
- [ ] Scan Table B's QR; it resolves to Table B, not Table A.
- [ ] Invalid or unknown QR token shows a safe not-found experience.
- [ ] Menu categories, item names, prices, availability and images (if configured) render correctly on a narrow phone screen.
- [ ] Unavailable items cannot be ordered.
- [ ] Add/remove items and change quantities; cart totals update correctly.
- [ ] Place a test order; confirmation/tracking page displays the correct order.
- [ ] Refresh tracking/history pages; no duplicate order is created.
- [ ] Customer cannot access owner/staff pages or protected APIs without an authorized login.
- [ ] Customer Wi-Fi reveal works only for the intended table QR flow; password can be copied and is not cached by the browser.

## C. Owner and kitchen order lifecycle

- [ ] New customer order appears in the owner dashboard.
- [ ] Search, status/date filters and CSV export return the expected test order.
- [ ] Owner can progress the order through the permitted lifecycle.
- [ ] Kitchen account sees the order in Kitchen Display and the queue refreshes.
- [ ] Kitchen can accept, start preparing and mark ready.
- [ ] Kitchen cannot access owner menu, table, billing, Wi-Fi or staff-management APIs.
- [ ] Owner can print the customer bill; totals, tax and line items match the order.
- [ ] Reloading the dashboard does not duplicate or lose the order.

## D. Staff account and permission matrix

Create one separate test account for each role. Do not share owner credentials.

- [ ] Owner creates MANAGER, KITCHEN, WAITER and CASHIER accounts with unique emails.
- [ ] Each staff account can sign in and reaches its intended portal.
- [ ] Manager can perform only the documented manager order actions.
- [ ] Waiter can mark an eligible READY order as SERVED, and cannot perform cashier-only payment confirmation.
- [ ] Cashier can confirm payment only after receipt verification and cannot edit owner settings.
- [ ] Staff accounts cannot access owner menu, table, billing, Wi-Fi or staff-management endpoints.
- [ ] Staff order views do not expose customer phone number, name or payment method.
- [ ] Owner role change, password reset, deactivation and reactivation invalidate old staff sessions.
- [ ] Staff can change their own password; old sessions are revoked.
- [ ] Disabled staff cannot sign in.

## E. Payment and billing safety

- [ ] UPI QR displays the expected payee and exact order amount for the test setup.
- [ ] Do not treat QR display or customer screenshot as proof of settlement.
- [ ] Verify a test payment in the payment provider/bank app before manually confirming it in the dashboard.
- [ ] Cash payment can be marked paid only through the authorized workflow.
- [ ] Paid/unpaid state and printed bill remain consistent after refresh.
- [ ] WhatsApp bill/thank-you action opens the expected message without exposing another customer's details.

## F. Cross-tenant and session checks

- [ ] Create two isolated test restaurants and verify each owner sees only their own menu, tables, orders and staff.
- [ ] A user from Restaurant A cannot read or modify Restaurant B resources by changing an ID in a request.
- [ ] A QR token from Restaurant A cannot access Restaurant B's order or table data.
- [ ] Expired, malformed, revoked and wrong-role tokens are rejected.
- [ ] Customer/public responses containing order/payment/Wi-Fi data use no-store cache headers.
- [ ] Check browser console and network panel for unexpected errors or leaked secrets; do not save HAR files containing tokens or personal data.

## G. Backup and recovery

- [ ] Run `scripts/backup-postgres.ps1` in the target environment and record archive name, size and SHA-256.
- [ ] Run `scripts/restore-postgres-to-new-db.ps1` using a new `smartdine_restore_*` database.
- [ ] Confirm the restored schema and expected test rows are present.
- [ ] Confirm the original database remains unchanged.
- [ ] Confirm the managed database provider's backup retention and recovery procedure separately; CI restore is not proof of provider backup readiness.

## H. Sign-off

Record the following outside this repository, in the cafe's private operations record:

- Tested commit/build:
- Test date and environment:
- Devices and browsers:
- Owner workflow result:
- Customer QR/order result:
- Kitchen/staff role result:
- Payment/billing result:
- Backup/restore result:
- Open defects and owner:
- Shop representative sign-off:

**Release rule:** Do not print production QR codes, distribute the public URL or declare the shop ready until production deployment, live smoke tests, managed database backup checks and the required shop sign-off have all passed. Deployment remains a separate final step and is intentionally excluded from this checklist's execution.
