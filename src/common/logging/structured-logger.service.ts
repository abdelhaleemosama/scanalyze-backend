/**
 * Structured Logger Service
 * 
 * Provides JSON-formatted structured logging with correlation IDs for distributed tracing.
 * 
 * Requirements:
 * - REQ-13.8: Use structured logging format (JSON) with fields: timestamp, level, correlation_id, component, message
 * - REQ-13.3: Log all job-related events with correlation_id
 * - REQ-16.5: Log circuit breaker state changes
 * - REQ-17.9: Do not log RABBITMQ_PASSWORD in any output
 * - REQ-18.8: Log all queue operations with implementation type
 */

import { Injectable, LoggerService, Scope } from '@nestjs/common';
import * as winston from 'winston';

/**
 * Log levels supported by the structured logger
 */
export enum LogLevel {
  ERROR = 'error',
  WARN = 'warn',
  INFO = 'info',
  DEBUG = 'debug',
  VERBOSE = 'verbose',
}

/**
 * Structured log entry format
 */
export interface StructuredLogEntry {
  timestamp: string;
  level: string;
  correlation_id?: string;
  component: string;
  message: string;
  [key: string]: any; // Additional context fields
}

/**
 * Structured Logger Service
 * 
 * This service wraps Winston to provide structured JSON logging with:
 * - ISO-8601 timestamps
 * - Log levels (error, warn, info, debug, verbose)
 * - Correlation IDs for distributed tracing
 * - Component names for identifying log sources
 * - Additional context fields
 * - Automatic password redaction
 */
@Injectable({ scope: Scope.TRANSIENT })
export class StructuredLoggerService implements LoggerService {
  private logger: winston.Logger;
  private component: string = 'Application';
  private correlationId?: string;

  constructor() {
    this.logger = this.createWinstonLogger();
  }

  /**
   * Create Winston logger instance with JSON formatting
   */
  private createWinstonLogger(): winston.Logger {
    const logFormat = winston.format.combine(
      winston.format.timestamp({ format: 'YYYY-MM-DDTHH:mm:ss.SSSZ' }),
      winston.format.errors({ stack: true }),
      winston.format.json(),
      winston.format((info) => {
        // Redact sensitive information (REQ-17.9)
        return this.redactSensitiveData(info);
      })(),
    );

    return winston.createLogger({
      level: process.env.LOG_LEVEL || 'info',
      format: logFormat,
      transports: [
        new winston.transports.Console({
          format: winston.format.combine(
            winston.format.colorize({ all: false }), // Disable colorization for JSON
            winston.format.json(),
          ),
        }),
        // Add file transport for production
        ...(process.env.NODE_ENV === 'production'
          ? [
              new winston.transports.File({
                filename: 'logs/error.log',
                level: 'error',
              }),
              new winston.transports.File({
                filename: 'logs/combined.log',
              }),
            ]
          : []),
      ],
    });
  }

  /**
   * Redact sensitive information from log entries
   * 
   * Requirement REQ-17.9: Do not log RABBITMQ_PASSWORD in any output
   */
  private redactSensitiveData(info: any): any {
    const sensitiveKeys = [
      'password',
      'RABBITMQ_PASSWORD',
      'rabbitmq_password',
      'secret',
      'token',
      'authorization',
      'api_key',
      'apiKey',
    ];

    const redacted = { ...info };

    // Recursively redact sensitive keys
    const redactObject = (obj: any): any => {
      if (typeof obj !== 'object' || obj === null) {
        return obj;
      }

      for (const key in obj) {
        if (sensitiveKeys.some((sensitive) => key.toLowerCase().includes(sensitive.toLowerCase()))) {
          obj[key] = '[REDACTED]';
        } else if (typeof obj[key] === 'object') {
          obj[key] = redactObject(obj[key]);
        } else if (typeof obj[key] === 'string') {
          // Redact password in connection strings
          obj[key] = obj[key].replace(
            /(:\/\/[^:]+:)([^@]+)(@)/g,
            '$1[REDACTED]$3',
          );
        }
      }

      return obj;
    };

    return redactObject(redacted);
  }

