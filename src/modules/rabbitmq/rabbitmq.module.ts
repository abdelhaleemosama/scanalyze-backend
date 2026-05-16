/**
 * RabbitMQ Module
 * 
 * This module configures RabbitMQ integration for the Scanalyze backend.
 * It declares exchanges, queues, and bindings for message routing.
 * 
 * Requirements:
 * - REQ-2.1: RabbitMQ Integration
 * - REQ-2.2: Queue Configuration
 * - REQ-3.1: Dead Letter Queue
 */

import { Module, forwardRef } from '@nestjs/common';
import { RabbitMQModule } from '@golevelup/nestjs-rabbitmq';
import { RabbitMQConfigFactory, RABBITMQ_CONFIG } from './rabbitmq.config';
import { RabbitMQPublisherService } from './services/rabbitmq-publisher.service';
import { DLQAdminService } from './services/dlq-admin.service';
import { PrometheusMetricsService } from './services/prometheus-metrics.service';
import { CallbackRetryConsumer } from './consumers/callback-retry.consumer';
import { ScanIngestionConsumer } from './consumers/scan-ingestion.consumer';
import { DLQAdminController } from './controllers/dlq-admin.controller';
import { MetricsController } from './controllers/metrics.controller';
import { InferenceModule } from '../inference/inference.module';
import { ScanQueueModule } from '../scan-queue/scan-queue.module';
import { LoggingModule } from '../../common/logging';

@Module({
  imports: [
    RabbitMQModule.forRootAsync(RabbitMQModule, {
      useFactory: () => {
        const baseConfig = RabbitMQConfigFactory.createConfig();

        return {
          ...baseConfig,
          // Requirement 2.1: Declare topic exchange "scanalyze.inference" with durable=true
          // Requirement 2.2: Declare topic exchange "scanalyze.scan-ingestion" with durable=true
          exchanges: [
            {
              name: RABBITMQ_CONFIG.INFERENCE_EXCHANGE,
              type: 'topic',
              options: {
                durable: true,
              },
            },
            {
              name: RABBITMQ_CONFIG.SCAN_INGESTION_EXCHANGE,
              type: 'topic',
              options: {
                durable: true,
              },
            },
          ],
          // Requirement 2.3-2.6: Declare queues with appropriate configurations
          queues: [
            // Requirement 2.3: Queue "inference.jobs" with durable=true, x-max-priority=10, x-message-ttl=3600000
            // Requirement 2.9: Configure dead letter exchange and routing key
            {
              name: RABBITMQ_CONFIG.INFERENCE_QUEUE,
              exchange: RABBITMQ_CONFIG.INFERENCE_EXCHANGE,
              routingKey: RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE,
              options: {
                durable: true,
                arguments: {
                  'x-max-priority': 10,
                  'x-message-ttl': RABBITMQ_CONFIG.INFERENCE_MESSAGE_TTL, // 2 hours
                  'x-dead-letter-exchange': RABBITMQ_CONFIG.INFERENCE_EXCHANGE,
                  'x-dead-letter-routing-key': RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE_FAILED,
                },
              },
            },
            // Requirement 2.4: Queue "inference.jobs.dlq" with durable=true
            {
              name: RABBITMQ_CONFIG.INFERENCE_DLQ,
              exchange: RABBITMQ_CONFIG.INFERENCE_EXCHANGE,
              routingKey: RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE_FAILED,
              options: {
                durable: true,
              },
            },
            // Requirement 2.5: Queue "scan-ingestion.jobs" with durable=true
            {
              name: RABBITMQ_CONFIG.SCAN_INGESTION_QUEUE,
              exchange: RABBITMQ_CONFIG.SCAN_INGESTION_EXCHANGE,
              routingKey: RABBITMQ_CONFIG.ROUTING_KEY_SCAN,
              options: {
                durable: true,
                arguments: {
                  'x-message-ttl': RABBITMQ_CONFIG.SCAN_INGESTION_MESSAGE_TTL, // 10 minutes
                  'x-dead-letter-exchange': RABBITMQ_CONFIG.SCAN_INGESTION_EXCHANGE,
                  'x-dead-letter-routing-key': RABBITMQ_CONFIG.ROUTING_KEY_SCAN_FAILED,
                },
              },
            },
            // Requirement 2.6: Queue "scan-ingestion.jobs.dlq" with durable=true
            {
              name: RABBITMQ_CONFIG.SCAN_INGESTION_DLQ,
              exchange: RABBITMQ_CONFIG.SCAN_INGESTION_EXCHANGE,
              routingKey: RABBITMQ_CONFIG.ROUTING_KEY_SCAN_FAILED,
              options: {
                durable: true,
              },
            },
            // Callback retry queue for failed callback attempts
            {
              name: RABBITMQ_CONFIG.CALLBACK_RETRY_QUEUE,
              options: {
                durable: true,
              },
            },
          ],

        };
      },
    }),
    // Import InferenceModule to access InferenceService for callback processing
    // Using forwardRef to avoid circular dependency since InferenceModule may import RabbitmqModule
    forwardRef(() => InferenceModule),
    // Import ScanQueueModule to access DicomProcessorService for scan ingestion consumer
    // Using forwardRef to avoid circular dependency since ScanQueueModule imports RabbitmqModule
    forwardRef(() => ScanQueueModule),
    // Import LoggingModule for structured logging
    LoggingModule,
  ],
  controllers: [DLQAdminController, MetricsController],
  providers: [RabbitMQPublisherService, DLQAdminService, PrometheusMetricsService, CallbackRetryConsumer, ScanIngestionConsumer],
  exports: [RabbitMQModule, RabbitMQPublisherService, DLQAdminService, PrometheusMetricsService],
})
export class RabbitmqModule {}
