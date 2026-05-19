/**
 * RabbitMQ Publisher Service
 * 
 * This service handles publishing messages to RabbitMQ exchanges with proper
 * message properties, retry logic, and publisher confirmations.
 * 
 * Requirements:
 * - REQ-2.3: Message Publishing
 * - REQ-4.1: Retry Logic
 * - REQ-5.1: Message Validation
 * - REQ-6: Message Persistence and Durability
 * - REQ-13: Observability and Log Correlation
 */

import { Injectable, Logger } from '@nestjs/common';
import { AmqpConnection } from '@golevelup/nestjs-rabbitmq';
import { v4 as uuidv4 } from 'uuid';
import {
  InferenceJobMessage,
  VisualizationJobMessage,
  ScanIngestionMessage,
  MessageSchemaParser,
  MessagePriority,
} from '../schemas/message.schema';
import { RABBITMQ_CONFIG, RabbitMQConfigFactory } from '../rabbitmq.config';
import { StructuredLoggerService } from '../../../common/logging';
import { PrometheusMetricsService } from './prometheus-metrics.service';

/**
 * Options for publishing messages
 */
export interface PublishOptions {
  /**
   * Message priority (urgent, normal, low)
   */
  priority?: MessagePriority;

  /**
   * Correlation ID for distributed tracing
   */
  correlationId?: string;

  /**
   * Message expiration time in milliseconds
   */
  expiration?: number;

  /**
   * Maximum number of retry attempts
   */
  maxRetries?: number;
}

/**
 * Result of a publish operation
 */
export interface PublishResult {
  /**
   * Whether the publish was successful
   */
  success: boolean;

  /**
   * Message ID assigned to the published message
   */
  messageId?: string;

  /**
   * Correlation ID used for the message
   */
  correlationId?: string;

  /**
   * Error message if publish failed
   */
  error?: string;

  /**
   * Number of retry attempts made
   */
  retryAttempts?: number;
}

@Injectable()
export class RabbitMQPublisherService {
  private readonly logger = new Logger(RabbitMQPublisherService.name);
  private readonly structuredLogger: StructuredLoggerService;
  private readonly circuitBreaker = RabbitMQConfigFactory.getCircuitBreaker();

  constructor(
    private readonly amqpConnection: AmqpConnection,
    structuredLoggerService: StructuredLoggerService,
    private readonly metricsService: PrometheusMetricsService,
  ) {
    this.structuredLogger = structuredLoggerService.setComponent('RabbitMQPublisher');
  }

