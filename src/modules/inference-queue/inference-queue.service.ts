import { Injectable, Logger, Inject, Optional } from '@nestjs/common';
import Redis from 'ioredis';
import { v4 as uuidv4 } from 'uuid';
import { RabbitMQPublisherService } from '../rabbitmq/services/rabbitmq-publisher.service';
import { S3Adapter } from '../storage/s3.adapter';
import { 
  createInferenceJobMessage, 
  createVisualizationJobMessage,
  MessagePriority, 
  SourceMode,
  JobMetadata,
  ScanInput,
} from '../rabbitmq/schemas/message.schema';
import { StructuredLoggerService } from '../../common/logging';
import { AdminService } from '../admin/admin.service';
import { VisualizationTypeEnum } from '../../common/enums/visualization-type.enum';

export interface InferenceJobData {
  jobId: string;
  scanId: string;
  caseId: string;
  modelVersionId: string;
  modelVersion?: string;
  modelArtifactPath?: string;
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
export class InferenceQueueService {
  private readonly logger = new Logger(InferenceQueueService.name);
  private readonly structuredLogger: StructuredLoggerService;

  constructor(
    @Inject(RabbitMQPublisherService) private rabbitMQPublisher: RabbitMQPublisherService,
    @Optional() @Inject(S3Adapter) private s3Adapter: S3Adapter,
    @Inject('REDIS_CLIENT') private redisClient: Redis,
    private adminService: AdminService,
    structuredLoggerService: StructuredLoggerService,
  ) {
    this.structuredLogger = structuredLoggerService.setComponent('InferenceQueueService');
  }

  async addInferenceJob(data: {
    scanId: string;
    caseId: string;
    modelVersionId: string;
    modelVersion?: string;
    modelArtifactPath?: string;
    scanUrl?: string;
    priority?: 'urgent' | 'normal' | 'low';
    metadata: any;
    userId: string;
    s3Key?: string; // Optional S3 key for regenerating presigned URLs
    sourceMode?: SourceMode;
    scanInput: ScanInput;
    localPath?: string;
    preprocessingBypassed?: boolean;
    preprocessingVersion?: string;
    visualizationType?: VisualizationTypeEnum;
  }): Promise<{ jobId: string; status: string }> {
    const jobId = uuidv4();
    const priority = data.priority || 'normal';
    const { visualization_type: configuredVisualizationType } = await this.adminService.getVisualizationType();
    const visualizationType = data.visualizationType || configuredVisualizationType;

    this.logger.log(`Adding inference job ${jobId} using RabbitMQ implementation`);

    // Log queue operation with structured logger (REQ-18.8)
    this.structuredLogger.logQueueOperation(
      'add_job',
      'inference.jobs',
      'RabbitMQ',
      {
        job_id: jobId,
        scan_id: data.scanId,
        case_id: data.caseId,
        priority,
        visualization_type: visualizationType,
      },
    );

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

    const messagePriority = this.mapPriorityToEnum(priority);
    const sourceMode = data.sourceMode || SourceMode.CLOUD;
    const callbackUrl = this.resolveCallbackUrl();

    const jobMetadata: JobMetadata = {
      ...data.metadata,
      visualizationType,
      preprocessingBypassed: data.preprocessingBypassed || false,
      preprocessingVersion: data.preprocessingVersion,
      retryCount: 0,
      maxRetries: 3,
    };

    const message = createInferenceJobMessage({
      jobId,
      scanId: data.scanId,
      caseId: data.caseId,
      modelVersionId: data.modelVersionId,
      modelVersion: data.modelVersion,
      modelArtifactPath: data.modelArtifactPath,
      callbackUrl,
      priority: messagePriority,
      createdBy: data.userId,
      metadata: jobMetadata,
      visualizationType,
      sourceMode,
      scanInput: data.scanInput,
      scanUrl,
      localPath: data.localPath,
      preprocessingBypassed: data.preprocessingBypassed || false,
      preprocessingVersion: data.preprocessingVersion,
    });

    const result = await this.rabbitMQPublisher.publishInferenceJob(message, {
      priority: messagePriority,
      expiration: 7200000,
    });

    if (!result.success) {
      this.logger.error(`Failed to publish inference job to RabbitMQ: ${result.error}`);
      throw new Error(`Failed to queue inference job: ${result.error}`);
    }

    await this.redisClient.setex(
      `queue:inference:${jobId}`,
      86400,
      JSON.stringify({
        jobId,
        status: 'queued',
        implementation: 'RabbitMQ',
        scanId: data.scanId,
        caseId: data.caseId,
        priority,
        preprocessingBypassed: data.preprocessingBypassed || false,
        createdAt: new Date().toISOString(),
      }),
    );

    this.logger.log(
      `Published inference job ${jobId} to RabbitMQ with priority ${priority}, ` +
      `correlationId=${result.correlationId}`,
    );

    return {
      jobId,
      status: 'queued',
    };
  }