  /**
   * Set the component name for this logger instance
   * 
   * @param component - Component name (e.g., 'RabbitMQPublisher', 'CircuitBreaker')
   */
  setComponent(component: string): this {
    this.component = component;
    return this;
  }

  /**
   * Set the correlation ID for distributed tracing
   * 
   * Requirement REQ-13.3: Log all job-related events with correlation_id
   * 
   * @param correlationId - Correlation ID (typically a UUID)
   */
  setCorrelationId(correlationId: string): this {
    this.correlationId = correlationId;
    return this;
  }

  /**
   * Clear the correlation ID
   */
  clearCorrelationId(): this {
    this.correlationId = undefined;
    return this;
  }

  /**
   * Create a child logger with a specific component and correlation ID
   * 
   * @param component - Component name
   * @param correlationId - Optional correlation ID
   */
  child(component: string, correlationId?: string): StructuredLoggerService {
    const childLogger = new StructuredLoggerService();
    childLogger.setComponent(component);
    if (correlationId) {
      childLogger.setCorrelationId(correlationId);
    }
    return childLogger;
  }

  /**
   * Build structured log entry
   */
  private buildLogEntry(
    level: string,
    message: string,
    context?: Record<string, any>,
  ): StructuredLogEntry {
    const entry: StructuredLogEntry = {
      timestamp: new Date().toISOString(),
      level,
      component: this.component,
      message,
      ...context,
    };

    if (this.correlationId) {
      entry.correlation_id = this.correlationId;
    }

    return entry;
  }

  /**
   * Log an error message
   * 
   * @param message - Error message
   * @param trace - Error stack trace
   * @param context - Additional context
   */
  error(message: string, trace?: string, context?: Record<string, any>): void {
    const entry = this.buildLogEntry(LogLevel.ERROR, message, {
      ...context,
      ...(trace && { stack: trace }),
    });
    this.logger.error(entry);
  }

  /**
   * Log a warning message
   * 
   * @param message - Warning message
   * @param context - Additional context
   */
  warn(message: string, context?: Record<string, any>): void {
    const entry = this.buildLogEntry(LogLevel.WARN, message, context);
    this.logger.warn(entry);
  }

  /**
   * Log an info message
   * 
   * @param message - Info message
   * @param context - Additional context
   */
  log(message: string, context?: Record<string, any>): void {
    const entry = this.buildLogEntry(LogLevel.INFO, message, context);
    this.logger.info(entry);
  }

  /**
   * Log a debug message
   * 
   * @param message - Debug message
   * @param context - Additional context
   */
  debug(message: string, context?: Record<string, any>): void {
    const entry = this.buildLogEntry(LogLevel.DEBUG, message, context);
    this.logger.debug(entry);
  }

  /**
   * Log a verbose message
   * 
   * @param message - Verbose message
   * @param context - Additional context
   */
  verbose(message: string, context?: Record<string, any>): void {
    const entry = this.buildLogEntry(LogLevel.VERBOSE, message, context);
    this.logger.verbose(entry);
  }

  /**
   * Log a job-related event with correlation ID
   * 
   * Requirement REQ-13.3: Log all job-related events with correlation_id
   * 
   * @param message - Job event message
   * @param jobId - Job ID
   * @param correlationId - Correlation ID
   * @param context - Additional context
   */
  logJobEvent(
    message: string,
    jobId: string,
    correlationId: string,
    context?: Record<string, any>,
  ): void {
    const entry = this.buildLogEntry(LogLevel.INFO, message, {
      job_id: jobId,
      correlation_id: correlationId,
      event_type: 'job',
      ...context,
    });
    this.logger.info(entry);
  }

