# Staff Access Guide

## Owner setup
1. Sign in with the restaurant owner account.
2. Open **Staff Management** from the owner dashboard.
3. Create a staff account with a unique email, temporary password (8–72 characters), and role.
4. Share the credentials privately with the staff member. Do not share the owner login or owner JWT.
5. Change a staff member's role, reset their password or activate/deactivate the account from the same page. Role changes, password resets and activation-state changes increment the token version, so old JWT sessions stay revoked even if the account later returns to a previous role or is reactivated.

## Roles
- **RESTAURANT_OWNER**: full owner dashboard, restaurant settings, menu, tables, billing and staff administration.
- **MANAGER**: sees active orders and can accept, start preparation, mark ready, mark served, or cancel where the order lifecycle allows.
- **KITCHEN**: uses the Kitchen Display and can accept, start preparation, and mark orders ready.
- **WAITER**: sees orders ready for service and can mark them served.
- **CASHIER**: sees payment status and totals and can confirm that payment was actually received.

Staff APIs are tenant-scoped to the restaurant ID in the verified JWT. Staff order responses omit customer name, phone number, and payment method. Owner-only endpoints remain restricted to the owner role.

## Routes
- Owner staff administration: `/staff`
- Kitchen display: `/kitchen`
- Manager, waiter and cashier workspace: `/staff-portal`

## API
- `GET /api/v1/owner/staff`
- `POST /api/v1/owner/staff`
- `PUT /api/v1/owner/staff/{id}/role`
- `PUT /api/v1/owner/staff/{id}/password`
- `PUT /api/v1/owner/staff/{id}/active`
- `PUT /api/v1/owner/staff/{id}/password`
- `GET /api/v1/kitchen/orders`
- `PUT /api/v1/kitchen/orders/{id}/status`
- `PUT /api/v1/account/password`
- `GET /api/v1/staff/orders`
- `PUT /api/v1/staff/orders/{id}/status`
- `PUT /api/v1/staff/orders/{id}/payment-status`

## Operational notes
- Payment confirmation is manual. Cashiers must confirm only after verifying receipt.
- Signed-in users can change their own password from the **Change Password** page. The current password is required; use this after the owner creates or resets a temporary staff password. Password changes and owner resets increment the account token version and revoke all existing sessions. A self-service email recovery flow for owners is not yet included.
- Do not use the staff roles as a substitute for production acceptance testing. Test each role with separate accounts before shop handover.