  /**
   * Publish an inference job message to the inference exchange
   * 
   * Requirements:
   * - REQ-3.5: Replace InferenceQueueService.addJob() to publish to "scanalyze.inference"
   * - REQ-6.1-6.6: Set message properties (persistent, content_type, message_id, timestamp, app_id, priority)
   * - REQ-6.9: Wait for publisher confirmation
   * - REQ-6.10: Retry up to 3 times with exponential backoff
   * - REQ-13.1-13.2: Generate and include correlation ID
   * 
   * @param message - InferenceJobMessage to publish
   * @param options - Publishing options
   * @returns PublishResult with success status and metadata
   */
  async publishInferenceJob(
    message: InferenceJobMessage | VisualizationJobMessage,
    options?: PublishOptions,
  ): Promise<PublishResult> {
    // Check circuit breaker before attempting to publish
    if (!this.circuitBreaker.allowRequest()) {
      const error = 'Circuit breaker is OPEN - RabbitMQ is unavailable';
      this.logger.error(error);
      this.structuredLogger.error(error, undefined, {
        event_type: 'circuit_breaker_blocked',
        exchange: RABBITMQ_CONFIG.INFERENCE_EXCHANGE,
        routing_key: RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE,
      });
      return {
        success: false,
        error,
      };
    }

    // Validate message schema before publishing (REQ-5.1)
    try {
      const validationResult = await MessageSchemaParser.validateInferenceJobMessage(message);
      if (!validationResult.valid) {
        const errorMessages = validationResult.errors
          .map(err => `${err.field}: ${err.message}`)
          .join('; ');
        this.logger.error(`Message validation failed: ${errorMessages}`);
        return {
          success: false,
          error: `Message validation failed: ${errorMessages}`,
        };
      }
    } catch (error) {
      this.logger.error(`Message validation error: ${error.message}`);
      return {
        success: false,
        error: `Message validation error: ${error.message}`,
      };
    }

    // Generate correlation ID if not provided (REQ-13.1)
    const correlationId = options?.correlationId || message.correlationId || uuidv4();

    // Map priority to numeric value (REQ-6.6)
    const priorityValue = this.mapPriorityToValue(message.priority);

    // Prepare message properties (REQ-6.1-6.6)
    const messageProperties = {
      persistent: true, // delivery_mode=2 (REQ-6.1)
      contentType: 'application/json', // REQ-6.2
      messageId: message.jobId, // REQ-6.3
      timestamp: Date.now(), // Unix epoch milliseconds (REQ-6.4)
      appId: 'scanalyze-backend', // REQ-6.5
      priority: priorityValue, // REQ-6.6
      correlationId, // REQ-13.2
      expiration: options?.expiration?.toString(), // Optional message expiration
    };

    // Add correlation ID to message if not already present
    const messageWithCorrelation = {
      ...message,
      correlationId,
    };

    // Publish with retry logic (REQ-6.10)
    const maxRetries = options?.maxRetries ?? 3;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      // Start timing the publish operation (REQ-14.3)
      const endTimer = this.metricsService.startPublishTimer(
        RABBITMQ_CONFIG.INFERENCE_EXCHANGE,
        RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE,
      );

      try {
        // Log publish attempt
        this.logger.log(
          `Publishing inference job message (attempt ${attempt + 1}/${maxRetries + 1}): ` +
          `jobId=${message.jobId}, correlationId=${correlationId}, priority=${message.priority}`,
        );

        this.structuredLogger.logQueueOperation(
          'publish',
          RABBITMQ_CONFIG.INFERENCE_QUEUE,
          'RabbitMQ',
          {
            job_id: message.jobId,
            correlation_id: correlationId,
            priority: message.priority,
            attempt: attempt + 1,
            max_attempts: maxRetries + 1,
          },
        );

        // Publish message to exchange with routing key (REQ-3.5)
        await this.amqpConnection.publish(
          RABBITMQ_CONFIG.INFERENCE_EXCHANGE,
          RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE,
          messageWithCorrelation,
          messageProperties,
        );

        // Stop timer and record success
        endTimer();

        // Record success in circuit breaker
        this.circuitBreaker.recordSuccess();

        // Record successful publish in metrics (REQ-14.2)
        this.metricsService.recordMessagePublished(
          RABBITMQ_CONFIG.INFERENCE_EXCHANGE,
          RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE,
          'success',
        );

        // Log successful publish
        this.logger.log(
          `Successfully published inference job message: ` +
          `jobId=${message.jobId}, correlationId=${correlationId}`,
        );

        this.structuredLogger.logMessagePublish(
          RABBITMQ_CONFIG.INFERENCE_EXCHANGE,
          RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE,
          message.jobId,
          correlationId,
          {
            priority: message.priority,
            attempt: attempt + 1,
          },
        );

        return {
          success: true,
          messageId: message.jobId,
          correlationId,
          retryAttempts: attempt,
        };
      } catch (error) {
        // Stop timer
        endTimer();

        lastError = error;
        
        // Record failure in circuit breaker
        this.circuitBreaker.recordFailure(error);

        // Record failed publish in metrics (REQ-14.2)
        this.metricsService.recordMessagePublished(
          RABBITMQ_CONFIG.INFERENCE_EXCHANGE,
          RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE,
          'failure',
        );

        // Log error
        this.logger.error(
          `Failed to publish inference job message (attempt ${attempt + 1}/${maxRetries + 1}): ` +
          `jobId=${message.jobId}, error=${error.message}`,
        );

        // If not the last attempt, wait with exponential backoff
        if (attempt < maxRetries) {
          const delay = RabbitMQConfigFactory.calculateBackoffDelay(attempt);
          this.logger.log(`Retrying in ${delay}ms...`);
          await this.sleep(delay);
        }
      }
    }

    // All retries exhausted
    const errorMessage = `Failed to publish inference job message after ${maxRetries + 1} attempts: ${lastError?.message}`;
    this.logger.error(errorMessage);

