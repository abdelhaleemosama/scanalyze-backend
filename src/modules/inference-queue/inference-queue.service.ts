import { Injectable, Logger, OnApplicationShutdown, Inject, Optional } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { Queue, Job } from 'bull';
import { v4 as uuidv4 } from 'uuid';
import { RabbitMQPublisherService } from '../rabbitmq/services/rabbitmq-publisher.service';
import { S3Adapter } from '../storage/s3.adapter';
import { 
  createInferenceJobMessage, 
  MessagePriority, 
  SourceMode,
  JobMetadata 
} from '../rabbitmq/schemas/message.schema';
import { RabbitMQConfigFactory } from '../rabbitmq/rabbitmq.config';
import { StructuredLoggerService } from '../../common/logging';
import { AdminService } from '../admin/admin.service';
import { VisualizationTypeEnum } from '../../common/enums/visualization-type.enum';

export interface InferenceJobData {
  jobId: string;
  scanId: string;
  caseId: string;
  modelVersionId: string;
  scanUrl: string;
  callbackUrl: string;
  priority: 'urgent' | 'normal' | 'low';
  visualizationType: VisualizationTypeEnum;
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
  private readonly structuredLogger: StructuredLoggerService;

  constructor(
    @InjectQueue('inference') private inferenceQueue: Queue,
    @Optional() @Inject(RabbitMQPublisherService) private rabbitMQPublisher: RabbitMQPublisherService,
    @Optional() @Inject(S3Adapter) private s3Adapter: S3Adapter,
    private adminService: AdminService,
    structuredLoggerService: StructuredLoggerService,
  ) {
    this.structuredLogger = structuredLoggerService.setComponent('InferenceQueueService');
  }

  async addInferenceJob(data: {
    scanId: string;
    caseId: string;
    modelVersionId: string;
    scanUrl: string;
    priority?: 'urgent' | 'normal' | 'low';
    metadata: any;
    userId: string;
    s3Key?: string; // Optional S3 key for regenerating presigned URLs
  }): Promise<{ jobId: string; status: string }> {
    const jobId = uuidv4();
    const priority = data.priority || 'normal';
    const { visualization_type: visualizationType } = await this.adminService.getVisualizationType();
    
    // Check if RabbitMQ is enabled via feature flag (REQ-18.3, REQ-18.4, REQ-18.5)
    const useRabbitMQ = RabbitMQConfigFactory.isEnabled();
    
    // Log queue implementation type (REQ-18.8)
    this.logger.log(
      `Adding inference job ${jobId} using ${useRabbitMQ ? 'RabbitMQ' : 'Bull'} implementation`
    );

    // Log queue operation with structured logger (REQ-18.8)
    this.structuredLogger.logQueueOperation(
      'add_job',
      useRabbitMQ ? 'inference.jobs' : 'inference',
      useRabbitMQ ? 'RabbitMQ' : 'Bull',
      {
        job_id: jobId,
        scan_id: data.scanId,
        case_id: data.caseId,
        priority,
        visualization_type: visualizationType,
      },
    );

    if (useRabbitMQ) {
      // RabbitMQ implementation (REQ-3.5)
      if (!this.rabbitMQPublisher) {
        throw new Error('RabbitMQ publisher service is not available');
      }

      // Generate S3 presigned URL with 7200 seconds (2 hours) expiry (REQ-9.1, REQ-12.1)
      let scanUrl = data.scanUrl;
      if (data.s3Key) {
        try {
          scanUrl = await this.s3Adapter.getSignedDownloadUrl(data.s3Key, 7200);
          this.logger.log(`Generated S3 presigned URL for scan ${data.scanId} with 2-hour expiry`);
        } catch (error) {
          this.logger.error(`Failed to generate S3 presigned URL: ${error.message}`);
          throw error;
        }
      }

      // Map priority to MessagePriority enum
      const messagePriority = this.mapPriorityToEnum(priority);

      // Add retryCount and maxRetries to metadata (REQ-8.1, REQ-8.2)
      const jobMetadata: JobMetadata = {
        ...data.metadata,
        visualizationType,
        retryCount: 0,
        maxRetries: 3,
      };

      // Create inference job message
      const message = createInferenceJobMessage({
        jobId,
        scanId: data.scanId,
        caseId: data.caseId,
        modelVersionId: data.modelVersionId,
        callbackUrl: `${process.env.APP_BASE_URL}/api/v1/inference/callback`,
        priority: messagePriority,
        createdBy: data.userId,
        metadata: jobMetadata,
        visualizationType,
        sourceMode: SourceMode.CLOUD,
        scanUrl,
      });

      // Publish message to RabbitMQ with 2-hour expiration (REQ-9.1)
      const result = await this.rabbitMQPublisher.publishInferenceJob(message, {
        priority: messagePriority,
        expiration: 7200000, // 2 hours in milliseconds
      });

      if (!result.success) {
        this.logger.error(`Failed to publish inference job to RabbitMQ: ${result.error}`);
        throw new Error(`Failed to queue inference job: ${result.error}`);
      }

      this.logger.log(
        `Published inference job ${jobId} to RabbitMQ with priority ${priority}, ` +
        `correlationId=${result.correlationId}`
      );

      return {
        jobId,
        status: 'queued',
      };
    } else {
      // Bull implementation (backward compatibility) (REQ-18.4)
      const priorityMap = { urgent: 1, normal: 5, low: 10 };

      const jobData: InferenceJobData = {
        jobId,
        scanId: data.scanId,
        caseId: data.caseId,
        modelVersionId: data.modelVersionId,
        scanUrl: data.scanUrl,
        callbackUrl: `${process.env.APP_BASE_URL}/api/v1/inference/callback`,
        priority,
        visualizationType,
        metadata: {
          ...data.metadata,
          visualizationType,
        },
        createdAt: new Date().toISOString(),
        createdBy: data.userId,
      };

      const job = await this.inferenceQueue.add('process-scan', jobData, {
        jobId,
        priority: priorityMap[priority],
      });

      this.logger.log(`Added inference job ${jobId} to Bull queue with priority ${priority}`);

      return {
        jobId: job.id as string,
        status: 'queued',
      };
    }
  }

  /**
   * Map string priority to MessagePriority enum
   * 
   * @param priority - Priority string value
   * @returns MessagePriority enum value
   */
  private mapPriorityToEnum(priority: 'urgent' | 'normal' | 'low'): MessagePriority {
    switch (priority) {
      case 'urgent':
        return MessagePriority.URGENT;
      case 'normal':
        return MessagePriority.NORMAL;
      case 'low':
        return MessagePriority.LOW;
      default:
        return MessagePriority.NORMAL;
    }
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
