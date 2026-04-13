import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { S3Adapter } from '../src/modules/storage/s3.adapter';

describe('S3Adapter', () => {
  let adapter: S3Adapter;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        S3Adapter,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const config: Record<string, any> = {
                's3.region': 'us-east-1',
                's3.accessKeyId': 'test-key',
                's3.secretAccessKey': 'test-secret',
                's3.bucket': 'test-bucket',
              };
              return config[key];
            }),
          },
        },
      ],
    }).compile();

    adapter = module.get<S3Adapter>(S3Adapter);
  });

  it('should be defined', () => {
    expect(adapter).toBeDefined();
  });
});
