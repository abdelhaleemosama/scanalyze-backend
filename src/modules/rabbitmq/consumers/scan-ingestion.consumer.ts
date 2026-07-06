/**
 * Scan Ingestion Consumer
 * 
 * This consumer subscribes to the scan-ingestion.jobs queue and processes
 * uploaded DICOM scans by validating files, extracting metadata, and generating thumbnails.
 * 
 * Requirements:
 * - REQ-22.1: Scan ingestion queue migration
 * - REQ-22.5: Create ScanIngestionConsumer that consumes from Queue "scan-ingestion.jobs"
 * - REQ-22.6: Process DICOM files and extract metadata
 * - REQ-22.7: Acknowledge messages after successful processing
 * - REQ-22.8: Requeue messages on transient errors (S3 timeout)
 * - REQ-22.9: Reject messages to DLQ on permanent errors (invalid DICOM format)
 * - REQ-7.1: Manual acknowledgement
 * - REQ-3.1: DLQ routing for failed scans
 */

import { Injectable, Logger } from '@nestjs/common';
import { Nack } from '@golevelup/nestjs-rabbitmq';
import { ConsumeMessage } from 'amqplib';
import { RABBITMQ_CONFIG } from '../rabbitmq.config';
import {
  MessageSchemaParser,
  ScanIngestionMessage,
} from '../schemas/message.schema';
import { DicomProcessorService } from '../../scan-queue/dicom-processor.service';
import { StructuredLoggerService } from '../../../common/logging';

/**
 * Error classification for retry logic
 */
enum ErrorType {
  TRANSIENT = 'transient', // Temporary errors that should be retried
  PERMANENT = 'permanent', // Permanent errors that should go to DLQ
}

/**
 * Error classification result
 */
interface ErrorClassification {
  type: ErrorType;
  reason: string;
}

@Injectable()
export class ScanIngestionConsumer {
  private readonly logger = new Logger(ScanIngestionConsumer.name);
  private readonly structuredLogger: StructuredLoggerService;

  constructor(
    private readonly dicomProcessor: DicomProcessorService,
    structuredLoggerService: StructuredLoggerService,
    // TODO: Inject actual services when available
    // private readonly storageService: StorageService,
    // private readonly scansService: ScansService,
  ) {
    this.structuredLogger = structuredLoggerService.setComponent('ScanIngestionConsumer');
  }

  /**
   * Subscribe to scan-ingestion.jobs queue
   * 
   * Requirements:
   * - REQ-22.5: Consume from Queue "scan-ingestion.jobs"
   * - REQ-7.1: Manual acknowledgement (allowNonJsonMessages: false ensures JSON parsing)
   * - Prefetch=1 is configured at module level in rabbitmq.config.ts
   */
  // Subscription intentionally disabled: ClinicScanIngestionConsumer owns scan-ingestion.jobs.
  async handleScanIngestion(
    message: ScanIngestionMessage,
    amqpMsg: ConsumeMessage,
  ): Promise<void> {
    console.log('=========================================');
    console.log('LEGACY SCAN INGESTION CONSUMER TRIGGERED');
    console.log('MESSAGE:', JSON.stringify(message, null, 2));
    console.log('=========================================');

    const metadata = (message.metadata || {}) as Record<string, unknown>;
    if (metadata.sourceMode === 'cached_results') {
      this.logger.warn(
        `[${message.correlationId || message.scanId || 'unknown'}] cached_results message reached legacy ScanIngestionConsumer; requeueing so ClinicScanIngestionConsumer can handle it`,
      );
      throw new Error('cached_results messages must be handled by ClinicScanIngestionConsumer');
    }

    const { scanId, uploadedBy, fileSize, fileCount } = message;
    const correlationId = message.correlationId || scanId;

    this.logger.log(
      `[${correlationId}] Received scan ingestion job for scan ${scanId}, ` +
        `uploadedBy=${uploadedBy}, fileSize=${fileSize}, fileCount=${fileCount}`,
    );

    // Log message consume event with structured logger
    this.structuredLogger.logMessageConsume(
      RABBITMQ_CONFIG.SCAN_INGESTION_QUEUE,
      scanId,
      correlationId,
      {
        uploaded_by: uploadedBy,
        file_size: fileSize,
        file_count: fileCount,
      },
    );

    try {
      // Validate message schema
      await this.validateMessage(message, correlationId);

      // Process the scan
      await this.processScan(message, correlationId);

      // REQ-22.7: Acknowledge message after successful processing
      this.logger.log(
        `[${correlationId}] Successfully processed scan ${scanId}, acknowledging message`,
      );

      // Log message acknowledgment with structured logger
      this.structuredLogger.logMessageAck(
        RABBITMQ_CONFIG.SCAN_INGESTION_QUEUE,
        scanId,
        correlationId,
      );

      // Message is automatically acknowledged when handler completes successfully
    } catch (error) {
      // Classify error and determine retry strategy
      const classification = this.classifyError(error as Error);

      this.logger.error(
        `[${correlationId}] Failed to process scan ${scanId}: ${(error as Error).message}, ` +
          `errorType=${classification.type}, reason=${classification.reason}`,
      );

      // Handle error based on classification
      await this.handleError(
        error as Error,
        classification,
        message,
        amqpMsg,
        correlationId,
      );
    }
  }

