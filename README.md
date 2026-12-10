# Scanalyze Backend

REST API for **Scanalyze**, a medical CT scan analysis platform. It manages patients, cases and DICOM scans, sends scans to an AI inference service through RabbitMQ, and stores the AI results, radiologist reports and feedback.

Built with **NestJS 10 · TypeScript · PostgreSQL (TypeORM) · RabbitMQ · Redis · AWS S3**.

## Features

- **Authentication & authorization**: JWT access and refresh tokens (cookie or `Authorization` header), CSRF protection, bcrypt password hashing, role- and permission-based access (`admin`, `doctor`, `ai_engineer`).
- **Clinical workflow**: patients, cases with a configurable status lifecycle and history, assignment rules, scans, AI results, reports with finalization, and doctor feedback on AI diagnoses.
- **Scan uploads**: presigned S3 upload and download URLs, plus DICOM validation, metadata extraction and thumbnail generation (`dicom-parser`, `sharp`).
- **AI inference pipeline**:
  - Publishes jobs to RabbitMQ topic exchanges, with priority queues and dead-letter queues.
  - Accepts HMAC-SHA256 signed callbacks from the AI worker.
  - Retries callbacks through a retry queue.
  - Manages model versions (deploy and retire).
- **Resilience**: a circuit breaker and exponential-backoff reconnects for RabbitMQ. On shutdown, the service lets in-flight consumers finish before closing (graceful drain).
- **Collaboration**: shareable case links with token-based viewing and comments.
- **Observability**:
  - Structured logging (Winston) with correlation IDs.
  - A full audit trail with export.
  - Health checks, Prometheus metrics (`prom-client`), and queue, database and system monitoring with alerts.
- **Security hardening**: named rate limiters for general, auth and callback routes, a strict CORS allow-list, and a global validation pipe and exception filter.

## Architecture

```
                 ┌──────────────────┐
  Web dashboard ─▶  Nginx reverse   │
                 │  proxy (/api)    │
                 └────────┬─────────┘
                          ▼
┌─────────────────────────────────────────────┐        ┌──────────────┐
│  Scanalyze Backend (NestJS) — this repo     │◀──────▶│ PostgreSQL   │
│  REST API · auth · business modules         │        │ (Neon)       │
│  RabbitMQ publisher/consumers · metrics     │◀──────▶│ Redis        │
└───────┬─────────────────────────▲───────────┘        │ (cache/jobs) │
        │ publish jobs            │ signed callback    └──────────────┘
        ▼                         │
┌──────────────────┐     ┌────────┴─────────┐          ┌──────────────┐
│ RabbitMQ         │────▶│ AI inference     │◀────────▶│ AWS S3       │
│ (CloudAMQP)      │     │ worker (Python)  │          │ scans/models │
│ jobs · DLQ ·     │     └──────────────────┘          │ /results     │
│ callback retry   │                                   └──────────────┘
└──────────────────┘
```

The web dashboard and the AI inference worker are separate services and aren't part of this repository.

## Project structure

```
src/
├── common/          # guards (JWT, roles, CSRF, throttling), filters, pipes,
│                    # interceptors, logging, pagination, utilities
├── config/          # database, Redis, S3 and JWT configuration
├── database/        # TypeORM migrations, seeders (roles, permissions, specialties)
├── modules/
│   ├── auth/            users/          patients/        cases/
│   ├── scans/           storage/        inference/       reports/
│   ├── feedback/        collaboration/  dashboard/       audit/
│   ├── admin/           health/         monitoring/      redis/
│   ├── rabbitmq/        # publisher, consumers, DLQ admin, Prometheus metrics
│   ├── inference-queue/ # inference job producer
│   └── scan-queue/      # scan ingestion producer + DICOM processing
├── app.module.ts
└── main.ts
test/                # service-level and integration specs
infra/reverse-proxy/ # Nginx config for the compose stack
config/              # RabbitMQ definitions
scripts/             # dev port check, RabbitMQ user setup
```

## Getting started

### Prerequisites

- Node.js 22 (the Dockerfile uses 22.12)
- PostgreSQL (this project uses Neon, but any PostgreSQL works)
- Redis 7
- RabbitMQ (CloudAMQP or local)
- An AWS S3 bucket, for scan storage

