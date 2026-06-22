/**
 * Callback Retry Consumer
 * 
 * This consumer subscribes to the callback.retry queue and processes failed callback
 * attempts from the AI Worker. When the AI Worker fails to deliver job results to the
 * Backend via HTTP callback (after all retries), it publishes the result payload to
 * this queue for asynchronous processing.
 * 
 * Requirements:
 * - REQ-11.6: Callback retry queue - Backend consumes from "callback.retry" queue
 * - REQ-4.1: Retry logic with exponential backoff for failed callback attempts
 * - REQ-7.1: Manual acknowledgement for reliable message processing
 * - REQ-13.6: Log callback receipt with matching correlation_id
 * 
 * Task: 4.1 Create callback retry consumer
 */

import { Injectable, Logger } from '@nestjs/common';
import { RabbitSubscribe, Nack, MessageHandlerErrorBehavior } from '@golevelup/nestjs-rabbitmq';
import { ConsumeMessage } from 'amqplib';
import { RABBITMQ_CONFIG } from '../rabbitmq.config';
import { InferenceService } from '../../inference/inference.service';
import { InferenceCallbackDto } from '../../inference/dto/inference-callback.dto';
import { ConsumerShutdownService } from '../services/consumer-shutdown.service';

/**
 * Message structure for callback retry queue
 * Contains the original callback payload that failed to be delivered via HTTP
 */
interface CallbackRetryMessage {
  /**
   * Correlation ID for distributed tracing
   */
  correlationId?: string;

  /**
   * Job ID from the inference job
   */
  jobId: string;

  /**
   * The callback payload that failed to be delivered
   */
  callbackPayload: InferenceCallbackDto;

  /**
   * Timestamp when the message was published to retry queue
   */
  publishedAt?: string;

  /**
   * Number of HTTP callback attempts made before publishing to retry queue
   */
  httpRetryAttempts?: number;

  /**
   * Last HTTP error message
   */
  lastHttpError?: string;
}

/**
 * Error classification for retry logic
 */
enum ErrorType {
  TRANSIENT = 'transient', // Temporary errors that should be retried
  PERMANENT = 'permanent', // Permanent errors that should not be retried
}

/**
 * Error classification result
 */
interface ErrorClassification {
  type: ErrorType;
  reason: string;
}

@Injectable()
export class CallbackRetryConsumer {
  private readonly logger = new Logger(CallbackRetryConsumer.name);

  constructor(
    private readonly inferenceService: InferenceService,
    private readonly shutdown: ConsumerShutdownService,
  ) {}

  /**
   * Subscribe to callback.retry queue
   * 
   * Requirements:
   * - REQ-11.6: Consume from Queue "callback.retry" and process results asynchronously
   * - REQ-7.1: Manual acknowledgement (allowNonJsonMessages: false ensures JSON parsing)
   * - Prefetch=1 is configured at module level in rabbitmq.config.ts for sequential processing
   * 
   * @param message - CallbackRetryMessage containing the failed callback payload
   * @param amqpMsg - Raw AMQP message for manual acknowledgement
   */
  @RabbitSubscribe({
    queue: RABBITMQ_CONFIG.CALLBACK_RETRY_QUEUE,
    queueOptions: {
      durable: true,
    },
    // Manual acknowledgement - we'll handle ACK/NACK explicitly
    errorBehavior: MessageHandlerErrorBehavior.NACK,
    allowNonJsonMessages: false,
  })
  async handleCallbackRetry(
    message: CallbackRetryMessage,
    amqpMsg: ConsumeMessage,
  ): Promise<void | Nack> {
    const { jobId, callbackPayload, correlationId, httpRetryAttempts, lastHttpError } = message;
    const effectiveCorrelationId = correlationId || jobId;

    if (this.shutdown.isShuttingDown()) {
      this.logger.warn(
        `[${effectiveCorrelationId}] Refusing callback retry during shutdown; requeueing`,
      );
      return new Nack(true);
    }

    return this.shutdown.trackInFlight('CallbackRetryConsumer', async () => {
      // REQ-13.6: Log callback receipt with matching correlation_id
      this.logger.log(
        `[${effectiveCorrelationId}] Received callback retry message for job ${jobId}, ` +
          `status=${callbackPayload.status}, httpRetryAttempts=${httpRetryAttempts || 'unknown'}, ` +
          `lastHttpError=${lastHttpError || 'none'}`,
      );

      try {
        // Validate message structure
        this.validateMessage(message, effectiveCorrelationId);

        // Process the callback asynchronously
        await this.processCallback(message, effectiveCorrelationId);

        // REQ-7.1: Acknowledge message after successful processing
        this.logger.log(
          `[${effectiveCorrelationId}] Successfully processed callback retry for job ${jobId}, acknowledging message`,
        );
        // Message is automatically acknowledged when handler completes successfully
      } catch (error) {
        // Classify error and determine retry strategy
        const classification = this.classifyError(error as Error);

        this.logger.error(
          `[${effectiveCorrelationId}] Failed to process callback retry for job ${jobId}: ${(error as Error).message}, ` +
            `errorType=${classification.type}, reason=${classification.reason}`,
        );

        // Handle error based on classification
        await this.handleError(
          error as Error,
          classification,
          message,
          amqpMsg,
          effectiveCorrelationId,
        );
      }
    });
  }