  /**
   * Validate message schema
   * 
   * @param message - The scan ingestion message
   * @param correlationId - Correlation ID for logging
   * @throws Error if message is invalid
   */
  private async validateMessage(
    message: ScanIngestionMessage,
    correlationId: string,
  ): Promise<void> {
    try {
      // Validate using MessageSchemaParser
      const validationResult =
        await MessageSchemaParser.validateScanIngestionMessage(message);

      if (!validationResult.valid) {
        const errorMessages = validationResult.errors
          .map((err) => `${err.field}: ${err.message}`)
          .join('; ');
        throw new Error(`Message validation failed: ${errorMessages}`);
      }

      this.logger.debug(
        `[${correlationId}] Message schema validation passed for scan ${message.scanId}`,
      );
    } catch (error) {
      this.logger.error(
        `[${correlationId}] Message schema validation failed: ${(error as Error).message}`,
      );
      throw error;
    }
  }

  /**
   * Process scan ingestion job
   * 
   * Requirements:
   * - REQ-22.6: Process DICOM files and extract metadata
   * 
   * @param message - The scan ingestion message
   * @param correlationId - Correlation ID for logging
   */
  private async processScan(
    message: ScanIngestionMessage,
    correlationId: string,
  ): Promise<void> {
    const { scanId, metadata } = message;

    this.logger.log(
      `[${correlationId}] Starting scan processing for scan ${scanId}`,
    );

    try {
      // Extract S3 information from metadata
      const fileS3Key = metadata?.fileS3Key as string;
      const fileS3Bucket = metadata?.fileS3Bucket as string;

      if (!fileS3Key || !fileS3Bucket) {
        throw new Error(
          'Missing required S3 information in metadata (fileS3Key, fileS3Bucket)',
        );
      }

      // Update scan status to processing
      this.logger.log(
        `[${correlationId}] Updating scan ${scanId} status to processing`,
      );
      // TODO: await this.scansService.updateStatus(scanId, 'processing');

      // Download DICOM from S3
      this.logger.log(
        `[${correlationId}] Downloading DICOM from S3: ${fileS3Bucket}/${fileS3Key}`,
      );
      // TODO: const dicomBuffer = await this.storageService.downloadFile(fileS3Key, fileS3Bucket);

      // Mock buffer for demonstration - replace with actual S3 download
      const dicomBuffer = Buffer.from('mock-dicom-data');

      // Validate DICOM format
      this.logger.log(
        `[${correlationId}] Validating DICOM format for scan ${scanId}`,
      );
      const isValid = await this.dicomProcessor.validateDicom(dicomBuffer);

      if (!isValid) {
        // REQ-22.9: Invalid DICOM format is a permanent error
        throw new Error('Invalid DICOM format - file does not meet CT scan requirements');
      }

      // Extract metadata
      this.logger.log(
        `[${correlationId}] Extracting DICOM metadata for scan ${scanId}`,
      );
      const dicomMetadata =
        await this.dicomProcessor.extractMetadata(dicomBuffer);

      // Generate thumbnail
      this.logger.log(
        `[${correlationId}] Generating thumbnail for scan ${scanId}`,
      );
      const thumbnail =
        await this.dicomProcessor.generateThumbnail(dicomBuffer);

      // Upload thumbnail to S3
      const thumbnailKey = `scans/thumbnails/${scanId}.jpg`;
      this.logger.log(
        `[${correlationId}] Uploading thumbnail to S3: ${thumbnailKey}`,
      );
      // TODO: await this.storageService.uploadFile(thumbnailKey, thumbnail, 'image/jpeg');

      // Update scan record with metadata
      this.logger.log(
        `[${correlationId}] Updating scan ${scanId} with extracted metadata`,
      );
      // TODO: await this.scansService.update(scanId, {
      //   status: 'ready',
      //   metadata: dicomMetadata,
      //   thumbnail_path: thumbnailKey,
      //   processed_at: new Date(),
      // });

      this.logger.log(
        `[${correlationId}] Successfully completed scan processing for scan ${scanId}`,
      );
    } catch (error) {
      this.logger.error(
        `[${correlationId}] Scan processing failed for scan ${scanId}: ${(error as Error).message}`,
      );
      throw error;
    }
  }

