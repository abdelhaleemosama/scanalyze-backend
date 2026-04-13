import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { InferencePollerService } from '../src/modules/inference/inference-poller.service';
import { InferenceClientService } from '../src/modules/inference/inference-client.service';
import { InferenceService } from '../src/modules/inference/inference.service';

describe('InferencePollerService', () => {
  let service: InferencePollerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InferencePollerService,
        {
          provide: 'REDIS_CLIENT',
          useValue: {
            keys: jest.fn().mockResolvedValue([]),
            get: jest.fn(),
            setex: jest.fn(),
          },
        },
        {
          provide: InferenceClientService,
          useValue: {
            getJobStatus: jest.fn(),
          },
        },
        {
          provide: InferenceService,
          useValue: {
            handleCallback: jest.fn(),
            markJobFailed: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const config: Record<string, any> = {
                INFERENCE_POLL_INTERVAL_MINUTES: 5,
                INFERENCE_TIMEOUT_MINUTES: 60,
              };
              return config[key];
            }),
          },
        },
      ],
    }).compile();

    service = module.get<InferencePollerService>(InferencePollerService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
