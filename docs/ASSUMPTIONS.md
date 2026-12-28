# Assumptions & Open Decisions

- **Database Engine**: Per your Phase 1 choices, the platform uses **MongoDB** (local via Docker Compose + Mongo Express, existing local MongoDB, or online MongoDB Atlas via `MONGODB_URI`) with Mongoose schemas, UUID primary keys, strict Zod validation, and atomic conditional updates (`findOneAndUpdate`) for concurrent request assignment.
- **No Legacy Student Registry**: A starter CSV template (`docs/sample-student-registry.csv`), CLI script (`npm run registry:import`), and IT Unit admin import UI with live preview are provided alongside 30 seeded student records.
- **Default Feature Flags**:
  - `ENABLE_STUDENT_COMPLEMENT = true` (enabled by default).
  - `ENABLE_REJECTION = false` (disabled by default; can be toggled at runtime by the Administration admin).
- **Initial Validation Flag**: `R5` (Changement de filière) is seeded with `requiresValidation = true` as a realistic demonstration; all flags (`R1`–`R6`) are editable live by the Administration admin.
- **Student First Password Activation**: Students enter their official matricule (checked against `student_registry`), then choose and confirm their password (min. 8 characters).
- **Notifications**: Implemented with 20-second polling, isolated inside `AppShell` so it can switch cleanly to Server-Sent Events (SSE) later.
- **File Storage Driver**: Supports `local` (default, git-ignored `./storage` folder with strict directory confinement) and `gridfs` (MongoDB GridFS bucket, recommended when deploying online with MongoDB Atlas without persistent disk).
- **Browser Preview Mode**: `VITE_DATA_MODE=mock` uses the exact same shared domain module (`shared/domain`) as the Express backend and persists demo mutations in browser `localStorage` so every role and workflow can be tested directly without a running database.