  async addVisualizationJob(data: {
    diagnosisId: string;
    caseId: string;
    visualizationType: VisualizationTypeEnum.HEATMAP | VisualizationTypeEnum.BOUNDING_BOX;
    sourceArtifactPath: string;
    priority?: 'urgent' | 'normal' | 'low';
    userId: string;
    metadata?: JobMetadata;
  }): Promise<{ jobId: string; status: string }> {
    const jobId = uuidv4();
    const priority = data.priority || 'normal';
    const messagePriority = this.mapPriorityToEnum(priority);
    const callbackUrl = this.resolveCallbackUrl();

    this.logger.log(
      `Adding visualization-only job ${jobId} for diagnosis ${data.diagnosisId} using RabbitMQ implementation`,
    );

    this.structuredLogger.logQueueOperation(
      'add_job',
      'inference.jobs',
      'RabbitMQ',
      {
        job_id: jobId,
        case_id: data.caseId,
        diagnosis_id: data.diagnosisId,
        priority,
        job_type: 'visualization',
        visualization_type: data.visualizationType,
      },
    );

    const message = createVisualizationJobMessage({
      jobId,
      caseId: data.caseId,
      diagnosisId: data.diagnosisId,
      callbackUrl,
      priority: messagePriority,
      createdBy: data.userId,
      visualizationType: data.visualizationType,
      sourceArtifactPath: data.sourceArtifactPath,
      metadata: {
        ...(data.metadata || {}),
        retryCount: 0,
        maxRetries: 3,
      },
    });

    const result = await this.rabbitMQPublisher.publishInferenceJob(message, {
      priority: messagePriority,
      expiration: 7200000,
    });

    if (!result.success) {
      this.logger.error(`Failed to publish visualization job to RabbitMQ: ${result.error}`);
      throw new Error(`Failed to queue visualization job: ${result.error}`);
    }

    await this.redisClient.setex(
      `queue:inference:${jobId}`,
      86400,
      JSON.stringify({
        jobId,
        status: 'queued',
        implementation: 'RabbitMQ',
        jobType: 'visualization',
        caseId: data.caseId,
        diagnosisId: data.diagnosisId,
        priority,
        visualizationType: data.visualizationType,
        createdAt: new Date().toISOString(),
      }),
    );

    return {
      jobId,
      status: 'queued',
    };
  }

  private resolveCallbackUrl(): string {
    if (process.env.INFERENCE_CALLBACK_URL) {
      return process.env.INFERENCE_CALLBACK_URL;
    }

    const baseUrl = (process.env.APP_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
    return `${baseUrl}/inference/callback`;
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
    const cachedJob = await this.redisClient.get(`queue:inference:${jobId}`);
    return cachedJob ? JSON.parse(cachedJob) : null;
  }

  async cancelJob(jobId: string): Promise<boolean> {
    const cachedJob = await this.redisClient.get(`queue:inference:${jobId}`);
    if (!cachedJob) return false;

    const job = JSON.parse(cachedJob);
    job.status = 'cancel_requested';
    job.updatedAt = new Date().toISOString();
    await this.redisClient.setex(`queue:inference:${jobId}`, 86400, JSON.stringify(job));
    this.logger.warn(`Marked RabbitMQ inference job ${jobId} as cancel_requested`);
    return false;
  }

  async retryFailedJob(jobId: string): Promise<boolean> {
    this.logger.warn(`Retry for RabbitMQ job ${jobId} must be done by republishing a new inference job`);
    return false;
  }

  async getQueueMetrics(): Promise<any> {
    return {
      implementation: 'RabbitMQ',
      message: 'Use RabbitMQ management/Prometheus metrics for queue depth and DLQ counts.',
    };
  }

  async cleanOldJobs(olderThanDays: number = 7): Promise<void> {
    this.logger.log(`RabbitMQ job cleanup is handled by message TTL/DLQ policies; requested ${olderThanDays} days`);
  }
}
