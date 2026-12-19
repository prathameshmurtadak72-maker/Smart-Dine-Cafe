# Smart Dine Cafe

**QR-based cafe ordering and management system.** Customers scan a table QR code, view the menu, place orders and access billing/payment information. Cafe owners manage their restaurant, tables, QR codes, menu, orders, staff and cafe settings.

> **Project status:** Local development and backup/recovery workflows have been tested. Production deployment is intentionally not included in this setup guide and the application must not be described as publicly live until deployment and real-shop acceptance testing are completed.

## Start here

- **Developer / Windows installation and troubleshooting:** [Complete Windows Setup Guide](docs/LOCAL_SETUP_WINDOWS.md)
- **Cafe owner operating instructions:** [Shop Owner Handover Guide](docs/SHOP_HANDOVER_GUIDE.md)
- **Staff roles and access:** [Staff Access Guide](docs/STAFF_ACCESS_GUIDE.md)
- **Database backup and recovery:** [Database Backup & Restore Runbook](docs/DATABASE_BACKUP_RESTORE.md)
- **First shop testing checklist:** [First Shop Acceptance Checklist](docs/FIRST_SHOP_ACCEPTANCE_CHECKLIST.md)
- **Architecture:** [Architecture](docs/ARCHITECTURE.md)
- **Implementation progress:** [Implementation Roadmap](docs/IMPLEMENTATION_ROADMAP.md)
- **Security review:** [Security & Release Audit](docs/SECURITY_AND_RELEASE_AUDIT.md)

## What the system includes

- Owner registration and JWT-secured login
- Restaurant and owner settings
- Table management, bulk table operations and QR code generation
- Public table lookup through QR token
- Menu categories and menu items, including availability controls
- Customer menu, cart and order placement
- Owner order dashboard, status changes, search/filtering and customer history
- Kitchen display at `/kitchen`, automatic 5-second refresh, and accept / prepare / ready actions
- Owner-managed MANAGER, KITCHEN, WAITER and CASHIER accounts, role-specific actions and staff activation/deactivation
- Staff password reset and signed-in password change with JWT session revocation
- Billing, tax/GST calculation, bill printing and payment-status management
- UPI payment QR configuration
- Guest Wi-Fi settings and public menu Wi-Fi information
- WhatsApp bill and payment thank-you message actions
- Dashboard/order analytics and CSV export

This is a feature inventory, not a guarantee that every workflow has passed production or real-device acceptance testing.

## Software required for local installation (Windows 10/11)

Install the following software. Use the official download pages:

