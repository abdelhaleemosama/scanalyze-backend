import { Injectable, Logger, Inject } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { RabbitMQPublisherService } from '../rabbitmq/services/rabbitmq-publisher.service';
import { 
  createScanIngestionMessage, 
  MessagePriority,
  ScanFileSourceType,
} from '../rabbitmq/schemas/message.schema';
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
export class ScanQueueService {
  private readonly logger = new Logger(ScanQueueService.name);

  constructor(
    @Inject(RabbitMQPublisherService) private rabbitMQPublisher: RabbitMQPublisherService,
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
    patient?: {
      clinicId: string;
      name: string;
      dateOfBirth: string;
      gender: string;
    };
    preprocessingRequired?: boolean;
    alreadyPreprocessed?: boolean;
    artifactLocation?: string;
  }): Promise<{ jobId: string; status: string }> {
    const jobId = uuidv4();
    const { visualization_type: visualizationType } = await this.adminService.getVisualizationType();

    const fileCount = 1;
    const alreadyPreprocessed = data.alreadyPreprocessed || false;
    const message = createScanIngestionMessage({
      scanId: data.scanId,
      uploadedBy: data.userId,
      fileSize: data.fileSize,
      fileCount,
      priority: MessagePriority.NORMAL,
      caseId: data.caseId,
      patient: data.patient || {
        clinicId: data.patientId,
        name: 'Unknown patient',
        dateOfBirth: '1900-01-01',
        gender: 'unknown',
      },
      fileSource: {
        type: alreadyPreprocessed ? ScanFileSourceType.PREPROCESSED : ScanFileSourceType.S3,
        uri: data.artifactLocation || data.fileS3Key,
        bucket: data.fileS3Bucket,
      },
      preprocessing: {
        required: data.preprocessingRequired ?? !alreadyPreprocessed,
        alreadyPreprocessed,
        artifactLocation: data.artifactLocation,
      },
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

    const result = await this.rabbitMQPublisher.publishScanIngestionJob(message, {
      priority: MessagePriority.NORMAL,
      expiration: 600000,
    });

    if (!result.success) {
      this.logger.error(`Failed to publish scan ingestion job to RabbitMQ: ${result.error}`);
      throw new Error(`Failed to queue scan ingestion job: ${result.error}`);
    }

    this.logger.log(
      `Published scan ingestion job ${jobId} for scan ${data.scanId} to RabbitMQ, ` +
      `correlationId=${result.correlationId}`,
    );

    return {
      jobId: data.scanId,
      status: 'queued',
    };
  }

  async getJobStatus(jobId: string): Promise<any> {
    return {
      jobId,
      status: 'queued-or-processed-by-rabbitmq',
      implementation: 'RabbitMQ',
    };
  }

  async getQueueMetrics(): Promise<any> {
    return {
      implementation: 'RabbitMQ',
      message: 'Use RabbitMQ management/Prometheus metrics for queue depth and DLQ counts.',
    };
  }
}
