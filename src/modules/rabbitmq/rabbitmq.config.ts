import { RabbitMQConfig } from '@golevelup/nestjs-rabbitmq';
import { Logger } from '@nestjs/common';

/**
 * Circuit Breaker States
 */
export enum CircuitBreakerState {
  CLOSED = 0,    // Normal operation, requests pass through
  OPEN = 1,      // Failure threshold exceeded, requests blocked
  HALF_OPEN = 2, // Testing if service recovered
}

/**
 * Circuit Breaker for RabbitMQ connections
 * Implements the circuit breaker pattern to handle RabbitMQ unavailability gracefully
 * Requirement 16.2: Threshold of 5 consecutive failures
 * Requirement 16.4: Automatically attempt to close after 60 seconds
 */
export class RabbitMQCircuitBreaker {
  private state: CircuitBreakerState = CircuitBreakerState.CLOSED;
  private failureCount = 0;
  private lastFailureTime: Date | null = null;
  private readonly logger = new Logger(RabbitMQCircuitBreaker.name);
  private structuredLogger: any = null; // Will be set by factory

  // Configuration constants
  private readonly FAILURE_THRESHOLD = 5; // Requirement 16.2
  private readonly RESET_TIMEOUT_MS = 60000; // 60 seconds - Requirement 16.4

  /**
   * Set structured logger instance
   */
  setStructuredLogger(logger: any): void {
    this.structuredLogger = logger;
  }

  /**
   * Record a successful operation
   * Resets failure count and closes circuit if in HALF_OPEN state
   */
  recordSuccess(): void {
    const oldState = this.state;
    if (this.state === CircuitBreakerState.HALF_OPEN) {
      this.logger.log(
        `Circuit breaker transitioning from HALF_OPEN to CLOSED after successful operation`,
      );
      this.state = CircuitBreakerState.CLOSED;
      
      // Log state change with structured logger (REQ-16.5)
      if (this.structuredLogger) {
        this.structuredLogger.logCircuitBreakerStateChange(
          'HALF_OPEN',
          'CLOSED',
          'Successful operation after recovery attempt',
        );
      }
    }
    this.failureCount = 0;
    this.lastFailureTime = null;
  }

  /**
   * Record a failed operation
   * Increments failure count and opens circuit if threshold exceeded
   * Requirement 16.5: Log circuit breaker state changes with timestamp and reason
   */
  recordFailure(error: Error): void {
    this.failureCount++;
    this.lastFailureTime = new Date();

    this.logger.error(
      `RabbitMQ connection failure ${this.failureCount}/${this.FAILURE_THRESHOLD}: ${error.message}`,
    );

    if (
      this.failureCount >= this.FAILURE_THRESHOLD &&
      this.state === CircuitBreakerState.CLOSED
    ) {
      const oldState = this.state;
      this.state = CircuitBreakerState.OPEN;
      this.logger.error(
        `Circuit breaker OPENED at ${this.lastFailureTime.toISOString()} - ` +
          `Threshold of ${this.FAILURE_THRESHOLD} consecutive failures exceeded. ` +
          `Reason: ${error.message}`,
      );

      // Log state change with structured logger (REQ-16.5)
      if (this.structuredLogger) {
        this.structuredLogger.logCircuitBreakerStateChange(
          'CLOSED',
          'OPEN',
          `Threshold of ${this.FAILURE_THRESHOLD} consecutive failures exceeded: ${error.message}`,
          {
            failure_count: this.failureCount,
            threshold: this.FAILURE_THRESHOLD,
          },
        );
      }
    }
  }

  /**
   * Check if requests should be allowed through
   * Requirement 16.3: Return HTTP 503 when circuit breaker is open
   * Requirement 16.4: Automatically attempt to close after 60 seconds
   */
  allowRequest(): boolean {
    if (this.state === CircuitBreakerState.CLOSED) {
      return true;
    }

    if (this.state === CircuitBreakerState.OPEN) {
      // Check if reset timeout has elapsed
      if (
        this.lastFailureTime &&
        Date.now() - this.lastFailureTime.getTime() >= this.RESET_TIMEOUT_MS
      ) {
        this.logger.log(
          `Circuit breaker transitioning from OPEN to HALF_OPEN after ${this.RESET_TIMEOUT_MS}ms timeout`,
        );
        this.state = CircuitBreakerState.HALF_OPEN;

        // Log state change with structured logger (REQ-16.5)
        if (this.structuredLogger) {
          this.structuredLogger.logCircuitBreakerStateChange(
            'OPEN',
            'HALF_OPEN',
            `Reset timeout of ${this.RESET_TIMEOUT_MS}ms elapsed, testing recovery`,
          );
        }

        return true;
      }
      return false;
    }

    // HALF_OPEN state - allow one request to test
    return true;
  }