### Install and configure

```bash
npm install
cp .env.example .env
```

Fill in `.env`. The most important values:

| Variable | Purpose |
|---|---|
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | Two distinct secrets of 32+ characters. The app won't start in production without them. |
| `DB_HOST`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME` (or `DATABASE_URL`) | PostgreSQL connection |
| `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` | Redis connection |
| `CLOUDAMQP_URL` (or `RABBITMQ_HOST` / `RABBITMQ_USER` / `RABBITMQ_PASSWORD`) | RabbitMQ connection |
| `INFERENCE_CALLBACK_SECRET` | Shared HMAC key for verifying AI worker callbacks |
| `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `S3_BUCKET` | S3 storage |
| `ALLOWED_ORIGINS` | Comma-separated CORS allow-list. Required in production. |

See [`.env.example`](.env.example) for the full list, with comments.

### Database

```bash
npm run migration:run   # apply migrations
npm run seed            # seed roles, permissions and specialties
```

Or run `./setup-database.sh` to do both.

### Run

```bash
npm run start:dev       # watch mode on http://localhost:3000
npm run build && npm run start:prod
```

## API overview

All routes are served from the app root (behind the reverse proxy they're under `/api`). Most routes require a JWT.

| Area | Main routes |
|---|---|
| Auth | `POST /auth/register` · `/auth/login` · `/auth/refresh` · `/auth/logout` · `/auth/change-password` · `GET /auth/me` |
| Users | `GET/POST /users` · `GET/PATCH/DELETE /users/:id` · role, specialty and permission management |
| Patients | `GET/POST /patients` · `GET/PATCH/DELETE /patients/:id` |
| Cases | `GET/POST /cases` · `GET /cases/counts` · `GET /cases/:id/details` · `PATCH /cases/:id/status` · `POST /cases/:id/assign` · `GET /cases/:id/status-history` |
| Scans | `POST /scans/upload-url` · `POST /scans` · `GET /scans/:id` · `GET /scans/:id/link` · `GET /scans/case/:caseId` · `GET /scans/queue/metrics` |
| Inference | `POST /inference/start` · `GET /inference/job/:jobId` · cancel and retry · `POST /inference/callback` (signed) · `GET /inference/results/...` · model management under `/inference/models` |
| Reports | `POST /reports` · `GET/PATCH /reports/:id` · `PATCH /reports/:id/finalize` · `GET /reports/case/:caseId` |
| Feedback | `POST /feedback` · `GET /feedback/trends` · by case, by diagnosis, my feedback |
| Collaboration | `POST /collaboration` · `GET /collaboration/view/:token` · `POST /collaboration/view/:token/comment` |
| Dashboard | `GET /dashboard/active-cases` · `/dashboard/flagged-cases` · `/dashboard/ai-performance` |
| Audit | `GET /audit` · `GET /audit/export` · by entity, case or user · `GET /audit/my-activity` |
| Admin | case statuses, assignment rules, visualization type · DLQ: `GET /admin/dlq/stats` · `/admin/dlq/messages` · `POST /admin/dlq/retry/:messageId` · `DELETE /admin/dlq/purge` |
| Health & monitoring | `GET /health` · `GET /health/detailed` · `GET /metrics` (Prometheus) · `GET /monitoring/{system,database,alerts,queues/...}` |

A Postman collection and environment are included: `Scanalyze_Test_Suite.postman_collection.json` and `Scanalyze_Test_Suite.postman_environment.json`.

## Testing

```bash
npm run test        # runs the *.spec.ts files under src/
npm run test:cov    # same, with a coverage report
```

More service-level and integration specs live in `test/`.

## Docker

The `Dockerfile` is a multi-stage build on Node 22 (slim). It uses `tini` as PID 1 so shutdown signals reach the app and RabbitMQ consumers drain cleanly.

```bash
docker build -t scanalyze/backend .
docker run --env-file .env -p 3000:3000 scanalyze/backend
```

`docker-compose.yml` describes the full Scanalyze stack: backend, web dashboard, AI worker and API, Redis, and an Nginx reverse proxy. The web dashboard and AI inference services build from their own repositories, which are expected to be checked out alongside this one.

## License

MIT
