import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { Queue, Job } from 'bull';
import { v4 as uuidv4 } from 'uuid';

export interface ScanIngestionJobData {
  jobId: string;
  scanId: string;
  caseId: string;
  patientId: string;
  fileS3Key: string;
  fileS3Bucket: string;
  uploadedBy: string;
  metadata: {
    originalFilename: string;
    fileSize: number;
    uploadedAt: string;
  };
}

@Injectable()
export class ScanQueueService implements OnApplicationShutdown {
  private readonly logger = new Logger(ScanQueueService.name);

  constructor(
    @InjectQueue('scan-ingestion') private scanQueue: Queue,
  ) {}

  async addScanJob(data: {
    scanId: string;
    caseId: string;
    patientId: string;
    fileS3Key: string;
    fileS3Bucket: string;
    originalFilename: string;
    fileSize: number;
    userId: string;
  }): Promise<{ jobId: string; status: string }> {
    const jobId = uuidv4();

    const jobData: ScanIngestionJobData = {
      jobId,
      scanId: data.scanId,
      caseId: data.caseId,
      patientId: data.patientId,
      fileS3Key: data.fileS3Key,
      fileS3Bucket: data.fileS3Bucket,
      uploadedBy: data.userId,
      metadata: {
        originalFilename: data.originalFilename,
        fileSize: data.fileSize,
        uploadedAt: new Date().toISOString(),
      },
    };

    const job = await this.scanQueue.add('process-scan', jobData, {
      jobId,
    });

    this.logger.log(`Added scan ingestion job ${jobId} for scan ${data.scanId}`);

    return {
      jobId: job.id as string,
      status: 'queued',
    };
  }

  async getJobStatus(jobId: string): Promise<any> {
    const job = await this.scanQueue.getJob(jobId);
    
    if (!job) {
      return null;
    }

    const state = await job.getState();
    const progress = job.progress();

    return {
      jobId: job.id,
      status: state,
      progress,
      data: job.data,
      result: job.returnvalue,
      failedReason: job.failedReason,
    };
  }

  async getQueueMetrics(): Promise<any> {
    const [waiting, active, completed, failed] = await Promise.all([
      this.scanQueue.getWaitingCount(),
      this.scanQueue.getActiveCount(),
      this.scanQueue.getCompletedCount(),
      this.scanQueue.getFailedCount(),
    ]);

    return {
      waiting,
      active,
      completed,
      failed,
      total: waiting + active + completed + failed,
    };
  }

  async onApplicationShutdown() {
    try {
      this.logger.log('Closing scan-ingestion queue...');
      await this.scanQueue.close();
    } catch (error) {
      this.logger.warn('Failed to close scan-ingestion queue', error as Error);
    }
  }
}