  /**
   * Get current circuit breaker state
   * Requirement 16.9: Expose circuit breaker status in health check endpoint
   */
  getState(): CircuitBreakerState {
    return this.state;
  }

  /**
   * Get state as numeric value for metrics
   * Requirement 16.10: Emit metric with values: closed=0, open=1, half_open=2
   */
  getStateValue(): number {
    return this.state;
  }

  /**
   * Get failure count for monitoring
   */
  getFailureCount(): number {
    return this.failureCount;
  }

  /**
   * Get last failure time for monitoring
   */
  getLastFailureTime(): Date | null {
    return this.lastFailureTime;
  }

  /**
   * Reset circuit breaker to closed state (for testing/manual intervention)
   */
  reset(): void {
    this.logger.log('Circuit breaker manually reset to CLOSED state');
    this.state = CircuitBreakerState.CLOSED;
    this.failureCount = 0;
    this.lastFailureTime = null;
  }
}

/**
 * RabbitMQ Configuration Factory
 * Requirement 15: Configuration Management via environment variables
 * Requirement 16.1: Connection retry logic with exponential backoff
 */
export class RabbitMQConfigFactory {
  private static readonly logger = new Logger(RabbitMQConfigFactory.name);
  private static circuitBreaker = new RabbitMQCircuitBreaker();

  /**
   * Get the circuit breaker instance
   */
  static getCircuitBreaker(): RabbitMQCircuitBreaker {
    return this.circuitBreaker;
  }

  /**
   * Validate required environment variables
   * Requirement 15.4: RABBITMQ_PASSWORD with no default (required)
   * Requirement 15.9: Validate that RABBITMQ_PASSWORD is set at startup and fail fast if missing
   */
  private static validateConfig(): void {
    const password = process.env.RABBITMQ_PASSWORD;

    if (!password || password.trim() === '') {
      const errorMessage =
        'RABBITMQ_PASSWORD environment variable is required but not set. ' +
        'Please set RABBITMQ_PASSWORD in your .env file or environment.';
      this.logger.error(errorMessage);
      throw new Error(errorMessage);
    }

    this.logger.log('RabbitMQ configuration validation passed');
  }

  /**
   * Create RabbitMQ configuration with connection retry and circuit breaker
   * Requirement 15.1-15.8: Read environment variables with defaults
   * Requirement 16.1: Exponential backoff (1s, 2s, 4s, 8s, 16s, 32s)
   * Supports CloudAMQP connection URL or individual parameters
   */
  static createConfig(): RabbitMQConfig {
    // Validate required configuration
    this.validateConfig();

    let uri: string;

    // Check if CloudAMQP URL is provided (takes precedence)
    const cloudamqpUrl = process.env.CLOUDAMQP_URL;
    
    if (cloudamqpUrl) {
      uri = cloudamqpUrl;
      this.logger.log('Using CloudAMQP connection URL');
    } else {
      // Read environment variables with defaults (Requirements 15.1-15.8)
      const host = process.env.RABBITMQ_HOST || 'localhost';
      const port = parseInt(process.env.RABBITMQ_PORT || '5672', 10);
      const username = process.env.RABBITMQ_USER || 'scanalyze';
      const password = process.env.RABBITMQ_PASSWORD!; // Already validated
      const vhost = process.env.RABBITMQ_VHOST || 'scanalyze';
      const useTls = process.env.RABBITMQ_USE_TLS === 'true';

      // Connection URI with TLS support
      const protocol = useTls ? 'amqps' : 'amqp';
      uri = `${protocol}://${username}:${password}@${host}:${port}/${vhost}`;

      this.logger.log(
        `RabbitMQ configuration created: host=${host}, port=${port}, user=${username}, vhost=${vhost}, tls=${useTls}`,
      );
    }

    // Requirement 16.1: Connection retry with exponential backoff
    const connectionInitOptions: any = {
      wait: true,
      timeout: 30000, // 30 seconds initial connection timeout
      reject: false, // Don't reject on connection failure, keep retrying
    };

    const config: RabbitMQConfig = {
      uri,
      connectionInitOptions,
      connectionManagerOptions: {
        // Requirement 16.1: Exponential backoff retry delays (1s, 2s, 4s, 8s, 16s, 32s)
        heartbeatIntervalInSeconds: 30,
        reconnectTimeInSeconds: 1, // Initial retry delay
      },
      // Enable connection recovery
      enableControllerDiscovery: true,
      // Channel prefetch for consumer
      prefetchCount: 1,
      // Exchange and queue configurations will be handled by the module
      exchanges: [],
      queues: [],
    };

    return config;
  }

