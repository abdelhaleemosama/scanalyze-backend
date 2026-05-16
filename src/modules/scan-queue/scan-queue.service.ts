import { Injectable, Logger, OnApplicationShutdown, Inject, Optional } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { Queue, Job } from 'bull';
import { v4 as uuidv4 } from 'uuid';
import { RabbitMQPublisherService } from '../rabbitmq/services/rabbitmq-publisher.service';
import { 
  createScanIngestionMessage, 
  MessagePriority 
} from '../rabbitmq/schemas/message.schema';
import { RabbitMQConfigFactory } from '../rabbitmq/rabbitmq.config';
import { AdminService } from '../admin/admin.service';
import { VisualizationTypeEnum } from '../../common/enums/visualization-type.enum';

export interface ScanIngestionJobData {
  jobId: string;
  scanId: string;
  caseId: string;
  patientId: string;
  fileS3Key: string;
  fileS3Bucket: string;
  uploadedBy: string;
  visualizationType: VisualizationTypeEnum;
  metadata: {
    originalFilename: string;
    fileSize: number;
    uploadedAt: string;
    visualizationType: VisualizationTypeEnum;
  };
}

@Injectable()
export class ScanQueueService implements OnApplicationShutdown {
  private readonly logger = new Logger(ScanQueueService.name);

  constructor(
    @InjectQueue('scan-ingestion') private scanQueue: Queue,
    @Optional() @Inject(RabbitMQPublisherService) private rabbitMQPublisher: RabbitMQPublisherService,
    private adminService: AdminService,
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
    const { visualization_type: visualizationType } = await this.adminService.getVisualizationType();

    // Check if RabbitMQ is enabled via feature flag (REQ-1.1, REQ-18.3, REQ-18.4, REQ-18.5)
    const useRabbitMQ = RabbitMQConfigFactory.isEnabled();
    
    // Log queue implementation type (REQ-18.8)
    this.logger.log(
      `Adding scan ingestion job ${jobId} using ${useRabbitMQ ? 'RabbitMQ' : 'Bull'} implementation`
    );

    if (useRabbitMQ) {
      // RabbitMQ implementation (REQ-3.6, REQ-22.1)
      if (!this.rabbitMQPublisher) {
        throw new Error('RabbitMQ publisher service is not available');
      }

      // Calculate file count (assuming 1 file for now, can be extended)
      const fileCount = 1;

      // Create scan ingestion message (REQ-22.2)
      const message = createScanIngestionMessage({
        scanId: data.scanId,
        uploadedBy: data.userId,
        fileSize: data.fileSize,
        fileCount,
        priority: MessagePriority.NORMAL, // REQ-22.3: Set priority to normal
        metadata: {
          caseId: data.caseId,
          patientId: data.patientId,
          fileS3Key: data.fileS3Key,
          fileS3Bucket: data.fileS3Bucket,
          originalFilename: data.originalFilename,
          visualizationType,
        },
        visualizationType,
      });

      // Publish message to RabbitMQ with 10-minute TTL (REQ-22.4)
      const result = await this.rabbitMQPublisher.publishScanIngestionJob(message, {
        priority: MessagePriority.NORMAL,
        expiration: 600000, // 10 minutes in milliseconds (REQ-22.4)
      });

      if (!result.success) {
        this.logger.error(`Failed to publish scan ingestion job to RabbitMQ: ${result.error}`);
        throw new Error(`Failed to queue scan ingestion job: ${result.error}`);
      }

      this.logger.log(
        `Published scan ingestion job for scan ${data.scanId} to RabbitMQ, ` +
        `correlationId=${result.correlationId}`
      );

      return {
        jobId: data.scanId, // Use scanId as jobId for scan ingestion
        status: 'queued',
      };
    } else {
      // Bull implementation (backward compatibility) (REQ-18.4)
      const jobData: ScanIngestionJobData = {
        jobId,
        scanId: data.scanId,
        caseId: data.caseId,
        patientId: data.patientId,
        fileS3Key: data.fileS3Key,
        fileS3Bucket: data.fileS3Bucket,
        uploadedBy: data.userId,
        visualizationType,
        metadata: {
          originalFilename: data.originalFilename,
          fileSize: data.fileSize,
          uploadedAt: new Date().toISOString(),
          visualizationType,
        },
      };

      const job = await this.scanQueue.add('process-scan', jobData, {
        jobId,
      });

      this.logger.log(`Added scan ingestion job ${jobId} for scan ${data.scanId} to Bull queue`);

      return {
        jobId: job.id as string,
        status: 'queued',
      };
    }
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
