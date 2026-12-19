# Smart Dine Cafe

QR-based cafe ordering and owner-management application. Customers scan a table QR code, browse the menu, place orders and view payment/billing details. Cafe owners manage tables, menu items, orders and cafe settings.

## Technology

- **Frontend:** React 18, Vite, React Router
- **Backend:** Java 17+ / Spring Boot 3.3.5, Spring Security, JWT, Spring Data JPA
- **Database:** PostgreSQL 16 with Flyway migrations
- **QR:** ZXing
- **Build/deployment:** Maven, Docker multi-stage build, GitHub Actions; Render deployment configuration exists (production health is not yet verified)

## Implemented application areas

- Owner registration and login with JWT authentication
- Restaurant and owner settings
- Table management, bulk table operations and QR code generation
- Public table lookup through QR token
- Menu category and item management, including availability controls
- Customer menu, cart and order placement
- Owner order dashboard, status transitions, search/filtering and customer history
- Dedicated kitchen staff display at `/kitchen` with automatic 5-second refresh and accept / prepare / ready actions
- Owner-managed MANAGER, KITCHEN, WAITER and CASHIER accounts, role-specific order actions, staff password resets and tenant-scoped staff APIs
- Signed-in password changes with JWT session revocation; staff activation/deactivation
- Order billing, tax/GST calculation, bill printing and payment-status management
- UPI payment QR configuration
- Guest Wi-Fi settings and public menu Wi-Fi information; owner settings do not return the stored Wi-Fi password
- Non-cacheable public order, payment QR and guest Wi-Fi credential responses
- WhatsApp bill and payment thank-you message actions
- Dashboard/order analytics and CSV export

The list above describes functionality present in the repository and its recent development history. It is not a claim that every production workflow has passed end-to-end testing.

## Current roadmap

See **[docs/IMPLEMENTATION_ROADMAP.md](docs/IMPLEMENTATION_ROADMAP.md)** for the milestone-by-milestone status and remaining work.

Current focus:
1. Complete the role-to-endpoint regression matrix and public API abuse/rate-limit review.
2. Extend disposable-PostgreSQL coverage to menu/table and payment edge cases, then run browser/device acceptance tests. Current CI already covers migration upgrades, real order/tax/payment persistence, cross-restaurant order isolation and backup/restore.
3. Execute the PostgreSQL backup and isolated-restore scripts in the local/staging environment and record the verification result.
4. Resolve the Render database authentication issue when credentials can be safely verified; required environment-variable keys are present, but values and connectivity have not been verified.
5. **Deployment last:** keep production deployment paused until the above checks are closed and explicitly resume deployment.

## Run locally

### Prerequisites

- Java 17 or later
- Maven 3.9+
- Node.js 20+
- Docker Desktop / Docker Engine

### 1. Configure environment

Create a local .env file from the example and fill in local values. Never commit .env or real credentials.

**PowerShell:**
```powershell
Copy-Item .env.example .env
```

**macOS/Linux:**
```bash
cp .env.example .env
```

The backend reads DB_URL, DB_USERNAME, DB_PASSWORD, JWT_SECRET and FRONTEND_URL from the process environment. Docker Compose reads DB_PASSWORD for PostgreSQL. Export/load the values from your local .env before starting the backend.

### 2. Start PostgreSQL

```bash
docker compose up -d db
```

### 3. Start the backend

From the repository root, load the environment variables, then run:

```bash
cd backend
mvn spring-boot:run
```

The backend listens on port 8080 by default.

### 4. Start the frontend

In a separate terminal:

```bash
cd frontend
npm ci
npm run dev
```

Vite is configured for port 5177. Open http://localhost:5177.

## Build verification

Backend package build:

```bash
mvn -B -f backend/pom.xml -DskipTests package
```

Frontend production build:

```bash
cd frontend
npm ci
npm run build
```

GitHub Actions includes backend and frontend build verification. Passing a build confirms compilation/bundling, not full end-to-end correctness.

## Security and data safety

- Keep secrets in local environment variables or the hosting provider's secret settings.
- Never commit .env, API keys, database passwords, JWT secrets or real customer data.
- Do not reset or recreate a database to troubleshoot a deployment without an explicit backup and approval.
- UPI QR generation does not independently confirm that a payment has settled; payment status must be verified through the configured process.

## Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), the [Staff Access Guide](docs/STAFF_ACCESS_GUIDE.md), and the [Shop Owner Handover Guide](docs/SHOP_HANDOVER_GUIDE.md).

Safe PostgreSQL backup and isolated restore scripts are available in `scripts/backup-postgres.ps1` and `scripts/restore-postgres-to-new-db.ps1`. The restore script only accepts a new target database named with the `smartdine_restore_` prefix and never targets the original database.