    return {
      success: false,
      error: errorMessage,
      retryAttempts: maxRetries,
    };
  }

  /**
   * Publish a scan ingestion job message to the scan ingestion exchange
   * 
   * Requirements:
   * - REQ-3.6: Replace ScanQueueService.addJob() to publish to "scanalyze.scan-ingestion"
   * - REQ-22.1: Publish to "scanalyze.scan-ingestion" with routing key "job.scan"
   * - REQ-6.1-6.6: Set message properties
   * - REQ-6.9: Wait for publisher confirmation
   * - REQ-6.10: Retry up to 3 times with exponential backoff
   * 
   * @param message - ScanIngestionMessage to publish
   * @param options - Publishing options
   * @returns PublishResult with success status and metadata
   */
  async publishScanIngestionJob(
    message: ScanIngestionMessage,
    options?: PublishOptions,
  ): Promise<PublishResult> {
    // Check circuit breaker before attempting to publish
    if (!this.circuitBreaker.allowRequest()) {
      const error = 'Circuit breaker is OPEN - RabbitMQ is unavailable';
      this.logger.error(error);
      return {
        success: false,
        error,
      };
    }

    // Validate message schema before publishing (REQ-5.1)
    try {
      const validationResult = await MessageSchemaParser.validateScanIngestionMessage(message);
      if (!validationResult.valid) {
        const errorMessages = validationResult.errors
          .map(err => `${err.field}: ${err.message}`)
          .join('; ');
        this.logger.error(`Message validation failed: ${errorMessages}`);
        return {
          success: false,
          error: `Message validation failed: ${errorMessages}`,
        };
      }
    } catch (error) {
      this.logger.error(`Message validation error: ${error.message}`);
      return {
        success: false,
        error: `Message validation error: ${error.message}`,
      };
    }

    // Generate correlation ID if not provided
    const correlationId = options?.correlationId || uuidv4();

    // Map priority to numeric value (REQ-6.6)
    const priorityValue = this.mapPriorityToValue(message.priority);

    // Prepare message properties (REQ-6.1-6.6)
    const messageProperties = {
      persistent: true, // delivery_mode=2 (REQ-6.1)
      contentType: 'application/json', // REQ-6.2
      messageId: message.scanId, // REQ-6.3
      timestamp: Date.now(), // Unix epoch milliseconds (REQ-6.4)
      appId: 'scanalyze-backend', // REQ-6.5
      priority: priorityValue, // REQ-6.6
      correlationId,
      expiration: options?.expiration?.toString(), // Optional message expiration
    };

    // Add correlation ID to message
    const messageWithCorrelation = {
      ...message,
      correlationId,
    };

    // Publish with retry logic (REQ-6.10)
    const maxRetries = options?.maxRetries ?? 3;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        // Log publish attempt
        this.logger.log(
          `Publishing scan ingestion message (attempt ${attempt + 1}/${maxRetries + 1}): ` +
          `scanId=${message.scanId}, correlationId=${correlationId}, priority=${message.priority}`,
        );

        // Publish message to exchange with routing key (REQ-22.1)
        await this.amqpConnection.publish(
          RABBITMQ_CONFIG.SCAN_INGESTION_EXCHANGE,
          RABBITMQ_CONFIG.ROUTING_KEY_SCAN,
          messageWithCorrelation,
          messageProperties,
        );

        // Record success in circuit breaker
        this.circuitBreaker.recordSuccess();

        // Log successful publish
        this.logger.log(
          `Successfully published scan ingestion message: ` +
          `scanId=${message.scanId}, correlationId=${correlationId}`,
        );

        return {
          success: true,
          messageId: message.scanId,
          correlationId,
          retryAttempts: attempt,
        };
      } catch (error) {
        lastError = error;
        
        // Record failure in circuit breaker
        this.circuitBreaker.recordFailure(error);

        // Log error
        this.logger.error(
          `Failed to publish scan ingestion message (attempt ${attempt + 1}/${maxRetries + 1}): ` +
          `scanId=${message.scanId}, error=${error.message}`,
        );

        // If not the last attempt, wait with exponential backoff
        if (attempt < maxRetries) {
          const delay = RabbitMQConfigFactory.calculateBackoffDelay(attempt);
          this.logger.log(`Retrying in ${delay}ms...`);
          await this.sleep(delay);
        }
      }
    }

    // All retries exhausted
    const errorMessage = `Failed to publish scan ingestion message after ${maxRetries + 1} attempts: ${lastError?.message}`;
    this.logger.error(errorMessage);

    return {
      success: false,
      error: errorMessage,
      retryAttempts: maxRetries,
    };
  }

  /**
   * Map message priority to numeric value for RabbitMQ
   * 
   * Requirement REQ-6.6: Map priority values (urgent=10, normal=5, low=1)
   * 
   * @param priority - MessagePriority enum value
   * @returns Numeric priority value
   */
  private mapPriorityToValue(priority: MessagePriority): number {
    switch (priority) {
      case MessagePriority.URGENT:
        return RABBITMQ_CONFIG.PRIORITY_URGENT; // 10
      case MessagePriority.NORMAL:
        return RABBITMQ_CONFIG.PRIORITY_NORMAL; // 5
      case MessagePriority.LOW:
        return RABBITMQ_CONFIG.PRIORITY_LOW; // 1
      default:
        this.logger.warn(`Unknown priority value: ${priority}, defaulting to NORMAL`);
        return RABBITMQ_CONFIG.PRIORITY_NORMAL;
    }
  }

  /**
   * Sleep for a specified duration
   * 
   * @param ms - Duration in milliseconds
   * @returns Promise that resolves after the duration
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get the current circuit breaker state
   * 
   * @returns Circuit breaker state information
   */
  getCircuitBreakerState() {
    return {
      state: this.circuitBreaker.getState(),
      stateValue: this.circuitBreaker.getStateValue(),
      failureCount: this.circuitBreaker.getFailureCount(),
      lastFailureTime: this.circuitBreaker.getLastFailureTime(),
    };
  }
}
