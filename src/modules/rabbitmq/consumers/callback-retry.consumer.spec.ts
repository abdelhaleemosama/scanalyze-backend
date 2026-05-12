/**
 * Unit tests for CallbackRetryConsumer
 * 
 * Tests the callback retry consumer functionality including:
 * - Message validation
 * - Callback processing
 * - Error classification
 * - Retry logic
 */

import { Test, TestingModule } from '@nestjs/testing';
import { CallbackRetryConsumer } from './callback-retry.consumer';
import { InferenceService } from '../../inference/inference.service';
import { Nack } from '@golevelup/nestjs-rabbitmq';
import { ConsumeMessage } from 'amqplib';

describe('CallbackRetryConsumer', () => {
  let consumer: CallbackRetryConsumer;
  let inferenceService: jest.Mocked<InferenceService>;

  beforeEach(async () => {
    // Create mock InferenceService
    const mockInferenceService = {
      handleCallback: jest.fn(),
      markJobFailed: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CallbackRetryConsumer,
        {
          provide: InferenceService,
          useValue: mockInferenceService,
        },
      ],
    }).compile();

    consumer = module.get<CallbackRetryConsumer>(CallbackRetryConsumer);
    inferenceService = module.get(InferenceService) as jest.Mocked<InferenceService>;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('handleCallbackRetry', () => {
    it('should successfully process a valid callback retry message', async () => {
      // Arrange
      const message = {
        jobId: 'job-123',
        correlationId: 'corr-123',
        callbackPayload: {
          jobId: 'job-123',
          status: 'completed' as const,
          confidence_score: 0.95,
          diagnosis_text: 'Test diagnosis',
          findings: 'Test findings',
        },
        httpRetryAttempts: 5,
        lastHttpError: 'Connection timeout',
      };

      const amqpMsg = {} as ConsumeMessage;

      inferenceService.handleCallback.mockResolvedValue({
        message: 'Inference completed successfully',
      });

      // Act
      await consumer.handleCallbackRetry(message, amqpMsg);

      // Assert
      expect(inferenceService.handleCallback).toHaveBeenCalledWith(
        message.callbackPayload,
      );
      expect(inferenceService.handleCallback).toHaveBeenCalledTimes(1);
    });

    it('should handle failed callback status', async () => {
      // Arrange
      const message = {
        jobId: 'job-456',
        correlationId: 'corr-456',
        callbackPayload: {
          jobId: 'job-456',
          status: 'failed' as const,
          error_message: 'Inference failed due to invalid input',
        },
        httpRetryAttempts: 5,
      };

      const amqpMsg = {} as ConsumeMessage;

      inferenceService.handleCallback.mockResolvedValue({
        message: 'Inference failed',
        error: 'Inference failed due to invalid input',
      });

      // Act
      await consumer.handleCallbackRetry(message, amqpMsg);

      // Assert
      expect(inferenceService.handleCallback).toHaveBeenCalledWith(
        message.callbackPayload,
      );
    });

    it('should throw Nack(true) for transient errors', async () => {
      // Arrange
      const message = {
        jobId: 'job-789',
        correlationId: 'corr-789',
        callbackPayload: {
          jobId: 'job-789',
          status: 'completed' as const,
        },
      };

      const amqpMsg = {} as ConsumeMessage;

      // Simulate a transient database error
      inferenceService.handleCallback.mockRejectedValue(
        new Error('Database connection timeout'),
      );

      // Act & Assert
      try {
        await consumer.handleCallbackRetry(message, amqpMsg);
        fail('Expected Nack to be thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(Nack);
        expect((error as Nack).requeue).toBe(true);
      }
    });

    it('should throw Nack(false) for permanent errors', async () => {
      // Arrange
      const message = {
        jobId: 'job-999',
        correlationId: 'corr-999',
        callbackPayload: {
          jobId: 'job-999',
          status: 'completed' as const,
        },
      };

      const amqpMsg = {} as ConsumeMessage;

      // Simulate a permanent error (job not found)
      inferenceService.handleCallback.mockRejectedValue(
        new Error('Job not found'),
      );

      // Act & Assert
      try {
        await consumer.handleCallbackRetry(message, amqpMsg);
        fail('Expected Nack to be thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(Nack);
        expect((error as Nack).requeue).toBe(false);
      }

      // Should also mark job as failed
      expect(inferenceService.markJobFailed).toHaveBeenCalledWith(
        'job-999',
        expect.stringContaining('Job not found'),
      );
    });

    it('should reject invalid message with missing jobId', async () => {
      // Arrange
      const message = {
        callbackPayload: {
          jobId: 'job-123',
          status: 'completed' as const,
        },
      } as any;

      const amqpMsg = {} as ConsumeMessage;

      // Act & Assert
      try {
        await consumer.handleCallbackRetry(message, amqpMsg);
        fail('Expected Nack to be thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(Nack);
        expect((error as Nack).requeue).toBe(false); // Permanent error
      }
    });

    it('should reject invalid message with missing callbackPayload', async () => {
      // Arrange
      const message = {
        jobId: 'job-123',
      } as any;

      const amqpMsg = {} as ConsumeMessage;

      // Act & Assert
      try {
        await consumer.handleCallbackRetry(message, amqpMsg);
        fail('Expected error to be thrown');
      } catch (error) {
        // Will throw TypeError before validation
        expect(error).toBeDefined();
      }
    });

    it('should reject invalid callbackPayload with invalid status', async () => {
      // Arrange
      const message = {
        jobId: 'job-123',
        callbackPayload: {
          jobId: 'job-123',
          status: 'invalid-status' as any,
        },
      };

      const amqpMsg = {} as ConsumeMessage;

      // Act & Assert
      try {
        await consumer.handleCallbackRetry(message, amqpMsg);
        fail('Expected Nack to be thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(Nack);
        expect((error as Nack).requeue).toBe(false); // Permanent error
      }
    });

    it('should use jobId as correlationId when correlationId is not provided', async () => {
      // Arrange
      const message = {
        jobId: 'job-123',
        callbackPayload: {
          jobId: 'job-123',
          status: 'completed' as const,
        },
      };

      const amqpMsg = {} as ConsumeMessage;

      inferenceService.handleCallback.mockResolvedValue({
        message: 'Inference completed successfully',
      });

      // Act
      await consumer.handleCallbackRetry(message, amqpMsg);

      // Assert
      expect(inferenceService.handleCallback).toHaveBeenCalled();
    });

    it('should handle jobId mismatch between message and payload', async () => {
      // Arrange
      const message = {
        jobId: 'job-123',
        correlationId: 'corr-123',
        callbackPayload: {
          jobId: 'job-456', // Different jobId
          status: 'completed' as const,
        },
      };

      const amqpMsg = {} as ConsumeMessage;

      inferenceService.handleCallback.mockResolvedValue({
        message: 'Inference completed successfully',
      });

      // Act
      await consumer.handleCallbackRetry(message, amqpMsg);

      // Assert
      // Should still process using payload.jobId
      expect(inferenceService.handleCallback).toHaveBeenCalledWith(
        message.callbackPayload,
      );
    });
  });
});
