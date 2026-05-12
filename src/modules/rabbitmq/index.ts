/**
 * RabbitMQ Module Exports
 * 
 * This module provides RabbitMQ configuration and utilities for the Scanalyze backend.
 */

export {
  RabbitMQConfigFactory,
  RabbitMQCircuitBreaker,
  CircuitBreakerState,
  RABBITMQ_CONFIG,
} from './rabbitmq.config';

export {
  RabbitMQPublisherService,
  PublishOptions,
  PublishResult,
} from './services/rabbitmq-publisher.service';

export { RabbitmqModule } from './rabbitmq.module';

export * from './schemas/message.schema';
