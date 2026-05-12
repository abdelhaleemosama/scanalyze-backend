import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { InferenceService } from '../src/modules/inference/inference.service';
import { AiDiagnosis } from '../src/modules/inference/entities/ai-diagnosis.entity';
import { Visualization } from '../src/modules/inference/entities/visualization.entity';
import { ModelVersion } from '../src/modules/inference/entities/model-version.entity';
import { Scan } from '../src/modules/scans/entities/scan.entity';
import { Case } from '../src/modules/cases/entities/case.entity';
import { Status } from '../src/modules/cases/entities/status.entity';
import { StorageService } from '../src/modules/storage/storage.service';
import { InferenceClientService } from '../src/modules/inference/inference-client.service';
import { AnonymizationService } from '../src/modules/inference/anonymization.service';
import { InferenceQueueService } from '../src/modules/inference-queue/inference-queue.service';

describe('InferenceService - Presigned URL Regeneration', () => {
  let service: InferenceService;
  let storageService: StorageService;
  let scanRepository: any;
  let redisClient: any;

  const mockJobId = 'test-job-123';
  const mockScanId = 'test-scan-456';
  const mockCaseId = 'test-case-789';
  const mockFilePath = 'scans/test-case-789/test-scan-456/scan.dcm';
  const mockPresignedUrl = 'https://s3.example.com/signed-url?expires=7200';

  beforeEach(async () => {
    // Mock Redis client
    const mockRedisClient = {
      get: jest.fn(),
      setex: jest.fn(),
      incr: jest.fn(),
      expire: jest.fn(),
      multi: jest.fn(() => ({
        incr: jest.fn().mockReturnThis(),
        expire: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue([]),
      })),
    };

    // Mock scan repository
    const mockScanRepository = {
      findOne: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InferenceService,
        {
          provide: getRepositoryToken(AiDiagnosis),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Visualization),
          useValue: {
            find: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(ModelVersion),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Scan),
          useValue: mockScanRepository,
        },
        {
          provide: getRepositoryToken(Case),
          useValue: {
            findOne: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Status),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: StorageService,
          useValue: {
            getSignedDownloadUrl: jest.fn(),
          },
        },
        {
          provide: InferenceClientService,
          useValue: {
            submitJob: jest.fn(),
            getJobStatus: jest.fn(),
          },
        },
        {
          provide: InferenceQueueService,
          useValue: {
            addInferenceJob: jest.fn(),
            getJobStatus: jest.fn(),
            cancelJob: jest.fn(),
            retryFailedJob: jest.fn(),
            getQueueMetrics: jest.fn(),
          },
        },
        {
          provide: AnonymizationService,
          useValue: {
            maskMetadata: jest.fn((data) => ({ ...data, patient_id: null })),
          },
        },
        {
          provide: 'REDIS_CLIENT',
          useValue: mockRedisClient,
        },
      ],
    }).compile();

    service = module.get<InferenceService>(InferenceService);
    storageService = module.get<StorageService>(StorageService);
    scanRepository = module.get(getRepositoryToken(Scan));
    redisClient = module.get('REDIS_CLIENT');
  });

  describe('regeneratePresignedUrl', () => {
    it('should successfully regenerate presigned URL for valid job', async () => {
      // Arrange
      const mockJobData = {
        jobId: mockJobId,
        scanId: mockScanId,
        caseId: mockCaseId,
        status: 'queued',
      };

      const mockScan = {
        scan_id: mockScanId,
        file_path: mockFilePath,
        case_id: mockCaseId,
      };

      redisClient.get.mockResolvedValueOnce(JSON.stringify(mockJobData));
      redisClient.get.mockResolvedValueOnce(null); // Rate limit check
      scanRepository.findOne.mockResolvedValue(mockScan);
      (storageService.getSignedDownloadUrl as jest.Mock).mockResolvedValue(mockPresignedUrl);

      // Act
      const result = await service.regeneratePresignedUrl(mockJobId);

      // Assert
      expect(result).toEqual({
        jobId: mockJobId,
        scanId: mockScanId,
        presignedUrl: mockPresignedUrl,
        expiresIn: 7200,
        generatedAt: expect.any(String),
      });

      expect(redisClient.get).toHaveBeenCalledWith(`job:${mockJobId}`);
      expect(scanRepository.findOne).toHaveBeenCalledWith({
        where: { scan_id: mockScanId },
      });
      expect(storageService.getSignedDownloadUrl).toHaveBeenCalledWith(mockFilePath, 7200);
    });

    it('should throw NotFoundException when job does not exist', async () => {
      // Arrange
      redisClient.get.mockResolvedValue(null);

      // Act & Assert
      await expect(service.regeneratePresignedUrl(mockJobId)).rejects.toThrow(NotFoundException);
      expect(redisClient.get).toHaveBeenCalledWith(`job:${mockJobId}`);
    });

    it('should throw NotFoundException when scan does not exist', async () => {
      // Arrange
      const mockJobData = {
        jobId: mockJobId,
        scanId: mockScanId,
        caseId: mockCaseId,
      };

      redisClient.get.mockResolvedValueOnce(JSON.stringify(mockJobData));
      redisClient.get.mockResolvedValueOnce(null); // Rate limit check
      scanRepository.findOne.mockResolvedValue(null);

      // Act & Assert
      await expect(service.regeneratePresignedUrl(mockJobId)).rejects.toThrow(NotFoundException);
    });

    it('should enforce rate limiting (10 requests per minute)', async () => {
      // Arrange
      const mockJobData = {
        jobId: mockJobId,
        scanId: mockScanId,
        caseId: mockCaseId,
      };

      redisClient.get.mockResolvedValueOnce(JSON.stringify(mockJobData));
      redisClient.get.mockResolvedValueOnce('10'); // Rate limit reached

      // Act & Assert
      await expect(service.regeneratePresignedUrl(mockJobId)).rejects.toThrow(BadRequestException);
      await expect(service.regeneratePresignedUrl(mockJobId)).rejects.toThrow(
        'Rate limit exceeded: maximum 10 requests per minute per scan',
      );
    });

    it('should increment rate limit counter on successful regeneration', async () => {
      // Arrange
      const mockJobData = {
        jobId: mockJobId,
        scanId: mockScanId,
        caseId: mockCaseId,
      };

      const mockScan = {
        scan_id: mockScanId,
        file_path: mockFilePath,
        case_id: mockCaseId,
      };

      const mockMulti = {
        incr: jest.fn().mockReturnThis(),
        expire: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue([]),
      };

      redisClient.get.mockResolvedValueOnce(JSON.stringify(mockJobData));
      redisClient.get.mockResolvedValueOnce('5'); // Current rate limit count
      redisClient.multi.mockReturnValue(mockMulti);
      scanRepository.findOne.mockResolvedValue(mockScan);
      (storageService.getSignedDownloadUrl as jest.Mock).mockResolvedValue(mockPresignedUrl);

      // Act
      await service.regeneratePresignedUrl(mockJobId);

      // Assert
      expect(mockMulti.incr).toHaveBeenCalledWith(`ratelimit:presigned-url:${mockScanId}`);
      expect(mockMulti.expire).toHaveBeenCalledWith(`ratelimit:presigned-url:${mockScanId}`, 60);
      expect(mockMulti.exec).toHaveBeenCalled();
    });
  });
});
