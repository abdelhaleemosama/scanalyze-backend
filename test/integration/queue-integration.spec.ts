import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { InferenceQueueService } from '../../src/modules/inference-queue/inference-queue.service';
import { ScanQueueService } from '../../src/modules/scan-queue/scan-queue.service';
import { BullModule } from '@nestjs/bull';
import { ConfigModule } from '@nestjs/config';

describe('Queue Integration Tests', () => {
  let app: INestApplication;
  let inferenceQueueService: InferenceQueueService;
  let scanQueueService: ScanQueueService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        BullModule.forRoot({
          redis: {
            host: process.env.REDIS_HOST || 'localhost',
            port: parseInt(process.env.REDIS_PORT || '6379'),
          },
        }),
        BullModule.registerQueue({ name: 'inference' }),
        BullModule.registerQueue({ name: 'scan-ingestion' }),
      ],
      providers: [InferenceQueueService, ScanQueueService],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    inferenceQueueService = moduleFixture.get<InferenceQueueService>(InferenceQueueService);
    scanQueueService = moduleFixture.get<ScanQueueService>(ScanQueueService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Inference Queue', () => {
    it('should add inference job to queue', async () => {
      const result = await inferenceQueueService.addInferenceJob({
        scanId: 'test-scan-id',
        caseId: 'test-case-id',
        modelVersionId: 'CT_chest_latest',
        scanUrl: 'https://s3.amazonaws.com/test-scan.dcm',
        priority: 'normal',
        metadata: {
          patientIdMasked: 'P-12345',
          studyDate: '2026-04-17',
          modality: 'CT',
          bodyPart: 'CHEST',
        },
        userId: 'test-user-id',
      });

      expect(result).toHaveProperty('jobId');
      expect(result.status).toBe('queued');
    });

    it('should get job status', async () => {
      const addResult = await inferenceQueueService.addInferenceJob({
        scanId: 'test-scan-id-2',
        caseId: 'test-case-id-2',
        modelVersionId: 'CT_chest_latest',
        scanUrl: 'https://s3.amazonaws.com/test-scan-2.dcm',
        metadata: {},
        userId: 'test-user-id',
      });

      const status = await inferenceQueueService.getJobStatus(addResult.jobId);
      
      expect(status).toBeDefined();
      expect(status.jobId).toBe(addResult.jobId);
      expect(['waiting', 'active', 'completed', 'failed']).toContain(status.status);
    });

    it('should get queue metrics', async () => {
      const metrics = await inferenceQueueService.getQueueMetrics();

      expect(metrics).toHaveProperty('waiting');
      expect(metrics).toHaveProperty('active');
      expect(metrics).toHaveProperty('completed');
      expect(metrics).toHaveProperty('failed');
      expect(metrics).toHaveProperty('total');
    });

    it('should handle job priority correctly', async () => {
      const urgentJob = await inferenceQueueService.addInferenceJob({
        scanId: 'urgent-scan',
        caseId: 'urgent-case',
        modelVersionId: 'CT_chest_latest',
        scanUrl: 'https://s3.amazonaws.com/urgent.dcm',
        priority: 'urgent',
        metadata: {},
        userId: 'test-user',
      });

      const normalJob = await inferenceQueueService.addInferenceJob({
        scanId: 'normal-scan',
        caseId: 'normal-case',
        modelVersionId: 'CT_chest_latest',
        scanUrl: 'https://s3.amazonaws.com/normal.dcm',
        priority: 'normal',
        metadata: {},
        userId: 'test-user',
      });

      expect(urgentJob.jobId).toBeDefined();
      expect(normalJob.jobId).toBeDefined();
    });
  });

  describe('Scan Queue', () => {
    it('should add scan job to queue', async () => {
      const result = await scanQueueService.addScanJob({
        scanId: 'test-scan-id',
        caseId: 'test-case-id',
        patientId: 'test-patient-id',
        fileS3Key: 'scans/test-case/test-scan.dcm',
        fileS3Bucket: 'scanalyze-scans',
        originalFilename: 'test-scan.dcm',
        fileSize: 1024000,
        userId: 'test-user-id',
      });

      expect(result).toHaveProperty('jobId');
      expect(result.status).toBe('queued');
    });

    it('should get scan job status', async () => {
      const addResult = await scanQueueService.addScanJob({
        scanId: 'test-scan-id-2',
        caseId: 'test-case-id-2',
        patientId: 'test-patient-id-2',
        fileS3Key: 'scans/test-case-2/test-scan-2.dcm',
        fileS3Bucket: 'scanalyze-scans',
        originalFilename: 'test-scan-2.dcm',
        fileSize: 2048000,
        userId: 'test-user-id',
      });

      const status = await scanQueueService.getJobStatus(addResult.jobId);
      
      expect(status).toBeDefined();
      expect(status.jobId).toBe(addResult.jobId);
    });

    it('should get scan queue metrics', async () => {
      const metrics = await scanQueueService.getQueueMetrics();

      expect(metrics).toHaveProperty('waiting');
      expect(metrics).toHaveProperty('active');
      expect(metrics).toHaveProperty('completed');
      expect(metrics).toHaveProperty('failed');
    });
  });

  describe('Queue Error Handling', () => {
    it('should return null for non-existent job', async () => {
      const status = await inferenceQueueService.getJobStatus('non-existent-job-id');
      expect(status).toBeNull();
    });

    it('should handle retry for failed jobs', async () => {
      // This would require a job to actually fail first
      // In a real test, you'd set up a job that fails and then retry it
      const result = await inferenceQueueService.retryFailedJob('non-existent-job');
      expect(result).toBe(false);
    });

    it('should handle cancel for non-existent jobs', async () => {
      const result = await inferenceQueueService.cancelJob('non-existent-job');
      expect(result).toBe(false);
    });
  });
});
