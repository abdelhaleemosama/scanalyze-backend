import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface S3ObjectMetadata {
  contentType: string;
  contentLength: number;
  lastModified: Date;
}

@Injectable()
export class S3Adapter {
  private s3Client: S3Client;
  private bucket: string;
  private configured: boolean;
  private baseUrl: string;

  constructor(private configService: ConfigService) {
    const region = configService.get<string>('s3.region');
    const accessKeyId = configService.get<string>('s3.accessKeyId');
    const secretAccessKey = configService.get<string>('s3.secretAccessKey');
    const bucket = configService.get<string>('s3.bucket');

    this.configured = Boolean(region && accessKeyId && secretAccessKey && bucket);
    this.baseUrl = this.configService.get<string>('APP_BASE_URL') || 'http://localhost:3000';

    if (!this.configured) {
      this.s3Client = new S3Client({ region: region || 'us-east-1' });
      this.bucket = bucket || '';
      return;
    }

    this.s3Client = new S3Client({
      region,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
    this.bucket = bucket;
  }

  private getMockUrl(key: string): string {
    // TODO: Replace mock URLs with real S3 config once credentials are available.
    return `${this.baseUrl}/mock-s3/${encodeURIComponent(key)}`;
  }

  async getSignedUploadUrl(
    key: string,
    contentType: string,
    expiresIn = 900,
  ): Promise<string> {
    try {
      if (!this.configured) {
        return this.getMockUrl(key);
      }
      const command = new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
      });
      return await getSignedUrl(this.s3Client, command, { expiresIn });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new InternalServerErrorException(
        `Failed to generate upload URL: ${message}`,
      );
    }
  }

  async uploadBuffer(key: string, body: Buffer, contentType = 'application/octet-stream'): Promise<void> {
    try {
      if (!this.configured) {
        return;
      }
      const command = new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      });
      await this.s3Client.send(command);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new InternalServerErrorException(`Failed to upload object: ${message}`);
    }
  }

  async downloadBuffer(key: string): Promise<Buffer> {
    try {
      if (!this.configured) {
        return Buffer.from('');
      }
      const command = new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });
      const response = await this.s3Client.send(command);
      const chunks: Buffer[] = [];
      const body = response.Body as NodeJS.ReadableStream;

      for await (const chunk of body) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }

      return Buffer.concat(chunks);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new InternalServerErrorException(`Failed to download object: ${message}`);
    }
  }

  async getSignedDownloadUrl(key: string, expiresIn = 3600): Promise<string> {
    try {
      if (!this.configured) {
        return this.getMockUrl(key);
      }
      const command = new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });
      return await getSignedUrl(this.s3Client, command, { expiresIn });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new InternalServerErrorException(
        `Failed to generate download URL: ${message}`,
      );
    }
  }

  async deleteObject(key: string): Promise<void> {
    try {
      if (!this.configured) {
        return;
      }
      const command = new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });
      await this.s3Client.send(command);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new InternalServerErrorException(`Failed to delete object: ${message}`);
    }
  }

  async getObjectMetadata(key: string): Promise<S3ObjectMetadata> {
    try {
      if (!this.configured) {
        return {
          contentType: 'application/octet-stream',
          contentLength: 0,
          lastModified: new Date(),
        };
      }
      const command = new HeadObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });
      const response = await this.s3Client.send(command);
      return {
        contentType: response.ContentType || 'application/octet-stream',
        contentLength: response.ContentLength || 0,
        lastModified: response.LastModified || new Date(),
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new InternalServerErrorException(
        `Failed to get object metadata: ${message}`,
      );
    }
  }
}