| Software | Version / purpose | Official download |
|---|---|---|
| Git for Windows | Current; clone and update source code | [git-scm.com/download/win](https://git-scm.com/download/win) |
| Java JDK | 17 or later; JDK 21 is supported by the current development environment | [Microsoft OpenJDK](https://learn.microsoft.com/en-us/java/openjdk/download) |
| Apache Maven | 3.9 or later; builds/runs Spring Boot backend | [maven.apache.org/download.cgi](https://maven.apache.org/download.cgi) |
| Node.js and npm | Node 20 LTS or later; runs React/Vite frontend | [nodejs.org/en/download](https://nodejs.org/en/download) |
| Docker Desktop | Current; runs PostgreSQL 16 in a container | [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/) |
| Visual Studio Code | Optional code editor | [code.visualstudio.com](https://code.visualstudio.com/) |

After installation, restart PowerShell and verify:

```powershell
git --version
java -version
javac -version
mvn -version
node -v
npm -v
docker version
docker compose version
```

Docker Desktop must be open and show that its engine is running. The backend POM targets Java 17; JDK 21 is also suitable.

## Get the source code

For a new installation, open PowerShell:

```powershell
cd "$env:USERPROFILE\OneDrive\Desktop\Cafe"
git clone https://github.com/prathameshmurtadak72-maker/Smart-Dine-Cafe.git smart-dine
cd .\smart-dine
```

If the project folder already exists, **do not clone over it**. Update it safely:

```powershell
cd "$env:USERPROFILE\OneDrive\Desktop\Cafe\smart-dine"
git status
git pull --ff-only origin main
```

If Git reports local modifications, back them up before updating. Do not use `git reset --hard` as a routine fix.

## Configure local environment

The backend needs database connection settings and a JWT signing secret. From the project root:

```powershell
Copy-Item .env.example .env
notepad .env
```

If `.env` already exists, do not overwrite it. Keep it private and never commit it.

Set the local values in `.env`:

```dotenv
DB_PASSWORD=YOUR_EXISTING_LOCAL_POSTGRES_PASSWORD
DB_URL=jdbc:postgresql://localhost:5432/smartdine?options=-c%20TimeZone%3DAsia%2FKolkata
DB_USERNAME=smartdine
JWT_SECRET=YOUR_RANDOM_SECRET_AT_LEAST_32_CHARACTERS
FRONTEND_URL=http://localhost:5177
```

Important:
- If this computer already has the Smart Dine database, `DB_PASSWORD` must match the password of its existing PostgreSQL data volume. **Do not change it to a new password** to troubleshoot login errors.
- Generate a private random JWT secret of at least 32 characters. Never reuse a public example secret.
- Do not paste passwords, tokens, SMTP credentials or customer information into GitHub, screenshots or support messages.
- SMTP/password-reset email and shared Redis rate limiting are optional integrations; they are not required to start the local app. Email recovery will not send messages until SMTP is configured and tested.
- Do not point local development at a production database.

## Run the complete application (recommended Windows method)

From the project root, after configuring `.env` and starting Docker Desktop:

```powershell
.\scripts\run-local.ps1
```

The launcher checks the required commands and environment values, starts only the existing Compose `db` service, waits for PostgreSQL readiness, runs `npm ci` if frontend dependencies are missing, and opens separate PowerShell windows for the backend and frontend.

It is designed to preserve the existing PostgreSQL data volume. It does not run database drop, truncate, volume deletion or reset commands.

Wait for the backend terminal to report that the Spring Boot application has started. Keep both application terminal windows open while using the website.

### Manual start (alternative)

Open three PowerShell windows in the repository root.

**Window 1 — PostgreSQL**

```powershell
docker compose up -d db
docker compose ps
```

**Window 2 — backend**

```powershell
cd .\backend
mvn spring-boot:run
```

The backend listens on port 8080. Its environment variables must be loaded from the root `.env`; the recommended launcher does this automatically.

**Window 3 — frontend**

```powershell
cd .\frontend
npm ci
npm run dev
```

Vite serves the frontend on port 5177 and proxies `/api` calls to the backend on port 8080.

## Open Smart Dine

| Component | Local address |
|---|---|
| Customer / owner web frontend | [http://localhost:5177](http://localhost:5177) |
| Backend service | [http://localhost:8080](http://localhost:8080) |
| Kitchen screen | [http://localhost:5177/kitchen](http://localhost:5177/kitchen) |

Sign in with an account that has already been registered for the cafe. Do not assume a default owner username or password; no public default credentials are provided. If this is a fresh installation, register the restaurant owner through the application's registration flow. Keep owner credentials private.

For a cafe owner using a future hosted production version, the intended workflow is to open the supplied cafe website in a browser, sign in, configure tables and menu, generate/print table QR codes, and manage incoming orders. **Because production deployment is not part of this repository setup task, do not give a shop owner a localhost URL as if it were a public website.** Localhost is reachable only on the computer running the app unless a separately configured network setup is provided.

## Daily owner workflow (high-level)

1. Sign in with the restaurant owner account.
2. Add dining tables and generate the QR code for each table.
3. Add menu categories and menu items, set prices and availability.
4. Print and place the correct QR code on each table.
5. Keep the kitchen display open for incoming orders and update order status as staff prepare them.
6. Review orders, bills, payment status and analytics.
7. Create staff accounts with only the roles they need. Never share the owner login with all staff.

For detailed instructions, screenshots and handover notes, see [Shop Owner Handover Guide](docs/SHOP_HANDOVER_GUIDE.md) and [Staff Access Guide](docs/STAFF_ACCESS_GUIDE.md).

## Stop the application safely

- In backend and frontend PowerShell windows, press `Ctrl+C`.
- To stop the database container but preserve its data volume:

```powershell
docker compose stop db
```

Do not use `docker compose down -v`, `docker volume rm`, `docker system prune --volumes`, or SQL `DROP DATABASE` / `TRUNCATE` commands as routine stop/start steps.

## Troubleshooting

| Symptom | Safe action |
|---|---|
| Docker daemon not running | Open Docker Desktop, wait for Engine running, then run `docker version`. |
| PostgreSQL password authentication failed | Confirm local `.env` DB_PASSWORD matches the existing database volume. Do not delete or recreate the volume. |
| Port 5432 is occupied | Run `docker compose ps` and `Get-NetTCPConnection -LocalPort 5432 -State Listen`; identify the process before changing anything. |
| Port 8080 or 5177 is occupied | Run `Get-NetTCPConnection -LocalPort 8080,5177 -State Listen`; check whether an earlier app instance is already running. |
| `mvn` is not recognized | Install Maven, add its `bin` folder to PATH and open a new PowerShell window. |
| `node` / `npm` is not recognized | Install Node.js LTS and reopen PowerShell. |
| Backend reports missing JWT secret | Set a private random `JWT_SECRET` of at least 32 characters in `.env`. |
| Frontend dependencies are missing | Run `npm ci` from the `frontend` folder. |
| Frontend loads but API calls fail | Check that backend is running on port 8080 and inspect the backend terminal for database/authentication errors. |
| Owner cannot sign in | Verify the correct registered email/password and ensure the backend is connected to the intended local database. Do not create duplicate accounts blindly. |

## Backup and recovery

The project includes automated PostgreSQL backup, SHA-256 checksums, authenticated AES-256 encrypted backup copies and a guarded restore script. See [Database Backup & Restore Runbook](docs/DATABASE_BACKUP_RESTORE.md).

The tested Windows scheduled task runs at 2:00 AM while the Windows user is logged in, with Docker Desktop available. The encrypted copy is written under `%OneDrive%\SmartDine-Encrypted-Backups`. A file appearing in that local folder does not prove cloud upload is complete: check that OneDrive reports **Up to date**.

Restore tests must use a new database named with the `smartdine_restore_` prefix. Never restore over the original `smartdine` database. Keep the encryption password safe and private; the Windows DPAPI password file is tied to its Windows user profile.

## Build checks

Backend package build (from repository root):

```powershell
mvn -B -f backend/pom.xml -DskipTests package
```

Frontend production build:

```powershell
cd .\frontend
npm ci
npm run build
```

GitHub Actions runs build and automated checks. A successful build is not a substitute for browser, mobile, role-based or real-shop acceptance testing. Use the [First Shop Acceptance Checklist](docs/FIRST_SHOP_ACCEPTANCE_CHECKLIST.md) before handing the system to a cafe.

## Security and production readiness

- Keep secrets in local environment variables or a secure hosting provider secret store.
- Never commit `.env`, passwords, JWT secrets, API keys, private backup archives or real customer data.
- Verify payment settlement independently; displaying a UPI QR code does not itself prove that payment was received.
- Configure and test SMTP before enabling owner email password recovery.
- Configure shared Redis infrastructure before enabling distributed public API rate limiting.
- Production database backup retention and restore must be verified with the managed database provider.
- Complete real browser/mobile and role-based acceptance tests before a first-shop handover.
- Deployment is deliberately a separate final step and is not performed by these local setup instructions.

## Technology stack

- Frontend: React 18, Vite, React Router
- Backend: Java 17+, Spring Boot 3.3.5, Spring Security, JWT, Spring Data JPA
- Database: PostgreSQL 16 and Flyway migrations
- QR generation: ZXing
- Build: Maven, npm, Docker, GitHub Actions
