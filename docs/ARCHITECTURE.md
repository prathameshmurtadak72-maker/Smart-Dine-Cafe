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
BCrypt + JWT carrying role and restaurantId. Tenant id is read only from the token, never from the request. Every tenant query filters by restaurant_id.

## API plan
/auth (public), /owner, /kitchen, /public, /super-admin, each guarded by role.

## Milestones
1 Foundation, 2 Restaurant config, 3 Menu + QR, 4 Ordering, 5 Kitchen + waiter, 6 Billing + payment + WhatsApp, 7 Inventory/CRM/analytics, 8 SaaS admin, 9 Testing + deployment.

## Folder layout
backend/.../com/smartdine/<module>, frontend/src/{services,modules/<module>,styles}. New folders are added when their phase starts.
