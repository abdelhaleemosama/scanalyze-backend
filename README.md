# Scanalyze Backend

Medical CT Scan AI Diagnosis Platform - NestJS Backend API

## Overview

Scanalyze is a production-ready medical web dashboard backend that enables:
- **Doctors** to submit CT scan cases, view AI diagnoses, and provide feedback
- **AI Engineers** to monitor model performance, manage model versions, and view flagged cases
- **Admins** to manage users, roles, system configuration, and audit logs

## Tech Stack

- **Framework**: NestJS 10 with TypeScript (strict mode)
- **Database**: PostgreSQL 15 with TypeORM
- **Cache/Sessions**: Redis 7
- **Authentication**: JWT with Redis-backed sessions
- **Storage**: AWS S3 (pre-signed URLs)
- **AI Integration**: External HTTP service with callback + polling
- **Documentation**: Swagger/OpenAPI

## Prerequisites

- Node.js 20+
- Docker & Docker Compose
- PostgreSQL 15
- Redis 7
- AWS S3 account (for file storage)

## Quick Start

### 1. Clone and Install

```bash
git clone <repository-url>
cd scanalyze-backend
npm install
```

### 2. Environment Configuration

```bash
cp .env.example .env
```

Edit `.env` and fill in the required values:
- Database credentials
- Redis configuration
- JWT secret
- AWS S3 credentials
- AI inference service URL and callback secret

### 3. Start Infrastructure

```bash
# Start PostgreSQL and Redis
docker-compose up -d postgres redis
```

### 4. Database Setup

```bash
# Run migrations (if available)
npm run typeorm:migrate

# Run seed data
npm run seed
```

### 5. Start Development Server

```bash
npm run start:dev
```

The API will be available at `http://localhost:3000`

Swagger documentation: `http://localhost:3000/api/docs`

### 6. Full Docker Deployment

```bash
# Build and start all services
docker-compose up --build
```

## API Documentation

### Base URL

All endpoints are prefixed with `/api/v1`

### Authentication

Most endpoints require JWT authentication:

```
Authorization: Bearer <access_token>
```

### Example Requests

#### 1. Register a New User

```bash
curl -X POST http://localhost:3000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "dr_jane",
    "email": "jane@hospital.com",
    "password": "SecurePass@123",
    "role_id": "<doctor_role_id>"
  }'
```

#### 2. Login

```bash
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "username": "admin",
    "password": "Admin@1234"
  }'
```

Response:
```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expiresIn": "15m"
}
```

#### 3. Create Patient

```bash
curl -X POST http://localhost:3000/api/v1/patients \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "clinic_id": "CLINIC-001",
    "name": "John Doe",
    "date_of_birth": "1980-05-15",
    "gender": "male"
  }'
```

#### 4. Create Case

```bash
curl -X POST http://localhost:3000/api/v1/cases \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "patient_id": "<patient_uuid>",
    "specialty_id": "<specialty_uuid>",
    "assignment_type": "manual"
  }'
```

#### 5. Assign Doctor to Case

```bash
curl -X POST http://localhost:3000/api/v1/cases/<case_id>/assign \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "doctor_id": "<doctor_uuid>"
  }'
```

#### 6. Register Scan

```bash
curl -X POST http://localhost:3000/api/v1/scans \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "case_id": "<case_uuid>",
    "file_path": "scans/<case_id>/<scan_id>/scan.dcm",
    "storage_location": "s3://scanalyze-bucket",
    "is_encrypted": false
  }'
```

#### 7. Get S3 Pre-signed Upload URL

```bash
curl -X GET "http://localhost:3000/api/v1/scans/<scan_id>/link" \
  -H "Authorization: Bearer <access_token>"
```

#### 8. Start AI Inference Job

```bash
curl -X POST http://localhost:3000/api/v1/inference/start \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "scan_id": "<scan_uuid>",
    "model_version_id": "<model_uuid>"
  }'
```

#### 9. Check Inference Job Status

```bash
curl -X GET "http://localhost:3000/api/v1/inference/job/<job_id>" \
  -H "Authorization: Bearer <access_token>"
```

#### 10. Simulate AI Service Callback

```bash
curl -X POST http://localhost:3000/api/v1/inference/callback \
  -H "x-inference-api-key: <INFERENCE_CALLBACK_SECRET>" \
  -H "Content-Type: application/json" \
  -d '{
    "jobId": "<job_id>",
    "status": "completed",
    "confidence_score": 0.92,
    "diagnosis_text": "Pulmonary nodule detected",
    "findings": "3mm nodule in right upper lobe",
    "result_file_path": "visualizations/<diagnosis_id>/heatmap.png",
    "visualizations": [{
      "type": "heatmap",
      "coordinates_json": {"x": 120, "y": 85, "radius": 15},
      "file_path": "visualizations/<diagnosis_id>/heatmap.png"
    }]
  }'
```

## Project Structure

