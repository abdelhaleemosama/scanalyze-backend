# Scanalyze Backend

Backend API for the Scanalyze Medical CT Scan Analysis Platform with integrated queue systems.

## Overview

This NestJS backend includes:
- **AI Inference Queue** - Manages AI inference job processing
- **Scan Ingestion Queue** - Handles DICOM scan processing
- **Bull Board** - Web UI for queue monitoring
- REST API endpoints for job management

## Project Structure

```
ScanalyzeBackend/
├── src/
│   ├── modules/
│   │   ├── inference-queue/          # AI Inference Queue Module
│   │   │   ├── inference-queue.module.ts
│   │   │   ├── inference-queue.service.ts
│   │   │   └── inference-queue.processor.ts
│   │   │
│   │   └── scan-queue/                # Scan Ingestion Queue Module
│   │       ├── scan-queue.module.ts
│   │       ├── scan-queue.service.ts
│   │       ├── scan-queue.processor.ts
│   │       └── dicom-processor.service.ts
│   │
│   ├── app.module.ts                  # Main application module
│   └── main.ts                        # Application entry point
│
├── package.json
├── tsconfig.json
├── .env.example
└── README.md
```

## Installation

```bash
npm install
```

## Configuration

Copy `.env.example` to `.env` and configure:

```bash
cp .env.example .env
```

Required configuration:
- `REDIS_HOST` - Redis server host
- `REDIS_PORT` - Redis server port
- `AWS_REGION` - AWS region for S3
- `S3_BUCKET` - S3 bucket for scans

## Running the Application

```bash
# Development
npm run start:dev

# Production
npm run build
npm run start:prod
```

## Queue Modules

### AI Inference Queue

Located in `src/modules/inference-queue/`

**Purpose**: Manages AI inference jobs for CT scan analysis

**Features**:
- Job prioritization (urgent, normal, low)
- Automatic retry with exponential backoff
- 5-minute timeout per job
- Job status tracking
- Queue metrics

**Usage**:
```typescript
import { InferenceQueueService } from './modules/inference-queue/inference-queue.service';

// Inject in your service
constructor(private inferenceQueueService: InferenceQueueService) {}

// Add job to queue
const result = await this.inferenceQueueService.addInferenceJob({
  scanId: 'scan-uuid',
  caseId: 'case-uuid',
  modelVersionId: 'CT_chest_1.2',
  scanUrl: 'https://s3.amazonaws.com/...',
  priority: 'normal',
  metadata: { ... },
  userId: 'user-uuid',
});
```

### Scan Ingestion Queue

Located in `src/modules/scan-queue/`

**Purpose**: Processes uploaded DICOM scans (validation, metadata, thumbnails)

**Features**:
- DICOM validation and integrity checks
- Metadata extraction
- Thumbnail generation (256x256 JPEG)
- Automatic retry with exponential backoff
- 2-minute timeout per job
- Progress tracking (10% → 100%)

**Usage**:
```typescript
import { ScanQueueService } from './modules/scan-queue/scan-queue.service';

// Inject in your service
constructor(private scanQueueService: ScanQueueService) {}

// Add job to queue
const result = await this.scanQueueService.addScanJob({
  scanId: 'scan-uuid',
  caseId: 'case-uuid',
  patientId: 'patient-uuid',
  fileS3Key: 'scans/raw/case_abc/scan.dcm',
  fileS3Bucket: 'scanalyze-scans',
  originalFilename: 'CT_CHEST_001.dcm',
  fileSize: 52428800,
  userId: 'user-uuid',
});
```

## Bull Board Monitoring

Access the queue monitoring UI at:

```
http://localhost:3000/admin/queues
```

Features:
- View all jobs (waiting, active, completed, failed)
- Inspect job details and data
- Retry failed jobs
- Clean old jobs
- Real-time queue metrics

## API Endpoints

### Inference Queue

```
POST   /inference/start              - Start inference job
GET    /inference/jobs/:jobId        - Get job status
DELETE /inference/jobs/:jobId        - Cancel job
POST   /inference/jobs/:jobId/retry  - Retry failed job
GET    /inference/queue/metrics      - Get queue metrics (admin)
```

### Scan Queue

```
POST   /scans/upload                 - Upload and queue scan
GET    /scans/:scanId                - Get scan status
GET    /scans/queue/metrics          - Get queue metrics (admin)
```

## Workers

The queue modules in this backend are **producers** that publish jobs to Redis queues.

**Separate workers** consume these jobs:

1. **AI Inference Worker** - `AI Inference/worker.py` (Python service)
   - Polls "inference" queue
   - Runs AI models
   - Sends callbacks to backend

2. **Scan Worker** - `Queues/Scan/scan_processor.py` (Python service, optional)
   - Polls "scan-ingestion" queue
   - Processes DICOM files
   - Generates thumbnails

## Architecture

```
┌─────────────────────────────────────────┐
│  Backend (NestJS) - This Project        │
│  - Queue modules (producers)            │
│  - REST API                             │
│  - Bull Board monitoring                │
│  Port: 3000                             │
└─────────────────┬───────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────┐
│  Redis                                  │
│  Port: 6379                             │
└─────────────────┬───────────────────────┘
                  │
        ┌─────────┴─────────┐
        ▼                   ▼
┌──────────────────┐  ┌──────────────────┐
│ AI Worker        │  │ Scan Worker      │
│ (Separate)       │  │ (Separate)       │
└──────────────────┘  └──────────────────┘
```

## Development

```bash
# Install dependencies
npm install

# Start Redis
docker run -d -p 6379:6379 redis:7-alpine

# Start development server
npm run start:dev

# Access application
open http://localhost:3000

# Access Bull Board
open http://localhost:3000/admin/queues
```

## Testing

```bash
# Unit tests
npm run test

# E2E tests
npm run test:e2e

# Test coverage
npm run test:cov
```

## Deployment

### Docker

```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .
RUN npm run build

EXPOSE 3000

CMD ["npm", "run", "start:prod"]
```

### Docker Compose

```yaml
version: '3.8'
services:
  backend:
    build: .
    ports:
      - "3000:3000"
    environment:
      - REDIS_HOST=redis
      - REDIS_PORT=6379
    depends_on:
      - redis
  
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
```

## Integration with Other Services

### AI Inference Service

The AI Inference Worker (`AI Inference/worker.py`) consumes jobs from the "inference" queue.

No modifications to the AI Inference project are required.

### Frontend

The frontend communicates with this backend via REST API endpoints.

## TODO

- [ ] Add authentication and authorization
- [ ] Add database integration (PostgreSQL/MongoDB)
- [ ] Add users, cases, and scans modules
- [ ] Add storage service for S3 operations
- [ ] Add webhook callback handling
- [ ] Add rate limiting
- [ ] Add API documentation (Swagger)
- [ ] Add logging and monitoring
- [ ] Add health checks
- [ ] Add graceful shutdown

## License

MIT License

---

**Project Status**: ✅ Queue modules integrated and ready

**Last Updated**: April 17, 2026
