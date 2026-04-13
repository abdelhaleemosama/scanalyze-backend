import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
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

describe('InferenceService', () => {
  let service: InferenceService;

  beforeEach(async () => {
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
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Case),
          useValue: {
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
            getSignedDownloadUrl: jest.fn().mockResolvedValue('https://s3.example.com/signed-url'),
          },
        },
        {
          provide: InferenceClientService,
          useValue: {
            submitJob: jest.fn().mockResolvedValue({ jobId: 'test-job-id' }),
            getJobStatus: jest.fn(),
          },
        },
        {
          provide: AnonymizationService,
          useValue: {
            maskMetadata: jest.fn((data) => ({ ...data, patient_id: null })),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const config: Record<string, any> = {
                'app.baseUrl': 'http://localhost:3000',
                INFERENCE_CONFIDENCE_THRESHOLD: 0.75,
              };
              return config[key];
            }),
          },
        },
        {
          provide: 'REDIS_CLIENT',
          useValue: {
            setex: jest.fn(),
            get: jest.fn(),
            keys: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<InferenceService>(InferenceService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