  /**
   * Classify error as transient or permanent
   * 
   * Requirements:
   * - REQ-22.8: Requeue messages on transient errors (S3 timeout)
   * - REQ-22.9: Reject messages to DLQ on permanent errors (invalid DICOM format)
   * 
   * @param error - The error to classify
   * @returns Error classification
   */
  private classifyError(error: Error): ErrorClassification {
    const errorMessage = error.message.toLowerCase();

    // Permanent errors - should go to DLQ
    const permanentErrorPatterns = [
      'invalid dicom format',
      'message validation failed',
      'missing required s3 information',
      'no pixel data found',
      'invalid modality',
      'missing required dicom tag',
    ];

    for (const pattern of permanentErrorPatterns) {
      if (errorMessage.includes(pattern)) {
        return {
          type: ErrorType.PERMANENT,
          reason: `Permanent error: ${pattern}`,
        };
      }
    }

    // Transient errors - should be retried
    const transientErrorPatterns = [
      'timeout',
      'econnrefused',
      'enotfound',
      'network',
      's3 unavailable',
      'connection',
      'temporarily unavailable',
    ];

    for (const pattern of transientErrorPatterns) {
      if (errorMessage.includes(pattern)) {
        return {
          type: ErrorType.TRANSIENT,
          reason: `Transient error: ${pattern}`,
        };
      }
    }

    // Default to transient for unknown errors (safer to retry)
    return {
      type: ErrorType.TRANSIENT,
      reason: 'Unknown error - defaulting to transient',
    };
  }

  /**
   * Handle error based on classification
   * 
   * Requirements:
   * - REQ-22.8: Requeue messages on transient errors
   * - REQ-22.9: Reject messages to DLQ on permanent errors
   * - REQ-3.1: DLQ routing for failed scans
   * 
   * @param error - The error that occurred
   * @param classification - Error classification
   * @param message - The scan ingestion message
   * @param amqpMsg - The AMQP message
   * @param correlationId - Correlation ID for logging
   */
  private async handleError(
    error: Error,
    classification: ErrorClassification,
    message: ScanIngestionMessage,
    amqpMsg: ConsumeMessage,
    correlationId: string,
  ): Promise<void> {
    if (classification.type === ErrorType.TRANSIENT) {
      // REQ-22.8: Requeue message for transient errors
      this.logger.warn(
        `[${correlationId}] Transient error detected, requeuing message for scan ${message.scanId}. ` +
          `Reason: ${classification.reason}`,
      );

      // Log NACK with requeue using structured logger
      this.structuredLogger.logMessageNack(
        RABBITMQ_CONFIG.SCAN_INGESTION_QUEUE,
        message.scanId,
        correlationId,
        true,
        classification.reason,
      );

      // Throw Nack to requeue the message
      // The @golevelup/nestjs-rabbitmq library will handle the requeue
      throw new Nack(true); // requeue=true
    } else {
      // REQ-22.9: Reject message to DLQ for permanent errors
      this.logger.error(
        `[${correlationId}] Permanent error detected, routing to DLQ for scan ${message.scanId}. ` +
          `Reason: ${classification.reason}`,
      );

      // Log NACK without requeue using structured logger
      this.structuredLogger.logMessageNack(
        RABBITMQ_CONFIG.SCAN_INGESTION_QUEUE,
        message.scanId,
        correlationId,
        false,
        classification.reason,
      );

      // Update scan status to failed
      // TODO: await this.scansService.updateStatus(message.scanId, 'failed');

      // Throw Nack without requeue to send to DLQ
      throw new Nack(false); // requeue=false, will route to DLQ
    }
  }
}
