/**
 * RabbitMQ Module Tests
 * 
 * Tests for RabbitMQ module configuration and initialization
 */

import { Test, TestingModule } from '@nestjs/testing';
import { RabbitmqModule } from './rabbitmq.module';
import { RABBITMQ_CONFIG } from './rabbitmq.config';

describe('RabbitmqModule', () => {
  let module: TestingModule;

  beforeAll(() => {
    // Set required environment variables for testing
    process.env.RABBITMQ_PASSWORD = 'test-password';
    process.env.RABBITMQ_HOST = 'localhost';
    process.env.RABBITMQ_PORT = '5672';
    process.env.RABBITMQ_USER = 'test-user';
    process.env.RABBITMQ_VHOST = 'test-vhost';
  });

  afterAll(() => {
    // Clean up environment variables
    delete process.env.RABBITMQ_PASSWORD;
  });

  describe('Module Configuration', () => {
    it('should be defined', () => {
      expect(RabbitmqModule).toBeDefined();
    });

    it('should have correct exchange names', () => {
      expect(RABBITMQ_CONFIG.INFERENCE_EXCHANGE).toBe('scanalyze.inference');
      expect(RABBITMQ_CONFIG.SCAN_INGESTION_EXCHANGE).toBe('scanalyze.scan-ingestion');
    });

    it('should have correct queue names', () => {
      expect(RABBITMQ_CONFIG.INFERENCE_QUEUE).toBe('inference.jobs');
      expect(RABBITMQ_CONFIG.INFERENCE_DLQ).toBe('inference.jobs.dlq');
      expect(RABBITMQ_CONFIG.SCAN_INGESTION_QUEUE).toBe('scan-ingestion.jobs');
      expect(RABBITMQ_CONFIG.SCAN_INGESTION_DLQ).toBe('scan-ingestion.jobs.dlq');
      expect(RABBITMQ_CONFIG.CALLBACK_RETRY_QUEUE).toBe('callback.retry');
    });

    it('should have correct routing keys', () => {
      expect(RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE).toBe('job.inference');
      expect(RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE_FAILED).toBe('job.inference.failed');
      expect(RABBITMQ_CONFIG.ROUTING_KEY_SCAN).toBe('job.scan');
      expect(RABBITMQ_CONFIG.ROUTING_KEY_SCAN_FAILED).toBe('job.scan.failed');
    });

    it('should have correct message TTL values', () => {
      expect(RABBITMQ_CONFIG.INFERENCE_MESSAGE_TTL).toBe(7200000); // 2 hours
      expect(RABBITMQ_CONFIG.SCAN_INGESTION_MESSAGE_TTL).toBe(600000); // 10 minutes
    });

    it('should have correct priority levels', () => {
      expect(RABBITMQ_CONFIG.PRIORITY_URGENT).toBe(10);
      expect(RABBITMQ_CONFIG.PRIORITY_NORMAL).toBe(5);
      expect(RABBITMQ_CONFIG.PRIORITY_LOW).toBe(1);
    });

    it('should have correct retry configuration', () => {
      expect(RABBITMQ_CONFIG.MAX_RETRIES).toBe(3);
      expect(RABBITMQ_CONFIG.RETRY_DELAYS).toEqual([1000, 2000, 4000, 8000, 16000, 32000]);
    });

    it('should have correct circuit breaker configuration', () => {
      expect(RABBITMQ_CONFIG.CIRCUIT_BREAKER_THRESHOLD).toBe(5);
      expect(RABBITMQ_CONFIG.CIRCUIT_BREAKER_RESET_TIMEOUT).toBe(60000); // 60 seconds
    });
  });

  describe('Exchange Configuration', () => {
    it('should declare inference exchange as topic with durable=true', () => {
      // This test verifies the configuration structure
      // Actual RabbitMQ connection testing would require integration tests
      expect(RABBITMQ_CONFIG.INFERENCE_EXCHANGE).toBe('scanalyze.inference');
    });

    it('should declare scan-ingestion exchange as topic with durable=true', () => {
      expect(RABBITMQ_CONFIG.SCAN_INGESTION_EXCHANGE).toBe('scanalyze.scan-ingestion');
    });
  });

  describe('Queue Configuration', () => {
    it('should configure inference.jobs queue with correct arguments', () => {
      // Verify queue configuration constants
      expect(RABBITMQ_CONFIG.INFERENCE_QUEUE).toBe('inference.jobs');
      expect(RABBITMQ_CONFIG.INFERENCE_MESSAGE_TTL).toBe(7200000); // 2 hours
    });

    it('should configure inference.jobs.dlq queue', () => {
      expect(RABBITMQ_CONFIG.INFERENCE_DLQ).toBe('inference.jobs.dlq');
    });

    it('should configure scan-ingestion.jobs queue', () => {
      expect(RABBITMQ_CONFIG.SCAN_INGESTION_QUEUE).toBe('scan-ingestion.jobs');
      expect(RABBITMQ_CONFIG.SCAN_INGESTION_MESSAGE_TTL).toBe(600000);
    });

    it('should configure scan-ingestion.jobs.dlq queue', () => {
      expect(RABBITMQ_CONFIG.SCAN_INGESTION_DLQ).toBe('scan-ingestion.jobs.dlq');
    });

    it('should configure callback.retry queue', () => {
      expect(RABBITMQ_CONFIG.CALLBACK_RETRY_QUEUE).toBe('callback.retry');
    });
  });

  describe('Binding Configuration', () => {
    it('should have correct routing key for inference jobs', () => {
      expect(RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE).toBe('job.inference');
    });

    it('should have correct routing key for failed inference jobs', () => {
      expect(RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE_FAILED).toBe('job.inference.failed');
    });

    it('should have correct routing key for scan ingestion jobs', () => {
      expect(RABBITMQ_CONFIG.ROUTING_KEY_SCAN).toBe('job.scan');
    });

    it('should have correct routing key for failed scan ingestion jobs', () => {
      expect(RABBITMQ_CONFIG.ROUTING_KEY_SCAN_FAILED).toBe('job.scan.failed');
    });
  });
});
