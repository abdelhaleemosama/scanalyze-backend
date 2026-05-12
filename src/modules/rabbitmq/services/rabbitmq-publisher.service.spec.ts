/**
 * Unit tests for RabbitMQ Publisher Service
 */

import { Test, TestingModule } from '@nestjs/testing';
import { AmqpConnection } from '@golevelup/nestjs-rabbitmq';
import { RabbitMQPublisherService } from './rabbitmq-publisher.service';
import {
  MessagePriority,
  SourceMode,
  createInferenceJobMessage,
  createScanIngestionMessage,
} from '../schemas/message.schema';
import { RABBITMQ_CONFIG, RabbitMQConfigFactory } from '../rabbitmq.config';

describe('RabbitMQPublisherService', () => {
  let service: RabbitMQPublisherService;
  let amqpConnection: jest.Mocked<AmqpConnection>;

  beforeEach(async () => {
    // Mock AmqpConnection
    const mockAmqpConnection = {
      publish: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RabbitMQPublisherService,
        {
          provide: AmqpConnection,
          useValue: mockAmqpConnection,
        },
      ],
    }).compile();

    service = module.get<RabbitMQPublisherService>(RabbitMQPublisherService);
    amqpConnection = module.get(AmqpConnection);

    // Reset circuit breaker before each test
    RabbitMQConfigFactory.getCircuitBreaker().reset();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('publishInferenceJob', () => {
    it('should successfully publish an inference job message', async () => {
      // Arrange
      const message = createInferenceJobMessage({
        jobId: '123e4567-e89b-12d3-a456-426614174000',
        scanId: '123e4567-e89b-12d3-a456-426614174001',
        caseId: '123e4567-e89b-12d3-a456-426614174002',
        modelVersionId: 'model-v1',
        callbackUrl: 'https://example.com/callback',
        priority: MessagePriority.NORMAL,
        createdBy: 'user-123',
        sourceMode: SourceMode.CLOUD,
        scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
      });

      amqpConnection.publish.mockResolvedValue(undefined);

      // Act
      const result = await service.publishInferenceJob(message);

      // Assert
      expect(result.success).toBe(true);
      expect(result.messageId).toBe(message.jobId);
      expect(result.correlationId).toBeDefined();
      expect(amqpConnection.publish).toHaveBeenCalledTimes(1);
      expect(amqpConnection.publish).toHaveBeenCalledWith(
        RABBITMQ_CONFIG.INFERENCE_EXCHANGE,
        RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE,
        expect.objectContaining({
          jobId: message.jobId,
          scanId: message.scanId,
          correlationId: expect.any(String),
        }),
        expect.objectContaining({
          persistent: true,
          contentType: 'application/json',
          messageId: message.jobId,
          timestamp: expect.any(Number),
          appId: 'scanalyze-backend',
          priority: RABBITMQ_CONFIG.PRIORITY_NORMAL,
          correlationId: expect.any(String),
        }),
      );
    });

    it('should map priority values correctly', async () => {
      // Test urgent priority
      const urgentMessage = createInferenceJobMessage({
        jobId: '123e4567-e89b-12d3-a456-426614174000',
        scanId: '123e4567-e89b-12d3-a456-426614174001',
        caseId: '123e4567-e89b-12d3-a456-426614174002',
        modelVersionId: 'model-v1',
        callbackUrl: 'https://example.com/callback',
        priority: MessagePriority.URGENT,
        createdBy: 'user-123',
        sourceMode: SourceMode.CLOUD,
        scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
      });

      amqpConnection.publish.mockResolvedValue(undefined);

      await service.publishInferenceJob(urgentMessage);

      expect(amqpConnection.publish).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(String),
        expect.any(Object),
        expect.objectContaining({
          priority: RABBITMQ_CONFIG.PRIORITY_URGENT, // 10
        }),
      );

      // Test low priority
      const lowMessage = createInferenceJobMessage({
        jobId: '123e4567-e89b-12d3-a456-426614174003',
        scanId: '123e4567-e89b-12d3-a456-426614174004',
        caseId: '123e4567-e89b-12d3-a456-426614174005',
        modelVersionId: 'model-v1',
        callbackUrl: 'https://example.com/callback',
        priority: MessagePriority.LOW,
        createdBy: 'user-123',
        sourceMode: SourceMode.CLOUD,
        scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
      });

      await service.publishInferenceJob(lowMessage);

      expect(amqpConnection.publish).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(String),
        expect.any(Object),
        expect.objectContaining({
          priority: RABBITMQ_CONFIG.PRIORITY_LOW, // 1
        }),
      );
    });

    it('should fail validation for invalid message', async () => {
      // Arrange - message with invalid schema version
      const invalidMessage: any = {
        schemaVersion: '2.0', // Invalid version
        jobId: '123e4567-e89b-12d3-a456-426614174000',
        scanId: '123e4567-e89b-12d3-a456-426614174001',
        caseId: '123e4567-e89b-12d3-a456-426614174002',
        modelVersionId: 'model-v1',
        callbackUrl: 'https://example.com/callback',
        priority: MessagePriority.NORMAL,
        createdAt: new Date().toISOString(),
        createdBy: 'user-123',
        metadata: {},
        sourceMode: SourceMode.CLOUD,
        scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
      };

      // Act
      const result = await service.publishInferenceJob(invalidMessage);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('validation failed');
      expect(amqpConnection.publish).not.toHaveBeenCalled();
    });

    it('should retry on transient failures with exponential backoff', async () => {
      // Arrange
      const message = createInferenceJobMessage({
        jobId: '123e4567-e89b-12d3-a456-426614174000',
        scanId: '123e4567-e89b-12d3-a456-426614174001',
        caseId: '123e4567-e89b-12d3-a456-426614174002',
        modelVersionId: 'model-v1',
        callbackUrl: 'https://example.com/callback',
        priority: MessagePriority.NORMAL,
        createdBy: 'user-123',
        sourceMode: SourceMode.CLOUD,
        scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
      });

      // Fail first two attempts, succeed on third
      amqpConnection.publish
        .mockRejectedValueOnce(new Error('Connection timeout'))
        .mockRejectedValueOnce(new Error('Connection timeout'))
        .mockResolvedValueOnce(undefined);

      // Act
      const result = await service.publishInferenceJob(message);

      // Assert
      expect(result.success).toBe(true);
      expect(result.retryAttempts).toBe(2); // 2 retries before success
      expect(amqpConnection.publish).toHaveBeenCalledTimes(3);
    }, 10000); // Increase timeout for retry delays

    it('should fail after max retries exhausted', async () => {
      // Arrange
      const message = createInferenceJobMessage({
        jobId: '123e4567-e89b-12d3-a456-426614174000',
        scanId: '123e4567-e89b-12d3-a456-426614174001',
        caseId: '123e4567-e89b-12d3-a456-426614174002',
        modelVersionId: 'model-v1',
        callbackUrl: 'https://example.com/callback',
        priority: MessagePriority.NORMAL,
        createdBy: 'user-123',
        sourceMode: SourceMode.CLOUD,
        scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
      });

      // Fail all attempts
      amqpConnection.publish.mockRejectedValue(new Error('Connection failed'));

      // Act
      const result = await service.publishInferenceJob(message, { maxRetries: 2 });

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Failed to publish');
      expect(result.retryAttempts).toBe(2);
      expect(amqpConnection.publish).toHaveBeenCalledTimes(3); // Initial + 2 retries
    }, 10000);

    it('should not publish when circuit breaker is open', async () => {
      // Arrange
      const message = createInferenceJobMessage({
        jobId: '123e4567-e89b-12d3-a456-426614174000',
        scanId: '123e4567-e89b-12d3-a456-426614174001',
        caseId: '123e4567-e89b-12d3-a456-426614174002',
        modelVersionId: 'model-v1',
        callbackUrl: 'https://example.com/callback',
        priority: MessagePriority.NORMAL,
        createdBy: 'user-123',
        sourceMode: SourceMode.CLOUD,
        scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
      });

      // Open circuit breaker by recording failures
      const circuitBreaker = RabbitMQConfigFactory.getCircuitBreaker();
      for (let i = 0; i < 5; i++) {
        circuitBreaker.recordFailure(new Error('Connection failed'));
      }

      // Act
      const result = await service.publishInferenceJob(message);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('Circuit breaker is OPEN');
      expect(amqpConnection.publish).not.toHaveBeenCalled();
    });
  });

  describe('publishScanIngestionJob', () => {
    it('should successfully publish a scan ingestion message', async () => {
      // Arrange
      const message = createScanIngestionMessage({
        scanId: '123e4567-e89b-12d3-a456-426614174000',
        uploadedBy: 'user-123',
        fileSize: 1024000,
        fileCount: 10,
        priority: MessagePriority.NORMAL,
      });

      amqpConnection.publish.mockResolvedValue(undefined);

      // Act
      const result = await service.publishScanIngestionJob(message);

      // Assert
      expect(result.success).toBe(true);
      expect(result.messageId).toBe(message.scanId);
      expect(result.correlationId).toBeDefined();
      expect(amqpConnection.publish).toHaveBeenCalledTimes(1);
      expect(amqpConnection.publish).toHaveBeenCalledWith(
        RABBITMQ_CONFIG.SCAN_INGESTION_EXCHANGE,
        RABBITMQ_CONFIG.ROUTING_KEY_SCAN,
        expect.objectContaining({
          scanId: message.scanId,
          uploadedBy: message.uploadedBy,
          correlationId: expect.any(String),
        }),
        expect.objectContaining({
          persistent: true,
          contentType: 'application/json',
          messageId: message.scanId,
          timestamp: expect.any(Number),
          appId: 'scanalyze-backend',
          priority: RABBITMQ_CONFIG.PRIORITY_NORMAL,
          correlationId: expect.any(String),
        }),
      );
    });

    it('should fail validation for invalid scan ingestion message', async () => {
      // Arrange - message with invalid fileCount
      const invalidMessage: any = {
        schemaVersion: '1.0',
        scanId: '123e4567-e89b-12d3-a456-426614174000',
        uploadedBy: 'user-123',
        uploadedAt: new Date().toISOString(),
        fileSize: 1024000,
        fileCount: -1, // Invalid: must be positive
        priority: MessagePriority.NORMAL,
      };

      // Act
      const result = await service.publishScanIngestionJob(invalidMessage);

      // Assert
      expect(result.success).toBe(false);
      expect(result.error).toContain('validation failed');
      expect(amqpConnection.publish).not.toHaveBeenCalled();
    });
  });

  describe('getCircuitBreakerState', () => {
    it('should return circuit breaker state information', () => {
      // Act
      const state = service.getCircuitBreakerState();

      // Assert
      expect(state).toHaveProperty('state');
      expect(state).toHaveProperty('stateValue');
      expect(state).toHaveProperty('failureCount');
      expect(state).toHaveProperty('lastFailureTime');
    });
  });
});
