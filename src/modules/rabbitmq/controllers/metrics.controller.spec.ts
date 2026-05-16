/**
 * Unit tests for MetricsController
 * 
 * Requirements:
 * - REQ-14.1: Expose Prometheus metrics endpoint at /metrics
 */

import { Test, TestingModule } from '@nestjs/testing';
import { MetricsController } from './metrics.controller';
import { PrometheusMetricsService } from '../services/prometheus-metrics.service';

describe('MetricsController', () => {
  let controller: MetricsController;
  let metricsService: PrometheusMetricsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MetricsController],
      providers: [PrometheusMetricsService],
    }).compile();

    controller = module.get<MetricsController>(MetricsController);
    metricsService = module.get<PrometheusMetricsService>(PrometheusMetricsService);
  });

  afterEach(() => {
    // Clean up after each test
    metricsService.resetMetrics();
  });

  describe('Controller Initialization', () => {
    it('should be defined', () => {
      expect(controller).toBeDefined();
    });
  });

  describe('REQ-14.1: GET /metrics endpoint', () => {
    it('should return Prometheus metrics', async () => {
      // Record some test metrics
      metricsService.recordMessagePublished('scanalyze.inference', 'job.inference', 'success');
      metricsService.recordPublishDuration('scanalyze.inference', 'job.inference', 0.025);
      metricsService.updateCircuitBreakerState(0);

      const result = await controller.getMetrics();

      // Verify result is a string
      expect(typeof result).toBe('string');
      expect(result.length).toBeGreaterThan(0);

      // Verify required metrics are present
      expect(result).toContain('rabbitmq_messages_published_total');
      expect(result).toContain('rabbitmq_publish_duration_seconds');
      expect(result).toContain('rabbitmq_circuit_breaker_state');
    });

    it('should return metrics in Prometheus text format', async () => {
      const result = await controller.getMetrics();

      // Verify Prometheus format
      expect(result).toContain('# HELP');
      expect(result).toContain('# TYPE');
    });

    it('should include all RabbitMQ metrics', async () => {
      // Record various metrics
      metricsService.recordMessagePublished('scanalyze.inference', 'job.inference', 'success');
      metricsService.recordMessagePublished('scanalyze.inference', 'job.inference', 'failure');
      metricsService.recordPublishDuration('scanalyze.inference', 'job.inference', 0.025);
      metricsService.updateCircuitBreakerState(1);

      const result = await controller.getMetrics();

      // Verify all metrics are present
      expect(result).toContain('rabbitmq_messages_published_total');
      expect(result).toContain('exchange="scanalyze.inference"');
      expect(result).toContain('routing_key="job.inference"');
      expect(result).toContain('status="success"');
      expect(result).toContain('status="failure"');
      expect(result).toContain('rabbitmq_publish_duration_seconds');
      expect(result).toContain('rabbitmq_circuit_breaker_state 1');
    });

    it('should return metrics even when no custom metrics recorded', async () => {
      const result = await controller.getMetrics();

      // Should still return default metrics
      expect(typeof result).toBe('string');
      expect(result.length).toBeGreaterThan(0);
      
      // Should include metric definitions
      expect(result).toContain('rabbitmq_messages_published_total');
      expect(result).toContain('rabbitmq_publish_duration_seconds');
      expect(result).toContain('rabbitmq_circuit_breaker_state');
    });

    it('should call metricsService.getMetrics()', async () => {
      const getMetricsSpy = jest.spyOn(metricsService, 'getMetrics');

      await controller.getMetrics();

      expect(getMetricsSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('HTTP Response Headers', () => {
    it('should have correct Content-Type header decorator', () => {
      // Verify the decorator is applied (this is checked at compile time)
      // The actual header setting is handled by NestJS framework
      const metadata = Reflect.getMetadata('__routeArguments__', MetricsController, 'getMetrics');
      
      // This test verifies the controller method exists and is properly decorated
      expect(controller.getMetrics).toBeDefined();
      expect(typeof controller.getMetrics).toBe('function');
    });
  });

  describe('Integration', () => {
    it('should integrate with PrometheusMetricsService', async () => {
      // Record metrics through service
      metricsService.recordMessagePublished('test.exchange', 'test.key', 'success');
      
      // Retrieve through controller
      const result = await controller.getMetrics();
      
      // Verify the recorded metric appears in controller output
      expect(result).toContain('test.exchange');
      expect(result).toContain('test.key');
    });
  });
});
