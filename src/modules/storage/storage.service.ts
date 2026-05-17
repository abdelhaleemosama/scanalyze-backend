import { Injectable } from '@nestjs/common';
import { S3Adapter, S3ObjectMetadata } from './s3.adapter';

@Injectable()
export class StorageService {
  constructor(private s3Adapter: S3Adapter) {}

  async getSignedUploadUrl(
    key: string,
    contentType: string,
    expiresIn?: number,
  ): Promise<string> {
    return this.s3Adapter.getSignedUploadUrl(key, contentType, expiresIn);
  }

  async getSignedDownloadUrl(key: string, expiresIn?: number): Promise<string> {
    return this.s3Adapter.getSignedDownloadUrl(key, expiresIn);
  }

  async deleteObject(key: string): Promise<void> {
    return this.s3Adapter.deleteObject(key);
  }

  async uploadBuffer(
    key: string,
    body: Buffer,
    contentType = 'application/octet-stream',
  ): Promise<void> {
    return this.s3Adapter.uploadBuffer(key, body, contentType);
  }

  async downloadBuffer(key: string): Promise<Buffer> {
    return this.s3Adapter.downloadBuffer(key);
  }

  async getObjectMetadata(key: string): Promise<S3ObjectMetadata> {
    return this.s3Adapter.getObjectMetadata(key);
  }

  generateScanKey(caseId: string, scanId: string, filename: string): string {
    return `scans/${caseId}/${scanId}/${filename}`;
  }

  generateVisualizationKey(diagnosisId: string, filename: string): string {
    return `visualizations/${diagnosisId}/${filename}`;
  }
}
