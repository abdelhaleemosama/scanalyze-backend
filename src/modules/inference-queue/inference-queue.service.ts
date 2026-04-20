import { Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { Queue, Job } from 'bull';
import { v4 as uuidv4 } from 'uuid';

export interface InferenceJobData {
  jobId: string;
  scanId: string;
  caseId: string;
  modelVersionId: string;
  scanUrl: string;
  callbackUrl: string;
  priority: 'urgent' | 'normal' | 'low';
  metadata: {
    patientIdMasked: string;
    studyDate: string;
    modality: string;
    bodyPart: string;
  };
  createdAt: string;
  createdBy: string;
}

@Injectable()
export class InferenceQueueService implements OnApplicationShutdown {
  private readonly logger = new Logger(InferenceQueueService.name);

  constructor(
    @InjectQueue('inference') private inferenceQueue: Queue,
  ) {}

  async addInferenceJob(data: {
    scanId: string;
    caseId: string;
    modelVersionId: string;
    scanUrl: string;
    priority?: 'urgent' | 'normal' | 'low';
    metadata: any;
    userId: string;
  }): Promise<{ jobId: string; status: string }> {
    const jobId = uuidv4();
    const priority = data.priority || 'normal';
    const priorityMap = { urgent: 1, normal: 5, low: 10 };

    const jobData: InferenceJobData = {
      jobId,
      scanId: data.scanId,
      caseId: data.caseId,
      modelVersionId: data.modelVersionId,
      scanUrl: data.scanUrl,
      callbackUrl: `${process.env.APP_BASE_URL}/api/v1/inference/callback`,
      priority,
      metadata: data.metadata,
      createdAt: new Date().toISOString(),
      createdBy: data.userId,
    };

    const job = await this.inferenceQueue.add('process-scan', jobData, {
      jobId,
      priority: priorityMap[priority],
    });

    this.logger.log(`Added inference job ${jobId} to queue with priority ${priority}`);

    return {
      jobId: job.id as string,
      status: 'queued',
    };
  }

  async getJobStatus(jobId: string): Promise<any> {
    const job = await this.inferenceQueue.getJob(jobId);
    
    if (!job) {
      return null;
    }

    const state = await job.getState();
    const progress = job.progress();
    const failedReason = job.failedReason;

    return {
      jobId: job.id,
      status: state,
      progress,
      data: job.data,
      result: job.returnvalue,
      failedReason,
      createdAt: new Date(job.timestamp).toISOString(),
      processedAt: job.processedOn ? new Date(job.processedOn).toISOString() : null,
      finishedAt: job.finishedOn ? new Date(job.finishedOn).toISOString() : null,
    };
  }

  async cancelJob(jobId: string): Promise<boolean> {
    const job = await this.inferenceQueue.getJob(jobId);
    
    if (!job) {
      return false;
    }

    const state = await job.getState();
    
    if (state === 'active') {
      this.logger.warn(`Cannot cancel active job ${jobId}`);
      return false;
    }

    await job.remove();
    this.logger.log(`Cancelled job ${jobId}`);
    return true;
  }

  async retryFailedJob(jobId: string): Promise<boolean> {
    const job = await this.inferenceQueue.getJob(jobId);
    
    if (!job) {
      return false;
    }

    const state = await job.getState();
    
    if (state !== 'failed') {
      this.logger.warn(`Job ${jobId} is not in failed state`);
      return false;
    }

    await job.retry();
    this.logger.log(`Retrying failed job ${jobId}`);
    return true;
  }

  async getQueueMetrics(): Promise<any> {
    const [waiting, active, completed, failed, delayed] = await Promise.all([
      this.inferenceQueue.getWaitingCount(),
      this.inferenceQueue.getActiveCount(),
      this.inferenceQueue.getCompletedCount(),
      this.inferenceQueue.getFailedCount(),
      this.inferenceQueue.getDelayedCount(),
    ]);

    return {
      waiting,
      active,
      completed,
      failed,
      delayed,
      total: waiting + active + completed + failed + delayed,
    };
  }

  async cleanOldJobs(olderThanDays: number = 7): Promise<void> {
    const timestamp = Date.now() - olderThanDays * 24 * 60 * 60 * 1000;
    
    await this.inferenceQueue.clean(timestamp, 'completed');
    await this.inferenceQueue.clean(timestamp, 'failed');
    
    this.logger.log(`Cleaned jobs older than ${olderThanDays} days`);
  }

  async onApplicationShutdown() {
    try {
      this.logger.log('Closing inference queue...');
      await this.inferenceQueue.close();
    } catch (error) {
      this.logger.warn('Failed to close inference queue', error as Error);
    }
  }
}
