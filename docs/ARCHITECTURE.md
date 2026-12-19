# Architecture
React -> REST /api/v1 + STOMP -> Spring Boot modular monolith -> PostgreSQL (Redis, storage, Razorpay, WhatsApp later)

## Module dependencies
```mermaid
graph LR
auth-->users-->restaurants-->branches-->tables-->qr
restaurants-->menu-->orders
qr-->orders-->kitchen-->waiter
orders-->billing-->payments-->invoices-->whatsapp
menu-->inventory
orders-->analytics
restaurants-->subscriptions
```
## Core ER (grows per phase)
```mermaid
erDiagram
restaurants ||--o{ users : employs
restaurants ||--o{ dining_tables : has
restaurants ||--o{ menu_items : sells
dining_tables ||--o{ orders : receives
orders ||--|{ order_items : contains
orders ||--o| invoices : billed
invoices ||--o{ payments : paid
```
## Auth and tenancy
BCrypt + JWT carrying user ID, role, restaurantId and tokenVersion. The request filter reloads the user and rejects inactive accounts or changed role, tenant and token version. Password changes increment tokenVersion to revoke existing sessions. Tenant ID is read only from the verified principal, never from request input. Tenant queries must filter by restaurant_id.

## API access areas
- `/api/v1/auth/**`: public registration/login.
- `/api/v1/owner/**`: RESTAURANT_OWNER only, including staff provisioning.
- `/api/v1/kitchen/**`: RESTAURANT_OWNER or KITCHEN.
- `/api/v1/staff/**`: MANAGER, WAITER or CASHIER with method-level action restrictions.
- `/api/v1/public/**`: QR-token based customer operations; public responses containing order/payment/Wi-Fi information are non-cacheable.
- `/api/v1/account/password`: authenticated user password change.
- A complete super-admin portal and subscription API are not yet confirmed.

## Milestones
1 Foundation, 2 Restaurant config, 3 Menu + QR, 4 Ordering, 5 Kitchen + waiter, 6 Billing + payment + WhatsApp, 7 Inventory/CRM/analytics, 8 SaaS admin, 9 Testing + deployment.

## Folder layout
backend/.../com/smartdine/<module>, frontend/src/{services,modules/<module>,styles}. New folders are added when their phase starts.
