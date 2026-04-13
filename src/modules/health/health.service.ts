import { Injectable, Inject, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import { S3Adapter } from '../storage/s3.adapter';

export interface HealthStatus {
  status: 'healthy' | 'unhealthy';
  timestamp: string;
  uptime: number;
  version: string;
}

export interface DetailedHealthStatus extends HealthStatus {
  checks: {
    database: { status: string; responseTime?: number; error?: string };
    redis: { status: string; responseTime?: number; error?: string };
    s3: { status: string; responseTime?: number; error?: string };
  };
}

@Injectable()
export class HealthService {
  constructor(
    @InjectDataSource()
    private dataSource: DataSource,
    @Inject('REDIS_CLIENT')
    private redisClient: Redis,
    private s3Adapter: S3Adapter,
  ) {}

  async check(): Promise<HealthStatus> {
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: process.env.npm_package_version || '1.0.0',
    };
  }

  async detailedCheck(): Promise<DetailedHealthStatus> {
    const checks = {
      database: await this.checkDatabase(),
      redis: await this.checkRedis(),
      s3: await this.checkS3(),
    };

    const allHealthy = Object.values(checks).every((check) => check.status === 'healthy');

    const result: DetailedHealthStatus = {
      status: allHealthy ? 'healthy' : 'unhealthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: process.env.npm_package_version || '1.0.0',
      checks,
    };

    if (!allHealthy) {
      throw new ServiceUnavailableException(result);
    }

    return result;
  }

  private async checkDatabase(): Promise<{ status: string; responseTime?: number; error?: string }> {
    const start = Date.now();
    try {
      await this.dataSource.query('SELECT 1');
      return {
        status: 'healthy',
        responseTime: Date.now() - start,
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  private async checkRedis(): Promise<{ status: string; responseTime?: number; error?: string }> {
    const start = Date.now();
    try {
      await this.redisClient.ping();
      return {
        status: 'healthy',
        responseTime: Date.now() - start,
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  private async checkS3(): Promise<{ status: string; responseTime?: number; error?: string }> {
    const start = Date.now();
    try {
      // Simple check - try to generate a signed URL
      await this.s3Adapter.getSignedDownloadUrl('health-check-test', 60);
      return {
        status: 'healthy',
        responseTime: Date.now() - start,
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }
}
