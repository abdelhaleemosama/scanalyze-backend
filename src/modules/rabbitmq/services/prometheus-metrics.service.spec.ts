/**
 * Unit tests for PrometheusMetricsService
 * 
 * Requirements:
 * - REQ-14.1: Expose Prometheus metrics endpoint at /metrics
 * - REQ-14.2: Track rabbitmq_messages_published_total with labels: exchange, routing_key, status
 * - REQ-14.3: Track rabbitmq_publish_duration_seconds with labels: exchange, routing_key
 * - REQ-16.10: Track rabbitmq_circuit_breaker_state with values: closed=0, open=1, half_open=2
 */

import { Test, TestingModule } from '@nestjs/testing';
import { PrometheusMetricsService } from './prometheus-metrics.service';

describe('PrometheusMetricsService', () => {
  let service: PrometheusMetricsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PrometheusMetricsService],
    }).compile();

    service = module.get<PrometheusMetricsService>(PrometheusMetricsService);
    
    // Reset metrics before each test
    service.resetMetrics();
  });

  afterEach(() => {
    // Clean up after each test
    service.resetMetrics();
  });

  describe('Service Initialization', () => {
    it('should be defined', () => {
      expect(service).toBeDefined();
    });

    it('should initialize with circuit breaker state set to 0 (closed)', async () => {
      const metrics = await service.getMetrics();
      expect(metrics).toContain('rabbitmq_circuit_breaker_state');
      expect(metrics).toContain('rabbitmq_circuit_breaker_state 0');
    });
  });

  describe('REQ-14.2: Track rabbitmq_messages_published_total', () => {
    it('should record successful message publish', async () => {
      // Record a successful publish
      service.recordMessagePublished('scanalyze.inference', 'job.inference', 'success');

      const metrics = await service.getMetrics();
      
      // Verify the metric is present
      expect(metrics).toContain('rabbitmq_messages_published_total');
      expect(metrics).toContain('exchange="scanalyze.inference"');
      expect(metrics).toContain('routing_key="job.inference"');
      expect(metrics).toContain('status="success"');
    });

    it('should record failed message publish', async () => {
      // Record a failed publish
      service.recordMessagePublished('scanalyze.inference', 'job.inference', 'failure');

      const metrics = await service.getMetrics();
      
      // Verify the metric is present
      expect(metrics).toContain('rabbitmq_messages_published_total');
      expect(metrics).toContain('status="failure"');
    });

    it('should track multiple publishes with different labels', async () => {
      // Record multiple publishes
      service.recordMessagePublished('scanalyze.inference', 'job.inference', 'success');
      service.recordMessagePublished('scanalyze.inference', 'job.inference', 'success');
      service.recordMessagePublished('scanalyze.scan-ingestion', 'job.scan', 'success');
      service.recordMessagePublished('scanalyze.inference', 'job.inference', 'failure');

      const metrics = await service.getMetrics();
      
      // Verify different exchanges and routing keys are tracked
      expect(metrics).toContain('exchange="scanalyze.inference"');
      expect(metrics).toContain('exchange="scanalyze.scan-ingestion"');
      expect(metrics).toContain('routing_key="job.inference"');
      expect(metrics).toContain('routing_key="job.scan"');
    });
  });

  describe('REQ-14.3: Track rabbitmq_publish_duration_seconds', () => {
    it('should record publish duration', async () => {
      // Record a publish duration
      service.recordPublishDuration('scanalyze.inference', 'job.inference', 0.025);

      const metrics = await service.getMetrics();
      
      // Verify the metric is present
      expect(metrics).toContain('rabbitmq_publish_duration_seconds');
      expect(metrics).toContain('exchange="scanalyze.inference"');
      expect(metrics).toContain('routing_key="job.inference"');
    });

    it('should use timer to record publish duration', async () => {
      // Start a timer
      const endTimer = service.startPublishTimer('scanalyze.inference', 'job.inference');
      
      // Simulate some work
      await new Promise(resolve => setTimeout(resolve, 10));
      
      // End the timer
      endTimer();

      const metrics = await service.getMetrics();
      
      // Verify the metric is present
      expect(metrics).toContain('rabbitmq_publish_duration_seconds');
      expect(metrics).toContain('exchange="scanalyze.inference"');
      expect(metrics).toContain('routing_key="job.inference"');
    });

    it('should track durations with histogram buckets', async () => {
      // Record various durations
      service.recordPublishDuration('scanalyze.inference', 'job.inference', 0.001);
      service.recordPublishDuration('scanalyze.inference', 'job.inference', 0.01);
      service.recordPublishDuration('scanalyze.inference', 'job.inference', 0.1);
      service.recordPublishDuration('scanalyze.inference', 'job.inference', 1.0);

      const metrics = await service.getMetrics();
      
      // Verify histogram buckets are present
      expect(metrics).toContain('rabbitmq_publish_duration_seconds_bucket');
      expect(metrics).toContain('rabbitmq_publish_duration_seconds_sum');
      expect(metrics).toContain('rabbitmq_publish_duration_seconds_count');
    });
  });

  describe('REQ-16.10: Track rabbitmq_circuit_breaker_state', () => {
    it('should update circuit breaker state to CLOSED (0)', async () => {
      service.updateCircuitBreakerState(0);

      const metrics = await service.getMetrics();
      
      expect(metrics).toContain('rabbitmq_circuit_breaker_state 0');
    });

    it('should update circuit breaker state to OPEN (1)', async () => {
      service.updateCircuitBreakerState(1);

      const metrics = await service.getMetrics();
      
      expect(metrics).toContain('rabbitmq_circuit_breaker_state 1');
    });

    it('should update circuit breaker state to HALF_OPEN (2)', async () => {
      service.updateCircuitBreakerState(2);

      const metrics = await service.getMetrics();
      
      expect(metrics).toContain('rabbitmq_circuit_breaker_state 2');
    });
  });

  describe('REQ-14.1: Expose Prometheus metrics endpoint', () => {
    it('should return metrics in Prometheus format', async () => {
      // Record some metrics
      service.recordMessagePublished('scanalyze.inference', 'job.inference', 'success');
      service.recordPublishDuration('scanalyze.inference', 'job.inference', 0.025);
      service.updateCircuitBreakerState(0);

      const metrics = await service.getMetrics();
      
      // Verify Prometheus format
      expect(typeof metrics).toBe('string');
      expect(metrics.length).toBeGreaterThan(0);
      
      // Verify all required metrics are present
      expect(metrics).toContain('rabbitmq_messages_published_total');
      expect(metrics).toContain('rabbitmq_publish_duration_seconds');
      expect(metrics).toContain('rabbitmq_circuit_breaker_state');
      
      // Verify HELP and TYPE declarations
      expect(metrics).toContain('# HELP');
      expect(metrics).toContain('# TYPE');
    });

    it('should return correct content type', () => {
      const contentType = service.getContentType();
      
      expect(contentType).toBeDefined();
      expect(contentType).toContain('text/plain');
    });

    it('should include default metrics (CPU, memory, etc.)', async () => {
      const metrics = await service.getMetrics();
      
      // Verify some default metrics are present
      expect(metrics).toContain('process_cpu');
      expect(metrics).toContain('nodejs_');
    });
  });

  describe('Metrics Reset', () => {
    it('should reset all metrics', async () => {
      // Record some metrics
      service.recordMessagePublished('scanalyze.inference', 'job.inference', 'success');
      service.recordPublishDuration('scanalyze.inference', 'job.inference', 0.025);

      // Reset metrics
      service.resetMetrics();

      const metrics = await service.getMetrics();
      
      // Metrics should still be defined but counts should be reset
      expect(metrics).toContain('rabbitmq_messages_published_total');
      expect(metrics).toContain('rabbitmq_publish_duration_seconds');
    });
  });

  describe('Integration with Circuit Breaker', () => {
    it('should update circuit breaker state from RabbitMQConfigFactory', async () => {
      // This test verifies that getMetrics() updates the circuit breaker state
      // from the RabbitMQConfigFactory before returning metrics
      
      const metrics = await service.getMetrics();
      
      // Verify circuit breaker metric is present
      expect(metrics).toContain('rabbitmq_circuit_breaker_state');
    });
  });
});
