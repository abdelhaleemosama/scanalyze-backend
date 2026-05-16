# Structured Logging

This module provides structured JSON logging for the Scanalyze backend application.

## Overview

The structured logging service outputs logs in JSON format with the following fields:
- `timestamp`: ISO-8601 formatted timestamp
- `level`: Log level (error, warn, info, debug, verbose)
- `correlation_id`: Unique identifier for distributed tracing (optional)
- `component`: Component name that generated the log
- `message`: Log message
- Additional context fields as needed

## Requirements Satisfied

- **REQ-13.8**: Use structured logging format (JSON) with fields: timestamp, level, correlation_id, component, message
- **REQ-13.3**: Log all job-related events with correlation_id
- **REQ-16.5**: Log circuit breaker state changes
- **REQ-17.9**: Do not log RABBITMQ_PASSWORD in any output
- **REQ-18.8**: Log all queue operations with implementation type

## Usage

### Basic Usage

```typescript
import { StructuredLoggerService } from './common/logging';

@Injectable()
export class MyService {
  private readonly logger: StructuredLoggerService;

  constructor(structuredLoggerService: StructuredLoggerService) {
    this.logger = structuredLoggerService.setComponent('MyService');
  }

  someMethod() {
    this.logger.log('Operation completed', {
      operation: 'someMethod',
      duration_ms: 123,
    });
  }
}
```

### Logging with Correlation ID

```typescript
// Set correlation ID for distributed tracing
this.logger.setCorrelationId(correlationId);

this.logger.log('Processing job', {
  job_id: jobId,
  status: 'started',
});

// Clear correlation ID when done
this.logger.clearCorrelationId();
```

### Job Event Logging

```typescript
this.logger.logJobEvent(
  'Job started',
  jobId,
  correlationId,
  {
    priority: 'high',
    queue: 'inference.jobs',
  }
);
```

### Circuit Breaker State Changes

```typescript
this.logger.logCircuitBreakerStateChange(
  'CLOSED',
  'OPEN',
  'Threshold of 5 consecutive failures exceeded',
  {
    failure_count: 5,
    threshold: 5,
  }
);
```

### Queue Operations

```typescript
this.logger.logQueueOperation(
  'publish',
  'inference.jobs',
  'RabbitMQ',
  {
    job_id: jobId,
    correlation_id: correlationId,
    priority: 'normal',
  }
);
```

### Message Publish/Consume Events

```typescript
// Publish
this.logger.logMessagePublish(
  'scanalyze.inference',
  'job.inference',
  messageId,
  correlationId,
  { priority: 'normal' }
);

// Consume
this.logger.logMessageConsume(
  'inference.jobs',
  messageId,
  correlationId,
  { attempt: 1 }
);

// Acknowledge
this.logger.logMessageAck(
  'inference.jobs',
  messageId,
  correlationId
);

// Negative Acknowledge
this.logger.logMessageNack(
  'inference.jobs',
  messageId,
  correlationId,
  true, // requeue
  'Transient error: network timeout'
);
```

## Log Levels

- **error**: Error conditions that require attention
- **warn**: Warning conditions that may require attention
- **info**: Informational messages about normal operations
- **debug**: Detailed debugging information
- **verbose**: Very detailed debugging information

## Environment Variables

- `LOG_LEVEL`: Set the minimum log level (default: 'info')
- `NODE_ENV`: When set to 'production', logs are also written to files

## Output Format

Example JSON log entry:

```json
{
  "timestamp": "2024-01-15T10:30:45.123Z",
  "level": "info",
  "correlation_id": "550e8400-e29b-41d4-a716-446655440000",
  "component": "RabbitMQPublisher",
  "message": "Message published",
  "event_type": "message_publish",
  "exchange": "scanalyze.inference",
  "routing_key": "job.inference",
  "message_id": "job-123",
  "implementation_type": "RabbitMQ",
  "priority": "normal"
}
```

## Security

The structured logger automatically redacts sensitive information:
- Password fields (password, RABBITMQ_PASSWORD, etc.)
- Secret fields (secret, token, api_key, etc.)
- Authorization headers
- Passwords in connection strings (e.g., `amqp://user:password@host` becomes `amqp://user:[REDACTED]@host`)

## File Logging (Production)

In production (`NODE_ENV=production`), logs are written to:
- `logs/error.log`: Error-level logs only
- `logs/combined.log`: All logs

Ensure the `logs/` directory exists and is writable.

## Integration with Existing Code

The structured logger is designed to work alongside NestJS's built-in Logger. You can use both:

```typescript
@Injectable()
export class MyService {
  private readonly logger = new Logger(MyService.name); // NestJS Logger
  private readonly structuredLogger: StructuredLoggerService; // Structured Logger

  constructor(structuredLoggerService: StructuredLoggerService) {
    this.structuredLogger = structuredLoggerService.setComponent('MyService');
  }

  someMethod() {
    // Use NestJS Logger for simple logs
    this.logger.log('Simple log message');

    // Use Structured Logger for detailed, traceable logs
    this.structuredLogger.log('Detailed operation', {
      operation: 'someMethod',
      correlation_id: 'abc-123',
      duration_ms: 456,
    });
  }
}
```

## Best Practices

1. **Always set component name**: Use `setComponent()` in the constructor
2. **Use correlation IDs**: Set correlation ID for all job-related operations
3. **Include context**: Add relevant context fields to log entries
4. **Clear correlation IDs**: Clear correlation ID after operation completes
5. **Use appropriate log levels**: Choose the right level for each log entry
6. **Avoid logging sensitive data**: The logger redacts common sensitive fields, but be cautious with custom fields
