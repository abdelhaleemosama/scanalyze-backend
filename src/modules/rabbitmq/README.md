# RabbitMQ Configuration Module

This module provides configuration management for RabbitMQ connections in the Scanalyze backend application.

## Features

### 1. Environment-Based Configuration
- Reads connection parameters from environment variables
- Provides sensible defaults for most settings
- Validates required configuration (RABBITMQ_PASSWORD)
- Supports feature flag for gradual migration (ENABLE_RABBITMQ)

### 2. Circuit Breaker Pattern
- Implements circuit breaker pattern to handle RabbitMQ unavailability gracefully
- Threshold: 5 consecutive failures
- Reset timeout: 60 seconds
- States: CLOSED (normal), OPEN (blocked), HALF_OPEN (testing recovery)
- Prevents cascading failures during RabbitMQ outages

### 3. Connection Retry with Exponential Backoff
- Automatic retry on connection failures
- Exponential backoff delays: 1s, 2s, 4s, 8s, 16s, 32s
- Prevents overwhelming the broker during recovery

### 4. Structured Logging
- Logs all configuration events
- Logs circuit breaker state changes with timestamps
- Never logs sensitive information (passwords)

## Environment Variables

### Required Variables

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `RABBITMQ_PASSWORD` | Password for RabbitMQ authentication | None | **Yes** |

### Optional Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `RABBITMQ_HOST` | Hostname or IP address of RabbitMQ broker | `localhost` |
| `RABBITMQ_PORT` | Port for AMQP connections | `5672` |
| `RABBITMQ_USER` | Username for authentication | `scanalyze` |
| `RABBITMQ_VHOST` | Virtual host for queue isolation | `scanalyze` |
| `RABBITMQ_EXCHANGE_INFERENCE` | Topic exchange for inference jobs | `scanalyze.inference` |
| `RABBITMQ_EXCHANGE_SCAN_INGESTION` | Topic exchange for scan ingestion | `scanalyze.scan-ingestion` |
| `RABBITMQ_QUEUE_INFERENCE` | Primary queue for inference jobs | `inference.jobs` |
| `RABBITMQ_QUEUE_INFERENCE_DLQ` | Dead letter queue for failed inference jobs | `inference.jobs.dlq` |
| `RABBITMQ_QUEUE_SCAN_INGESTION` | Primary queue for scan ingestion | `scan-ingestion.jobs` |
| `RABBITMQ_QUEUE_SCAN_INGESTION_DLQ` | Dead letter queue for failed scan ingestion | `scan-ingestion.jobs.dlq` |
| `RABBITMQ_QUEUE_CALLBACK_RETRY` | Queue for callback retry messages | `callback.retry` |
| `ENABLE_RABBITMQ` | Feature flag to enable RabbitMQ | `false` |

## Usage

### Creating Configuration

```typescript
import { RabbitMQConfigFactory } from './rabbitmq.config';

// Create RabbitMQ configuration
const config = RabbitMQConfigFactory.createConfig();

// Check if RabbitMQ is enabled
if (RabbitMQConfigFactory.isEnabled()) {
  // Use RabbitMQ
} else {
  // Use Bull/Redis
}
```

### Using Circuit Breaker

```typescript
import { RabbitMQConfigFactory } from './rabbitmq.config';

const circuitBreaker = RabbitMQConfigFactory.getCircuitBreaker();

// Check if requests should be allowed
if (!circuitBreaker.allowRequest()) {
  throw new ServiceUnavailableException('RabbitMQ is currently unavailable');
}

try {
  // Attempt RabbitMQ operation
  await publishMessage();
  circuitBreaker.recordSuccess();
} catch (error) {
  circuitBreaker.recordFailure(error);
  throw error;
}

// Get circuit breaker state for health checks
const state = circuitBreaker.getState();
const stateValue = circuitBreaker.getStateValue(); // For metrics
```

### Using Configuration Constants