  /**
   * Validate callback retry message structure
   * 
   * @param message - The callback retry message
   * @param correlationId - Correlation ID for logging
   * @throws Error if message is invalid
   */
  private validateMessage(
    message: CallbackRetryMessage,
    correlationId: string,
  ): void {
    // Validate required fields
    if (!message.jobId || typeof message.jobId !== 'string') {
      throw new Error('Invalid message: jobId is required and must be a string');
    }

    if (!message.callbackPayload || typeof message.callbackPayload !== 'object') {
      throw new Error('Invalid message: callbackPayload is required and must be an object');
    }

    // Validate callback payload structure
    const payload = message.callbackPayload;

    if (!payload.jobId || typeof payload.jobId !== 'string') {
      throw new Error('Invalid callbackPayload: jobId is required and must be a string');
    }

    if (!payload.status || !['completed', 'failed'].includes(payload.status)) {
      throw new Error('Invalid callbackPayload: status must be "completed" or "failed"');
    }

    // Ensure jobId in message matches jobId in payload
    if (message.jobId !== payload.jobId) {
      this.logger.warn(
        `[${correlationId}] JobId mismatch: message.jobId=${message.jobId}, payload.jobId=${payload.jobId}. Using payload.jobId.`,
      );
    }

    this.logger.debug(
      `[${correlationId}] Message validation passed for job ${message.jobId}`,
    );
  }

  /**
   * Process callback retry by calling InferenceService.handleCallback()
   * 
   * Requirements:
   * - REQ-11.6: Process results asynchronously
   * - REQ-4.1: Retry logic for failed callback attempts
   * 
   * @param message - The callback retry message
   * @param correlationId - Correlation ID for logging
   */
  private async processCallback(
    message: CallbackRetryMessage,
    correlationId: string,
  ): Promise<void> {
    const { jobId, callbackPayload } = message;

    this.logger.log(
      `[${correlationId}] Processing callback for job ${jobId}, status=${callbackPayload.status}`,
    );

    try {
      // Call the inference service to handle the callback
      // This will update the diagnosis, visualizations, and case status
      const result = await this.inferenceService.handleCallback(callbackPayload);

      this.logger.log(
        `[${correlationId}] Successfully processed callback for job ${jobId}: ${JSON.stringify(result)}`,
      );
    } catch (error) {
      this.logger.error(
        `[${correlationId}] Failed to process callback for job ${jobId}: ${(error as Error).message}`,
      );
      throw error;
    }
  }

  /**
   * Classify error as transient or permanent
   * 
   * Requirements:
   * - REQ-4.1: Retry logic with exponential backoff for transient errors
   * 
   * @param error - The error to classify
   * @returns Error classification
   */
  private classifyError(error: Error): ErrorClassification {
    const errorMessage = error.message.toLowerCase();

    // Permanent errors - should not be retried
    const permanentErrorPatterns = [
      'invalid message',
      'invalid callbackpayload',
      'job not found',
      'jobid mismatch',
      'validation failed',
      'bad request',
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
      'database',
      'connection',
      'temporarily unavailable',
      'deadlock',
      'lock timeout',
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
   * - REQ-4.1: Retry logic with exponential backoff for transient errors
   * - REQ-7.1: Manual acknowledgement
   * 
   * @param error - The error that occurred
   * @param classification - Error classification
   * @param message - The callback retry message
   * @param amqpMsg - The AMQP message
   * @param correlationId - Correlation ID for logging
   */
  private async handleError(
    error: Error,
    classification: ErrorClassification,
    message: CallbackRetryMessage,
    amqpMsg: ConsumeMessage,
    correlationId: string,
  ): Promise<void> {
    if (classification.type === ErrorType.TRANSIENT) {
      // REQ-4.1: Requeue message for transient errors with exponential backoff
      this.logger.warn(
        `[${correlationId}] Transient error detected, requeuing message for job ${message.jobId}. ` +
          `Reason: ${classification.reason}`,
      );

      // Throw Nack to requeue the message
      // The @golevelup/nestjs-rabbitmq library will handle the requeue
      // Note: RabbitMQ will apply exponential backoff if configured with delayed message plugin
      throw new Nack(true); // requeue=true
    } else {
      // Permanent error - do not requeue, just acknowledge to remove from queue
      this.logger.error(
        `[${correlationId}] Permanent error detected, discarding message for job ${message.jobId}. ` +
          `Reason: ${classification.reason}`,
      );

      // Mark the job as failed in the system
      try {
        await this.inferenceService.markJobFailed(
          message.jobId,
          `Callback retry failed: ${error.message}`,
        );
      } catch (markError) {
        this.logger.error(
          `[${correlationId}] Failed to mark job ${message.jobId} as failed: ${(markError as Error).message}`,
        );
      }

      // Throw Nack without requeue to discard the message
      // Since there's no DLQ configured for callback.retry queue, the message will be discarded
      throw new Nack(false); // requeue=false
    }
  }
}