```
scanalyze-backend/
├── src/
│   ├── config/              # Configuration files
│   ├── common/              # Shared utilities, guards, decorators
│   ├── modules/
│   │   ├── auth/            # Authentication & JWT
│   │   ├── users/           # User management
│   │   ├── patients/        # Patient records
│   │   ├── cases/           # Case management
│   │   ├── scans/           # CT scan metadata
│   │   ├── inference/       # AI inference orchestration
│   │   ├── feedback/        # Doctor feedback
│   │   ├── collaboration/   # Case collaboration
│   │   ├── reports/         # Medical reports
│   │   ├── audit/           # Audit logging
│   │   ├── storage/         # S3 integration
│   │   └── admin/           # Admin settings
│   ├── database/
│   │   └── seed/            # Database seeding
│   ├── main.ts              # Application entry point
│   └── app.module.ts        # Root module
├── test/                    # Unit tests
├── docker-compose.yml
├── Dockerfile
└── package.json
```

## Default Seed Data

The seed script creates:

### Roles
- `admin` - Full system access
- `doctor` - Clinical workflow access
- `ai_engineer` - Model management access

### Default Users
| Username | Email | Password | Role |
|----------|-------|----------|------|
| admin | admin@scanalyze.com | Admin@1234 | admin |
| dr_smith | dr.smith@scanalyze.com | Doctor@1234 | doctor |
| ai_eng | ai.eng@scanalyze.com | AiEng@1234 | ai_engineer |

### Specialties
- Radiology
- Neurology
- Cardiology
- Oncology
- General

### Case Statuses
- pending
- in_review
- ai_processing
- completed
- flagged
- archived

## Architecture

### Authentication Flow
1. User logs in with credentials
2. Server validates and generates JWT access token (15 min) + refresh token (7 days)
3. Session stored in Redis with key `session:{userId}:{jti}`
4. Every request validates JWT signature AND checks Redis session
5. Logout immediately deletes Redis session (instant invalidation)

### AI Inference Flow
1. Doctor/AI Engineer starts inference job
2. Backend anonymizes metadata and generates S3 pre-signed URL
3. Job submitted to external AI service with callback URL
4. AI service processes scan and posts results to callback endpoint
5. Fallback: Scheduled poller checks stuck jobs every 5 minutes
6. Results stored in database, case status updated

### Storage Architecture
- All files stored in AWS S3
- Backend never proxies file bytes
- Pre-signed URLs for upload (15 min TTL) and download (60 min TTL)
- Scan path pattern: `scans/{caseId}/{scanId}/{filename}`
- Visualization path pattern: `visualizations/{diagnosisId}/{filename}`

### RBAC (Role-Based Access Control)
- Permissions assigned to roles via join table
- Guards check role from JWT payload
- Doctor endpoints additionally verify case ownership
- Admin has full access, doctors have case-level access, AI engineers have read-only clinical access

## Scripts

```bash
# Development
npm run start:dev          # Start with hot reload
npm run start:debug        # Start with debugger

# Production
npm run build              # Compile TypeScript
npm run start:prod         # Run compiled code

# Database
npm run typeorm:migrate    # Run migrations
npm run typeorm:revert     # Revert last migration
npm run seed               # Seed database

# Testing
npm run test               # Run unit tests
npm run test:watch         # Run tests in watch mode
npm run test:cov           # Generate coverage report

# Code Quality
npm run lint               # Lint code
npm run format             # Format code with Prettier
```

## Environment Variables

See `.env.example` for all required environment variables.

Critical variables:
- `JWT_SECRET` - Must be strong random string in production
- `INFERENCE_CALLBACK_SECRET` - Shared secret with AI service
- `AWS_*` - AWS credentials for S3 access
- `DB_SYNCHRONIZE` - MUST be `false` in production

## Security Features

- JWT with Redis session validation
- bcrypt password hashing (saltRounds=12)
- Rate limiting (100 req/min global, 10 req/min auth endpoints)
- Helmet security headers
- CORS configuration
- Input validation with class-validator
- SQL injection protection via TypeORM parameterized queries
- API key authentication for inference callback

## Testing

Run the test suite:

```bash
npm run test
```

Tests cover:
- Authentication service (login, logout, refresh, session management)
- All service layer business logic
- S3 adapter (pre-signed URL generation)
- Inference client (HTTP calls, retries)
- Inference poller (stuck job detection)

## Deployment

### Docker Production Deployment

```bash
# Build production image
docker build -t scanalyze-backend:latest .

# Run with docker-compose
docker-compose up -d
```

### Manual Deployment

```bash
# Build
npm run build

# Set NODE_ENV
export NODE_ENV=production

# Run
node dist/main.js
```

## Monitoring & Logging

- All errors logged to console with stack traces
- Audit logs stored in database for compliance
- HTTP exception filter provides structured error responses
- Health check endpoints (TODO: implement /health)

## API Rate Limits

- Global: 100 requests per 60 seconds per IP
- Auth endpoints: 10 requests per 60 seconds per IP

## Support

For issues or questions, contact the development team.

## License

Proprietary - All rights reserved
