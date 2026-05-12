/**
 * DLQ Admin Controller Tests
 * 
 * Unit tests for the DLQ Admin Controller.
 * Tests all REST API endpoints for DLQ management operations.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { DLQAdminController } from './dlq-admin.controller';
import { DLQAdminService } from '../services/dlq-admin.service';

describe('DLQAdminController', () => {
  let controller: DLQAdminController;
  let service: DLQAdminService;

  const mockDLQAdminService = {
    getDLQStats: jest.fn(),
    listDLQMessages: jest.fn(),
    inspectMessage: jest.fn(),
    retryMessage: jest.fn(),
    purgeDLQ: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DLQAdminController],
      providers: [
        {
          provide: DLQAdminService,
          useValue: mockDLQAdminService,
        },
      ],
    }).compile();

    controller = module.get<DLQAdminController>(DLQAdminController);
    service = module.get<DLQAdminService>(DLQAdminService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getDLQStats', () => {
    it('should return DLQ statistics', async () => {
      const mockStats = [
        {
          queue: 'inference.jobs.dlq',
          messageCount: 5,
          consumerCount: 0,
          alertThresholdExceeded: false,
        },
        {
          queue: 'scan-ingestion.jobs.dlq',
          messageCount: 15,
          consumerCount: 0,
          alertThresholdExceeded: true,
        },
      ];

      mockDLQAdminService.getDLQStats.mockResolvedValue(mockStats);

      const result = await controller.getDLQStats();

      expect(result).toEqual(mockStats);
      expect(service.getDLQStats).toHaveBeenCalledTimes(1);
    });

    it('should handle errors when retrieving stats', async () => {
      const error = new Error('Failed to retrieve stats');
      mockDLQAdminService.getDLQStats.mockRejectedValue(error);

      await expect(controller.getDLQStats()).rejects.toThrow(error);
    });
  });

  describe('listDLQMessages', () => {
    it('should list messages from a DLQ with default limit', async () => {
      const queueName = 'inference.jobs.dlq';
      const mockMessages = [
        {
          messageId: 'msg-1',
          queue: queueName,
          content: { jobId: 'job-1' },
          properties: {
            contentType: 'application/json',
            correlationId: 'corr-1',
          },
          deliveryTag: 1,
        },
      ];

      mockDLQAdminService.listDLQMessages.mockResolvedValue(mockMessages);

      const result = await controller.listDLQMessages(queueName);

      expect(result).toEqual(mockMessages);
      expect(service.listDLQMessages).toHaveBeenCalledWith(queueName, 100);
    });

    it('should list messages with custom limit', async () => {
      const queueName = 'inference.jobs.dlq';
      const limit = 50;
      const mockMessages = [];

      mockDLQAdminService.listDLQMessages.mockResolvedValue(mockMessages);

      const result = await controller.listDLQMessages(queueName, limit);

      expect(result).toEqual(mockMessages);
      expect(service.listDLQMessages).toHaveBeenCalledWith(queueName, limit);
    });

    it('should cap limit at 1000', async () => {
      const queueName = 'inference.jobs.dlq';
      const limit = 5000;
      const mockMessages = [];

      mockDLQAdminService.listDLQMessages.mockResolvedValue(mockMessages);

      const result = await controller.listDLQMessages(queueName, limit);

      expect(result).toEqual(mockMessages);
      expect(service.listDLQMessages).toHaveBeenCalledWith(queueName, 1000);
    });

    it('should handle errors when listing messages', async () => {
      const queueName = 'inference.jobs.dlq';
      const error = new Error('Failed to list messages');
      mockDLQAdminService.listDLQMessages.mockRejectedValue(error);

      await expect(controller.listDLQMessages(queueName)).rejects.toThrow(error);
    });
  });

  describe('inspectMessage', () => {
    it('should inspect a specific message', async () => {
      const queueName = 'inference.jobs.dlq';
      const messageId = 'msg-123';
      const mockMessage = {
        messageId,
        queue: queueName,
        content: { jobId: 'job-1', scanId: 'scan-1' },
        properties: {
          contentType: 'application/json',
          correlationId: 'corr-1',
        },
        deathInfo: [
          {
            reason: 'rejected',
            queue: 'inference.jobs',
            time: new Date(),
            exchange: 'scanalyze.inference',
            routingKeys: ['job.inference'],
            count: 1,
          },
        ],
        deliveryTag: 1,
      };

      mockDLQAdminService.inspectMessage.mockResolvedValue(mockMessage);

      const result = await controller.inspectMessage(messageId, queueName);

      expect(result).toEqual(mockMessage);
      expect(service.inspectMessage).toHaveBeenCalledWith(queueName, messageId);
    });

    it('should handle message not found', async () => {
      const queueName = 'inference.jobs.dlq';
      const messageId = 'non-existent';
      const error = new Error('Message not found');
      mockDLQAdminService.inspectMessage.mockRejectedValue(error);

      await expect(controller.inspectMessage(messageId, queueName)).rejects.toThrow(error);
    });
  });

  describe('retryMessage', () => {
    it('should retry a message successfully', async () => {
      const queueName = 'inference.jobs.dlq';
      const messageId = 'msg-123';
      const mockResult = {
        success: true,
        messageId,
      };

      mockDLQAdminService.retryMessage.mockResolvedValue(mockResult);

      const result = await controller.retryMessage(messageId, queueName);

      expect(result).toEqual(mockResult);
      expect(service.retryMessage).toHaveBeenCalledWith(queueName, messageId);
    });

    it('should handle retry failure', async () => {
      const queueName = 'inference.jobs.dlq';
      const messageId = 'msg-123';
      const mockResult = {
        success: false,
        messageId,
        error: 'Failed to republish message',
      };

      mockDLQAdminService.retryMessage.mockResolvedValue(mockResult);

      const result = await controller.retryMessage(messageId, queueName);

      expect(result).toEqual(mockResult);
      expect(result.success).toBe(false);
    });

    it('should handle message not found during retry', async () => {
      const queueName = 'inference.jobs.dlq';
      const messageId = 'non-existent';
      const error = new Error('Message not found');
      mockDLQAdminService.retryMessage.mockRejectedValue(error);

      await expect(controller.retryMessage(messageId, queueName)).rejects.toThrow(error);
    });
  });

  describe('purgeDLQ', () => {
    it('should purge a DLQ successfully', async () => {
      const queueName = 'inference.jobs.dlq';
      const mockResult = {
        success: true,
        messagesPurged: 15,
        queue: queueName,
      };

      mockDLQAdminService.purgeDLQ.mockResolvedValue(mockResult);

      const result = await controller.purgeDLQ(queueName);

      expect(result).toEqual(mockResult);
      expect(service.purgeDLQ).toHaveBeenCalledWith(queueName);
    });

    it('should handle purge failure', async () => {
      const queueName = 'inference.jobs.dlq';
      const mockResult = {
        success: false,
        queue: queueName,
        error: 'Queue not found',
      };

      mockDLQAdminService.purgeDLQ.mockResolvedValue(mockResult);

      const result = await controller.purgeDLQ(queueName);

      expect(result).toEqual(mockResult);
      expect(result.success).toBe(false);
    });

    it('should handle errors during purge', async () => {
      const queueName = 'inference.jobs.dlq';
      const error = new Error('Failed to purge queue');
      mockDLQAdminService.purgeDLQ.mockRejectedValue(error);

      await expect(controller.purgeDLQ(queueName)).rejects.toThrow(error);
    });
  });
});