  /**
   * Log a circuit breaker state change
   * 
   * Requirement REQ-16.5: Log circuit breaker state changes with timestamp and reason
   * 
   * @param oldState - Previous circuit breaker state
   * @param newState - New circuit breaker state
   * @param reason - Reason for state change
   * @param context - Additional context
   */
  logCircuitBreakerStateChange(
    oldState: string,
    newState: string,
    reason: string,
    context?: Record<string, any>,
  ): void {
    const entry = this.buildLogEntry(
      newState === 'OPEN' ? LogLevel.ERROR : LogLevel.INFO,
      `Circuit breaker state changed: ${oldState} -> ${newState}`,
      {
        event_type: 'circuit_breaker_state_change',
        old_state: oldState,
        new_state: newState,
        reason,
        ...context,
      },
    );
    this.logger.info(entry);
  }

  /**
   * Log a queue operation
   * 
   * Requirement REQ-18.8: Log all queue operations with implementation type
   * 
   * @param operation - Queue operation (publish, consume, ack, nack, etc.)
   * @param queueName - Queue name
   * @param implementationType - Implementation type (RabbitMQ or Bull)
   * @param context - Additional context
   */
  logQueueOperation(
    operation: string,
    queueName: string,
    implementationType: 'RabbitMQ' | 'Bull',
    context?: Record<string, any>,
  ): void {
    const entry = this.buildLogEntry(LogLevel.INFO, `Queue operation: ${operation}`, {
      event_type: 'queue_operation',
      operation,
      queue_name: queueName,
      implementation_type: implementationType,
      ...context,
    });
    this.logger.info(entry);
  }

  /**
   * Log a message publish event
   * 
   * @param exchange - Exchange name
   * @param routingKey - Routing key
   * @param messageId - Message ID
   * @param correlationId - Correlation ID
   * @param context - Additional context
   */
  logMessagePublish(
    exchange: string,
    routingKey: string,
    messageId: string,
    correlationId: string,
    context?: Record<string, any>,
  ): void {
    const entry = this.buildLogEntry(LogLevel.INFO, 'Message published', {
      event_type: 'message_publish',
      exchange,
      routing_key: routingKey,
      message_id: messageId,
      correlation_id: correlationId,
      implementation_type: 'RabbitMQ',
      ...context,
    });
    this.logger.info(entry);
  }

  /**
   * Log a message consume event
   * 
   * @param queue - Queue name
   * @param messageId - Message ID
   * @param correlationId - Correlation ID
   * @param context - Additional context
   */
  logMessageConsume(
    queue: string,
    messageId: string,
    correlationId: string,
    context?: Record<string, any>,
  ): void {
    const entry = this.buildLogEntry(LogLevel.INFO, 'Message consumed', {
      event_type: 'message_consume',
      queue,
      message_id: messageId,
      correlation_id: correlationId,
      implementation_type: 'RabbitMQ',
      ...context,
    });
    this.logger.info(entry);
  }

  /**
   * Log a message acknowledgment event
   * 
   * @param queue - Queue name
   * @param messageId - Message ID
   * @param correlationId - Correlation ID
   * @param context - Additional context
   */
  logMessageAck(
    queue: string,
    messageId: string,
    correlationId: string,
    context?: Record<string, any>,
  ): void {
    const entry = this.buildLogEntry(LogLevel.INFO, 'Message acknowledged', {
      event_type: 'message_ack',
      queue,
      message_id: messageId,
      correlation_id: correlationId,
      implementation_type: 'RabbitMQ',
      ...context,
    });
    this.logger.info(entry);
  }

  /**
   * Log a message negative acknowledgment event
   * 
   * @param queue - Queue name
   * @param messageId - Message ID
   * @param correlationId - Correlation ID
   * @param requeue - Whether message was requeued
   * @param reason - Reason for NACK
   * @param context - Additional context
   */
  logMessageNack(
    queue: string,
    messageId: string,
    correlationId: string,
    requeue: boolean,
    reason: string,
    context?: Record<string, any>,
  ): void {
    const entry = this.buildLogEntry(
      LogLevel.WARN,
      `Message negatively acknowledged (requeue=${requeue})`,
      {
        event_type: 'message_nack',
        queue,
        message_id: messageId,
        correlation_id: correlationId,
        requeue,
        reason,
        implementation_type: 'RabbitMQ',
        ...context,
      },
    );
    this.logger.warn(entry);
  }
}
