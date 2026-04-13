import { Test, TestingModule } from '@nestjs/testing';
import { StorageService } from '../src/modules/storage/storage.service';
import { S3Adapter } from '../src/modules/storage/s3.adapter';

describe('StorageService', () => {
  let service: StorageService;
  let s3Adapter: S3Adapter;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StorageService,
        {
          provide: S3Adapter,
          useValue: {
            getSignedUploadUrl: jest.fn().mockResolvedValue('https://s3.example.com/upload'),
            getSignedDownloadUrl: jest.fn().mockResolvedValue('https://s3.example.com/download'),
            deleteObject: jest.fn().mockResolvedValue(undefined),
            getObjectMetadata: jest.fn().mockResolvedValue({
              contentType: 'application/dicom',
              contentLength: 1024,
              lastModified: new Date(),
            }),
          },
        },
      ],
    }).compile();

    service = module.get<StorageService>(StorageService);
    s3Adapter = module.get<S3Adapter>(S3Adapter);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getSignedUploadUrl', () => {
    it('should return signed upload URL', async () => {
      const url = await service.getSignedUploadUrl('test-key', 'application/dicom');
      expect(url).toBe('https://s3.example.com/upload');
      expect(s3Adapter.getSignedUploadUrl).toHaveBeenCalledWith('test-key', 'application/dicom', undefined);
    });
  });

  describe('generateScanKey', () => {
    it('should generate correct scan key', () => {
      const key = service.generateScanKey('case-123', 'scan-456', 'file.dcm');
      expect(key).toBe('scans/case-123/scan-456/file.dcm');
    });
  });
});
