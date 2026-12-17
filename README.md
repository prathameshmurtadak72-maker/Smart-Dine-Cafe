# SMART DINE (Phase 1: Foundation)
Run: `cp .env.example .env` (values badlo), phir `set -a; . ./.env; set +a`
1. `docker compose up -d`
2. `cd backend && mvn spring-boot:run`
3. `cd frontend && npm install && npm run dev` -> http://localhost:5173
Needs Java 17, Maven, Node 20+, Docker. See docs/ARCHITECTURE.md.
