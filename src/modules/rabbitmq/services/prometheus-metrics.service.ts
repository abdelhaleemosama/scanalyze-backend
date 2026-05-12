/**
 * Prometheus Metrics Service
 * 
 * This service provides Prometheus metrics for RabbitMQ operations.
 * 
 * Requirements:
 * - REQ-14.1: Expose Prometheus metrics endpoint at /metrics
 * - REQ-14.2: Track rabbitmq_messages_published_total with labels: exchange, routing_key, status
 * - REQ-14.3: Track rabbitmq_publish_duration_seconds with labels: exchange, routing_key
 * - REQ-16.10: Track rabbitmq_circuit_breaker_state with values: closed=0, open=1, half_open=2
 */

import { Injectable, Logger } from '@nestjs/common';
import { Counter, Histogram, Gauge, Registry, collectDefaultMetrics } from 'prom-client';
import { RabbitMQConfigFactory } from '../rabbitmq.config';

@Injectable()
export class PrometheusMetricsService {
  private readonly logger = new Logger(PrometheusMetricsService.name);
  private readonly registry: Registry;

  // Requirement 14.2: Track rabbitmq_messages_published_total with labels: exchange, routing_key, status
  private readonly messagesPublishedCounter: Counter<string>;

  // Requirement 14.3: Track rabbitmq_publish_duration_seconds with labels: exchange, routing_key
  private readonly publishDurationHistogram: Histogram<string>;

  // Requirement 16.10: Track rabbitmq_circuit_breaker_state with values: closed=0, open=1, half_open=2
  private readonly circuitBreakerStateGauge: Gauge<string>;

  constructor() {
    // Create a new registry for Prometheus metrics
    this.registry = new Registry();

    // Collect default metrics (CPU, memory, etc.)
    collectDefaultMetrics({ register: this.registry });

    // Initialize rabbitmq_messages_published_total counter
    // Requirement 14.2: Labels: exchange, routing_key, status
    this.messagesPublishedCounter = new Counter({
      name: 'rabbitmq_messages_published_total',
      help: 'Total number of messages published to RabbitMQ',
      labelNames: ['exchange', 'routing_key', 'status'],
      registers: [this.registry],
    });

    // Initialize rabbitmq_publish_duration_seconds histogram
    // Requirement 14.3: Labels: exchange, routing_key
    this.publishDurationHistogram = new Histogram({
      name: 'rabbitmq_publish_duration_seconds',
      help: 'Duration of RabbitMQ message publishing operations in seconds',
      labelNames: ['exchange', 'routing_key'],
      buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 2, 5], // Buckets in seconds
      registers: [this.registry],
    });

    // Initialize rabbitmq_circuit_breaker_state gauge
    // Requirement 16.10: Values: closed=0, open=1, half_open=2
    this.circuitBreakerStateGauge = new Gauge({
      name: 'rabbitmq_circuit_breaker_state',
      help: 'Current state of the RabbitMQ circuit breaker (closed=0, open=1, half_open=2)',
      registers: [this.registry],
    });

    // Initialize circuit breaker state to 0 (closed)
    this.circuitBreakerStateGauge.set(0);

    this.logger.log('Prometheus metrics service initialized');
  }

  /**
   * Record a message publish operation
   * 
   * Requirement 14.2: Track rabbitmq_messages_published_total with labels: exchange, routing_key, status
   * 
   * @param exchange - The exchange name
   * @param routingKey - The routing key
   * @param status - The status of the publish operation ('success' or 'failure')
   */
  recordMessagePublished(exchange: string, routingKey: string, status: 'success' | 'failure'): void {
    this.messagesPublishedCounter.inc({
      exchange,
      routing_key: routingKey,
      status,
    });
  }

  /**
   * Record the duration of a message publish operation
   * 
   * Requirement 14.3: Track rabbitmq_publish_duration_seconds with labels: exchange, routing_key
   * 
   * @param exchange - The exchange name
   * @param routingKey - The routing key
   * @param durationSeconds - The duration in seconds
   */
  recordPublishDuration(exchange: string, routingKey: string, durationSeconds: number): void {
    this.publishDurationHistogram.observe(
      {
        exchange,
        routing_key: routingKey,
      },
      durationSeconds,
    );
  }

  /**
   * Start timing a publish operation
   * Returns a function that when called will record the duration
   * 
   * @param exchange - The exchange name
   * @param routingKey - The routing key
   * @returns A function to call when the operation completes
   */
  startPublishTimer(exchange: string, routingKey: string): () => void {
    const end = this.publishDurationHistogram.startTimer({
      exchange,
      routing_key: routingKey,
    });
    return end;
  }

  /**
   * Update the circuit breaker state metric
   * 
   * Requirement 16.10: Track rabbitmq_circuit_breaker_state with values: closed=0, open=1, half_open=2
   * 
   * @param state - The circuit breaker state value (0=closed, 1=open, 2=half_open)
   */
  updateCircuitBreakerState(state: number): void {
    this.circuitBreakerStateGauge.set(state);
  }

  /**
   * Get metrics in Prometheus format
   * 
   * Requirement 14.1: Expose Prometheus metrics endpoint at /metrics
   * 
   * @returns Prometheus-formatted metrics string
   */
  async getMetrics(): Promise<string> {
    // Update circuit breaker state before returning metrics
    const circuitBreaker = RabbitMQConfigFactory.getCircuitBreaker();
    const stateValue = circuitBreaker.getStateValue();
    this.updateCircuitBreakerState(stateValue);

    return this.registry.metrics();
  }

  /**
   * Get the content type for Prometheus metrics
   * 
   * @returns The content type string
   */
  getContentType(): string {
    return this.registry.contentType;
  }

  /**
   * Reset all metrics (useful for testing)
   */
  resetMetrics(): void {
    this.registry.resetMetrics();
    this.logger.log('All metrics have been reset');
  }
}
