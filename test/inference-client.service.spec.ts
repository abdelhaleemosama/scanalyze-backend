import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { of, throwError } from 'rxjs';
import { InferenceClientService } from '../src/modules/inference/inference-client.service';

describe('InferenceClientService', () => {
  let service: InferenceClientService;
  let httpService: HttpService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InferenceClientService,
        {
          provide: HttpService,
          useValue: {
            post: jest.fn(),
            get: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue('http://ai-service.example.com'),
          },
        },
      ],
    }).compile();

    service = module.get<InferenceClientService>(InferenceClientService);
    httpService = module.get<HttpService>(HttpService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('submitJob', () => {
    it('should submit job successfully', async () => {
      const mockResponse = { data: { jobId: 'test-job-123' } };
      jest.spyOn(httpService, 'post').mockReturnValue(of(mockResponse) as any);

      const result = await service.submitJob({
        scan_url: 'https://s3.example.com/scan',
        case_id_masked: null,
        model_version_id: 'model-123',
        callback_url: 'http://localhost:3000/callback',
      });

      expect(result.jobId).toBe('test-job-123');
    });
  });
});