```typescript
import { RABBITMQ_CONFIG } from './rabbitmq.config';

// Exchange names
const inferenceExchange = RABBITMQ_CONFIG.INFERENCE_EXCHANGE;

// Queue names
const inferenceQueue = RABBITMQ_CONFIG.INFERENCE_QUEUE;
const inferenceDLQ = RABBITMQ_CONFIG.INFERENCE_DLQ;

// Routing keys
const routingKey = RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE;

// Priority levels
const priority = RABBITMQ_CONFIG.PRIORITY_URGENT; // 10

// Message TTL
const ttl = RABBITMQ_CONFIG.INFERENCE_MESSAGE_TTL; // 2 hours

// Retry configuration
const maxRetries = RABBITMQ_CONFIG.MAX_RETRIES; // 3
const retryDelays = RABBITMQ_CONFIG.RETRY_DELAYS; // [1000, 2000, 4000, 8000, 16000, 32000]
```

### Calculating Backoff Delays

```typescript
import { RabbitMQConfigFactory } from './rabbitmq.config';

// Calculate delay for retry attempt
const attempt = 2;
const delay = RabbitMQConfigFactory.calculateBackoffDelay(attempt); // 4000ms
```

## Circuit Breaker States

### CLOSED (0)
- Normal operation
- All requests pass through
- Failure count is tracked

### OPEN (1)
- Failure threshold exceeded (5 consecutive failures)
- All requests are blocked
- Returns HTTP 503 Service Unavailable
- Automatically transitions to HALF_OPEN after 60 seconds

### HALF_OPEN (2)
- Testing if service has recovered
- Allows one request to test
- Success → transitions to CLOSED
- Failure → transitions back to OPEN

## Configuration Validation

The module validates configuration at startup:

1. **RABBITMQ_PASSWORD** must be set and non-empty
2. If validation fails, the application will fail fast with a descriptive error message
3. This ensures the application doesn't start with invalid configuration

## Exponential Backoff

Connection retry delays follow exponential backoff pattern:

| Attempt | Delay |
|---------|-------|
| 0 | 1 second |
| 1 | 2 seconds |
| 2 | 4 seconds |
| 3 | 8 seconds |
| 4 | 16 seconds |
| 5+ | 32 seconds (capped) |

## Requirements Mapping

This module implements the following requirements:

- **Requirement 15.1-15.8**: Configuration Management via environment variables
- **Requirement 15.9**: Validate RABBITMQ_PASSWORD at startup and fail fast if missing
- **Requirement 16.1**: Connection retry logic with exponential backoff
- **Requirement 16.2**: Circuit breaker pattern with threshold of 5 consecutive failures
- **Requirement 16.3**: Return HTTP 503 when circuit breaker is open
- **Requirement 16.4**: Automatically attempt to close circuit breaker after 60 seconds
- **Requirement 16.5**: Log circuit breaker state changes with timestamp and reason
- **Requirement 16.9**: Expose circuit breaker status in health check endpoint
- **Requirement 16.10**: Emit metric rabbitmq_circuit_breaker_state
- **Requirement 18.3**: Feature flag ENABLE_RABBITMQ to toggle implementations

## Testing

Run the unit tests:

```bash
npm test -- rabbitmq.config.spec.ts
```

The test suite covers:
- Circuit breaker state transitions
- Failure threshold and reset timeout
- Configuration validation
- Environment variable reading with defaults
- Exponential backoff calculation
- Feature flag behavior
- Configuration constants

## Security

- Passwords are never logged
- Connection URIs are constructed securely
- TLS support can be added via environment variables (future enhancement)

## Next Steps

After creating this configuration module, the next tasks are:

1. Create RabbitMQ module with exchange and queue declarations
2. Implement publisher service for message publishing
3. Implement consumer service for message consumption
4. Add health check endpoint with circuit breaker status
5. Add Prometheus metrics for circuit breaker state
