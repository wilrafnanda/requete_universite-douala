# UnivRequêtes — Plateforme de Gestion des Requêtes Académiques

Full-stack academic request management platform built with **React + Vite + TypeScript + Express + MongoDB**.
All user-facing text is in **French**; code, collections, comments, and API routes are in **English**.

## Architecture

- **Shared domain module (`shared/domain`)**: Zod schemas (R1–R6), data-driven routing resolver, `RequestStatus` state machine, central `can()` RBAC policy matrix, and CSV registry parser. Imported identically by the Express backend and the browser mock client.
- **Dual data mode (`VITE_DATA_MODE`)**:
  - `mock` (default in AI Studio preview): runs completely in the browser with seeded demo data (`localStorage`).
  - `api` (local or Atlas production): communicates with `/api/v1` backed by MongoDB.
- **Storage driver (`STORAGE_DRIVER`)**: `local` (default, `./storage` folder) or `gridfs` (MongoDB GridFS, useful with MongoDB Atlas).
- **API docs**: available at `http://localhost:3000/api/docs` (OpenAPI JSON at `/api/openapi.json`).

---

## Run on your computer

### Prerequisites (Windows, macOS, Linux)

- **Node.js 20+**
- **Either**:
  - **Docker Desktop** (recommended for local MongoDB + Mongo Express viewer), **or**
  - An existing local MongoDB installation, **or**
  - A free **MongoDB Atlas** online cluster URL.
- For `db:backup` and `db:restore`, install **MongoDB Database Tools** (`mongodump` / `mongorestore`).

### Step 1 — Install dependencies

```bash
npm install
```

### Step 2 — Configure `.env`

Copy `.env.example` to `.env`:

- **macOS / Linux**: `cp .env.example .env`
- **Windows (PowerShell)**: `Copy-Item .env.example .env`

Fill in these variables (never commit `.env`):

```env
VITE_DATA_MODE="api"
MONGODB_URI="mongodb://univ_admin:univ_local_dev_password@localhost:27017/univrequetes?authSource=admin"
MONGO_INITDB_ROOT_USERNAME="univ_admin"
MONGO_INITDB_ROOT_PASSWORD="univ_local_dev_password"
JWT_ACCESS_SECRET="replace-with-a-long-random-secret"
JWT_REFRESH_SECRET="replace-with-another-long-random-secret"
SEED_DEMO_PASSWORD="change_me_dev_password"
STORAGE_DRIVER="local"
```

**Using MongoDB Atlas online instead of Docker?**
Replace `MONGODB_URI` with your Atlas SRV connection string (`mongodb+srv://...`), optionally set `STORAGE_DRIVER="gridfs"`, and skip `db:up` (run `npm run db:seed` directly).

### Step 3 — Start MongoDB & seed demo data

- **With Docker (default)**:
  ```bash
  npm run setup:local
  ```
  - MongoDB runs on `localhost:27017` (persistent volume `univrequetes_mongo_data`).
  - **Mongo Express** (web database viewer) runs on `http://localhost:8081`.
- **With existing local MongoDB or MongoDB Atlas**:
  ```bash
  npm run db:seed
  ```

### Step 4 — Start the app

```bash
npm run dev
```

Open `http://localhost:3000`. API docs are at `http://localhost:3000/api/docs`.

---

## Demo accounts (development only)

All seeded accounts share the password you set in `SEED_DEMO_PASSWORD` inside your local `.env`:

| Role | Login | Entity |
|---|---|---|
| Student (activated) | `2025info001` | Département Informatique |
| Student (activated) | `2025info003` | Département Informatique |
| Student (activated) | `2025math001` | Département Mathématiques |
| Department Admin | `admin.info` | Département Informatique |
| Department Subcontractor | `agent.info` | Département Informatique |
| Teacher | `prof.diop` | Département Informatique |
| Scolarité Admin | `admin.scol` | Scolarité |
| IT Unit Admin | `admin.it` | Cellule informatique |
| Administration Admin | `admin.univ` | Administration |

Unactivated registry matricules ready to test first-time activation: `2025INFO005`, `2025MATH004`, `2025PHYS004`.

---

## Database & Registry Commands

- `npm run db:up` — Start Docker MongoDB + Mongo Express
- `npm run db:down` — Stop containers (data survives in named volume)
- `npm run db:seed` — Idempotent seed of entities, 30 registry students, staff, and 15 requests
- `npm run db:reset` — Drop database and re-seed
- `npm run db:backup` — Timestamped `mongodump` into `./backups`
- `npm run db:restore` — Restore latest backup (or pass path: `npm run db:restore backups/mongo-...`)
- `npm run registry:import -- docs/sample-student-registry.csv` — Import student registry CSV
- `npm test` — Run Vitest automated business-rule and acceptance-criteria tests

---

## Troubleshooting

- **Port 3000 already used**: Change `PORT=3001` in `.env` and update `CORS_ORIGINS`.
- **Port 27017 already used**: Stop your local MongoDB service or change the host port mapping in `docker-compose.yml` (`"27018:27017"`) and update `MONGODB_URI`.
- **Docker not running**: Open Docker Desktop and wait until the engine is healthy before running `npm run setup:local`.
- **Authentication failed**: Verify `MONGO_INITDB_ROOT_USERNAME`, `MONGO_INITDB_ROOT_PASSWORD`, and `?authSource=admin` match inside `.env`.
- **MongoDB Atlas connection timeout**: Add your current IP address to the Atlas Network Access allowlist.
