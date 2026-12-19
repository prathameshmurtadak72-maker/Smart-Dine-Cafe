# Smart Dine Cafe — Windows Local Setup & Run Guide

This guide is for the current React + Spring Boot + PostgreSQL project on Windows 10/11 and Windows PowerShell 5.1. It uses the existing local Docker Compose PostgreSQL database. It does not reset, drop, recreate, or delete the database volume.

## 1. Install the required software

Install these once:

| Software | Required version | Official download |
|---|---:|---|
| Git for Windows | Current | https://git-scm.com/download/win |
| JDK | 17 or later (JDK 21 is fine) | https://learn.microsoft.com/en-us/java/openjdk/download |
| Apache Maven | 3.9+ | https://maven.apache.org/download.cgi |
| Node.js + npm | Node 20+ LTS | https://nodejs.org/en/download |
| Docker Desktop | Current, WSL 2 backend recommended | https://docs.docker.com/desktop/setup/install/windows-install/ |
| VS Code (optional) | Current | https://code.visualstudio.com/ |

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

The backend POM targets Java 17. The project has previously been run with Temurin JDK 21. Maven must be available as `mvn` in PATH. Docker Desktop must be open and its engine running.

## 2. Get the project

Open PowerShell:

```powershell
cd "$env:USERPROFILE\OneDrive\Desktop\Cafe"
git clone https://github.com/prathameshmurtadak72-maker/Smart-Dine-Cafe.git smart-dine
cd .\smart-dine
```

If the folder already exists, do not clone over it. Open that existing folder and update safely:

```powershell
cd "$env:USERPROFILE\OneDrive\Desktop\Cafe\smart-dine"
git status
git pull --ff-only origin main
```

If `git status` shows local changes, back them up before pulling. Never use `git reset --hard` for routine setup.

## 3. Configure the local environment

The repository's `.env.example` contains placeholders and may show a hosted DB example. For local development, the app must connect to the Docker database at localhost.

If `.env` does not exist, copy the example:

```powershell
Copy-Item .env.example .env
notepad .env
```

Keep your existing local `DB_PASSWORD` unchanged if this machine already has the Smart Dine database. It must match the password used by the existing PostgreSQL volume. Do not change it just to make the app start.

Set these local values in `.env`:

```dotenv
DB_PASSWORD=YOUR_EXISTING_LOCAL_POSTGRES_PASSWORD
DB_URL=jdbc:postgresql://localhost:5432/smartdine?options=-c%20TimeZone%3DAsia%2FKolkata
DB_USERNAME=smartdine
JWT_SECRET=YOUR_RANDOM_SECRET_AT_LEAST_32_CHARACTERS
FRONTEND_URL=http://localhost:5177
```

Keep other optional SMTP/Redis settings as they are unless you have configured those services. Never commit or share `.env`. The supplied `scripts/run-local.ps1` forces the local JDBC URL for this local run while preserving the existing DB password.

## 4. Start the application

1. Start Docker Desktop and wait until it says the engine is running.
2. In PowerShell, open the project root.
3. Run:

```powershell
.\scripts\run-local.ps1
```

The script checks prerequisites and required environment settings, starts only the existing Compose `db` service, waits for PostgreSQL readiness, installs frontend packages with `npm ci` if needed, and opens separate PowerShell windows for backend and frontend. It does not run database reset commands or remove volumes.

If you prefer manual startup, use three PowerShell windows:

**Window 1 — database**
```powershell
docker compose up -d db
docker compose ps
```

**Window 2 — backend** (load `.env` variables into this PowerShell session first; the run script handles this automatically)
```powershell
cd .\backend
mvn spring-boot:run
```

**Window 3 — frontend**
```powershell
cd .\frontend
npm ci
npm run dev
```

## 5. Open the app

- Frontend: http://localhost:5177
- Backend: http://localhost:8080
- API routes use the `/api` prefix. Vite proxies `/api` requests to the backend on port 8080.

The frontend may show an empty/login state until you sign in with an existing owner account. Do not register duplicate accounts if you already have one.

## 6. Stop the application

- In the backend and frontend PowerShell windows, press `Ctrl+C`.
- To stop only the database container while preserving its data volume:

```powershell
docker compose stop db
```

Do not use `docker compose down -v`, `docker volume rm`, `docker system prune --volumes`, or database DROP/TRUNCATE commands as routine stop/start steps.

## 7. Common problems

| Problem | Safe check/fix |
|---|---|
| Docker daemon not running | Open Docker Desktop; wait for Engine running; run `docker version`. |
| PostgreSQL password authentication failed | Confirm `.env` DB_PASSWORD matches the existing database volume's password. Do not delete/recreate the volume. |
| Port 5432 is busy | Check `docker compose ps` and `Get-NetTCPConnection -LocalPort 5432 -State Listen`. Do not kill unknown database processes. |
| Port 8080 or 5177 is busy | Check `Get-NetTCPConnection -LocalPort 8080,5177 -State Listen`; identify the owning process before stopping anything. |
| `mvn` not recognized | Install Maven and add its `bin` folder to PATH, then open a new terminal. |
| `node` or `npm` not recognized | Install Node.js LTS, then open a new terminal. |
| JWT secret missing | Set a random `JWT_SECRET` of at least 32 characters in local `.env`. |
| Frontend dependencies issue | From `frontend`, run `npm ci`. It uses the committed lockfile. |

## 8. Safe backup and recovery

Daily local PostgreSQL backup and authenticated encrypted backup automation are documented in [DATABASE_BACKUP_RESTORE.md](DATABASE_BACKUP_RESTORE.md). The scheduled task requires the Windows user to be logged in, Docker Desktop running, and OneDrive running. Confirm OneDrive says **Up to date** to verify cloud sync. Restore only into a new `smartdine_restore_*` database.

## 9. Quick health checks

```powershell
docker compose ps
Get-NetTCPConnection -LocalPort 8080,5177 -State Listen -ErrorAction SilentlyContinue
```

A successful frontend build can be checked with `cd frontend; npm ci; npm run build`. A backend build can be checked from the repository root with `mvn -B -f backend/pom.xml -DskipTests package`.
