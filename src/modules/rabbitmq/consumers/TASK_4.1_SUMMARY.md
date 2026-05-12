# Task 4.1: Create Callback Retry Consumer - Implementation Summary

## Overview

Successfully implemented the callback retry consumer that subscribes to the `callback.retry` queue and processes failed callback attempts from the AI Worker. When the AI Worker fails to deliver job results to the Backend via HTTP callback (after all retries), it publishes the result payload to this queue for asynchronous processing.

## Requirements Addressed

- **REQ-11.6**: Callback retry queue - Backend consumes from "callback.retry" queue and processes results asynchronously
- **REQ-4.1**: Retry logic with exponential backoff for failed callback attempts
- **REQ-7.1**: Manual acknowledgement with prefetch=1 for sequential processing
- **REQ-13.6**: Log all callback retry processing with correlation ID

## Implementation Details

### Files Created

1. **`src/modules/rabbitmq/consumers/callback-retry.consumer.ts`**
   - Main consumer implementation
   - Subscribes to `callback.retry` queue
   - Processes callback payloads asynchronously
   - Implements error classification and retry logic
   - Uses manual acknowledgement (ACK/NACK)

2. **`src/modules/rabbitmq/consumers/callback-retry.consumer.spec.ts`**
   - Comprehensive unit tests
   - Tests message validation
   - Tests callback processing
   - Tests error classification (transient vs permanent)
   - Tests retry logic with Nack(true) and Nack(false)
   - All 9 tests passing

### Files Modified

1. **`src/modules/rabbitmq/rabbitmq.module.ts`**
   - Added `CallbackRetryConsumer` to providers
   - Imported `InferenceModule` using `forwardRef()` to avoid circular dependency
   - Consumer is now registered and will start consuming messages when the module is initialized

2. **`src/modules/rabbitmq/consumers/scan-ingestion.consumer.ts`**
   - Fixed `errorBehavior` to use `MessageHandlerErrorBehavior.NACK` enum instead of string

## Key Features

### 1. Message Structure

The consumer expects messages with the following structure:

```typescript
interface CallbackRetryMessage {
  correlationId?: string;
  jobId: string;
  callbackPayload: InferenceCallbackDto;
  publishedAt?: string;
  httpRetryAttempts?: number;
  lastHttpError?: string;
}
```

### 2. Message Validation

- Validates required fields: `jobId`, `callbackPayload`
- Validates callback payload structure: `jobId`, `status` (completed/failed)
- Ensures jobId consistency between message and payload
- Logs warnings for jobId mismatches

### 3. Callback Processing

- Calls `InferenceService.handleCallback()` to process the result
- Updates diagnosis records, visualizations, and case status
- Handles both completed and failed inference results
- Logs all processing steps with correlation ID

### 4. Error Classification

**Permanent Errors** (Nack with requeue=false):
- Invalid message structure
- Invalid callback payload
- Job not found
- Validation failures
- Bad request errors

**Transient Errors** (Nack with requeue=true):
- Database connection timeouts
- Network errors
- Temporary unavailability
- Deadlock/lock timeout errors

### 5. Retry Logic

- **Transient errors**: Message is requeued (Nack with requeue=true) for retry with exponential backoff
- **Permanent errors**: Message is discarded (Nack with requeue=false) and job is marked as failed
- **Unknown errors**: Default to transient (safer to retry)

### 6. Logging

All operations are logged with correlation ID for distributed tracing:
- Message receipt with job details
- Validation results
- Processing success/failure
- Error classification
- Retry/discard decisions

## Configuration

### Queue Configuration

The `callback.retry` queue is configured in `rabbitmq.module.ts`:

```typescript
{
  name: RABBITMQ_CONFIG.CALLBACK_RETRY_QUEUE, // 'callback.retry'
  options: {
    durable: true,
  },
}
```

### Consumer Configuration

```typescript
@RabbitSubscribe({
  queue: RABBITMQ_CONFIG.CALLBACK_RETRY_QUEUE,
  queueOptions: {
    durable: true,
  },
  errorBehavior: MessageHandlerErrorBehavior.NACK,
  allowNonJsonMessages: false,
})
```

- **Prefetch=1**: Configured at module level for sequential processing
- **Manual acknowledgement**: Explicit ACK/NACK handling
- **Durable queue**: Messages survive broker restarts
- **JSON-only**: Non-JSON messages are rejected

## Testing

### Test Coverage

All tests passing (9/9):
- ✓ Successfully process valid callback retry message
- ✓ Handle failed callback status
- ✓ Throw Nack(true) for transient errors
- ✓ Throw Nack(false) for permanent errors
- ✓ Reject invalid message with missing jobId
- ✓ Reject invalid message with missing callbackPayload
- ✓ Reject invalid callbackPayload with invalid status
- ✓ Use jobId as correlationId when not provided
- ✓ Handle jobId mismatch between message and payload

### Running Tests

```bash
npm test -- callback-retry.consumer.spec.ts
```

## Integration

### Module Dependencies

The consumer depends on:
- `InferenceService` (from `InferenceModule`) - for processing callbacks
- `RABBITMQ_CONFIG` - for queue configuration
- `@golevelup/nestjs-rabbitmq` - for RabbitMQ integration

### Circular Dependency Handling

Used `forwardRef()` to avoid circular dependency between `RabbitmqModule` and `InferenceModule`:

```typescript
forwardRef(() => InferenceModule)
```

## Usage Flow

1. **AI Worker** fails to deliver callback via HTTP after 5 retries
2. **AI Worker** publishes callback payload to `callback.retry` queue
3. **CallbackRetryConsumer** receives message from queue
4. **Consumer** validates message structure
5. **Consumer** calls `InferenceService.handleCallback()`
6. **InferenceService** updates diagnosis, visualizations, and case status
7. **Consumer** acknowledges message (ACK)
8. If error occurs:
   - **Transient**: Requeue message (NACK with requeue=true)
   - **Permanent**: Discard message and mark job as failed (NACK with requeue=false)

## Environment Variables

No new environment variables required. Uses existing:
- `RABBITMQ_QUEUE_CALLBACK_RETRY` (default: 'callback.retry')

## Build and Deployment

### Build Status

✅ TypeScript compilation successful
✅ All tests passing
✅ No linting errors

### Build Command

```bash
npm run build
```

## Next Steps

This completes Task 4.1. The callback retry consumer is now ready to:
- Process failed callback attempts from AI Worker
- Ensure reliable delivery of inference results
- Handle transient failures with automatic retry
- Log all operations for debugging and monitoring

The consumer will automatically start when the application starts and RabbitMQ connection is established.

## Related Tasks

- **Task 2.4**: RabbitMQ module with queue declarations (completed)
- **Task 2.5**: RabbitMQ publisher service (completed)
- **Task 4.2**: Create scan ingestion consumer (next)
- **Task 4.3**: Create DLQ admin service and API endpoints (next)
- **Task 4.4**: Create presigned URL regeneration endpoint (next)

## Notes

- The consumer uses the same error classification pattern as `scan-ingestion.consumer.ts`
- Prefetch=1 ensures sequential processing (one message at a time)
- Manual acknowledgement provides fine-grained control over message handling
- Correlation IDs enable distributed tracing across Backend and AI Worker
- The consumer is resilient to both transient and permanent errors