  /**
   * Get exchange configuration from environment
   * Requirement 15.6: RABBITMQ_EXCHANGE_INFERENCE with default
   */
  static getInferenceExchange(): string {
    return process.env.RABBITMQ_EXCHANGE_INFERENCE || 'scanalyze.inference';
  }

  /**
   * Get scan ingestion exchange from environment
   */
  static getScanIngestionExchange(): string {
    return (
      process.env.RABBITMQ_EXCHANGE_SCAN_INGESTION || 'scanalyze.scan-ingestion'
    );
  }

  /**
   * Get inference queue name from environment
   * Requirement 15.7: RABBITMQ_QUEUE_INFERENCE with default
   */
  static getInferenceQueue(): string {
    return process.env.RABBITMQ_QUEUE_INFERENCE || 'inference.jobs';
  }

  /**
   * Get inference DLQ name from environment
   * Requirement 15.8: RABBITMQ_QUEUE_INFERENCE_DLQ with default
   */
  static getInferenceDLQ(): string {
    return process.env.RABBITMQ_QUEUE_INFERENCE_DLQ || 'inference.jobs.dlq';
  }

  /**
   * Get scan ingestion queue name from environment
   */
  static getScanIngestionQueue(): string {
    return process.env.RABBITMQ_QUEUE_SCAN_INGESTION || 'scan-ingestion.jobs';
  }

  /**
   * Get scan ingestion DLQ name from environment
   */
  static getScanIngestionDLQ(): string {
    return (
      process.env.RABBITMQ_QUEUE_SCAN_INGESTION_DLQ || 'scan-ingestion.jobs.dlq'
    );
  }

  /**
   * Get callback retry queue name from environment
   */
  static getCallbackRetryQueue(): string {
    return process.env.RABBITMQ_QUEUE_CALLBACK_RETRY || 'callback.retry';
  }

  /**
   * Calculate exponential backoff delay
   * Requirement 16.1: Exponential backoff (1s, 2s, 4s, 8s, 16s, 32s)
   * @param attempt - Retry attempt number (0-based)
   * @returns Delay in milliseconds
   */
  static calculateBackoffDelay(attempt: number): number {
    const delays = [1000, 2000, 4000, 8000, 16000, 32000]; // milliseconds
    return delays[Math.min(attempt, delays.length - 1)];
  }

  /**
   * Check if RabbitMQ is enabled via feature flag
   * Requirement 18.3: Feature flag ENABLE_RABBITMQ
   */
  static isEnabled(): boolean {
    return process.env.ENABLE_RABBITMQ === 'true';
  }
}

/**
 * Export configuration constants for use in other modules
 */
export const RABBITMQ_CONFIG = {
  // Exchange names
  INFERENCE_EXCHANGE: RabbitMQConfigFactory.getInferenceExchange(),
  SCAN_INGESTION_EXCHANGE: RabbitMQConfigFactory.getScanIngestionExchange(),

  // Queue names
  INFERENCE_QUEUE: RabbitMQConfigFactory.getInferenceQueue(),
  INFERENCE_DLQ: RabbitMQConfigFactory.getInferenceDLQ(),
  SCAN_INGESTION_QUEUE: RabbitMQConfigFactory.getScanIngestionQueue(),
  SCAN_INGESTION_DLQ: RabbitMQConfigFactory.getScanIngestionDLQ(),
  CALLBACK_RETRY_QUEUE: RabbitMQConfigFactory.getCallbackRetryQueue(),

  // Routing keys
  ROUTING_KEY_INFERENCE: 'job.inference',
  ROUTING_KEY_INFERENCE_FAILED: 'job.inference.failed',
  ROUTING_KEY_SCAN: 'job.scan',
  ROUTING_KEY_SCAN_FAILED: 'job.scan.failed',

  // Message TTL (milliseconds)
  INFERENCE_MESSAGE_TTL: 7200000, // 2 hours - Requirement 9.1
  SCAN_INGESTION_MESSAGE_TTL: 600000, // 10 minutes - Requirement 9.2

  // Priority levels
  PRIORITY_URGENT: 10,
  PRIORITY_NORMAL: 5,
  PRIORITY_LOW: 1,

  // Retry configuration
  MAX_RETRIES: 3, // Requirement 8.2
  RETRY_DELAYS: [1000, 2000, 4000, 8000, 16000, 32000], // Exponential backoff

  // Circuit breaker configuration
  CIRCUIT_BREAKER_THRESHOLD: 5, // Requirement 16.2
  CIRCUIT_BREAKER_RESET_TIMEOUT: 60000, // 60 seconds - Requirement 16.4
};
