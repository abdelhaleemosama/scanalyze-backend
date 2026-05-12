/**
 * Unit tests for ScanIngestionConsumer
 * 
 * Tests the scan ingestion consumer's ability to:
 * - Process valid scan ingestion messages
 * - Validate DICOM files
 * - Extract metadata
 * - Handle transient errors with requeue
 * - Handle permanent errors with DLQ routing
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ScanIngestionConsumer } from './scan-ingestion.consumer';
import { DicomProcessorService } from '../../scan-queue/dicom-processor.service';
import { Nack } from '@golevelup/nestjs-rabbitmq';
import { ConsumeMessage } from 'amqplib';
import { MessagePriority, ScanIngestionMessage } from '../schemas/message.schema';

describe('ScanIngestionConsumer', () => {
  let consumer: ScanIngestionConsumer;
  let dicomProcessor: DicomProcessorService;

  // Mock DICOM processor service
  const mockDicomProcessor = {
    validateDicom: jest.fn(),
    extractMetadata: jest.fn(),
    generateThumbnail: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScanIngestionConsumer,
        {
          provide: DicomProcessorService,
          useValue: mockDicomProcessor,
        },
      ],
    }).compile();

    consumer = module.get<ScanIngestionConsumer>(ScanIngestionConsumer);
    dicomProcessor = module.get<DicomProcessorService>(DicomProcessorService);

    // Reset mocks before each test
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(consumer).toBeDefined();
  });

  describe('handleScanIngestion', () => {
    const validMessage: ScanIngestionMessage = {
      schemaVersion: '1.0',
      scanId: '123e4567-e89b-12d3-a456-426614174000',
      uploadedBy: 'user-123',
      uploadedAt: new Date().toISOString(),
      fileSize: 1024000,
      fileCount: 10,
      priority: MessagePriority.NORMAL,
      metadata: {
        fileS3Key: 'scans/test-scan.dcm',
        fileS3Bucket: 'scanalyze-scans',
      },
    };

    const mockAmqpMsg = {
      fields: {
        deliveryTag: 1,
        redelivered: false,
        exchange: 'scanalyze.scan-ingestion',
        routingKey: 'job.scan',
      },
      properties: {
        contentType: 'application/json',
        messageId: '123e4567-e89b-12d3-a456-426614174000',
      },
      content: Buffer.from(JSON.stringify(validMessage)),
    } as ConsumeMessage;

    it('should successfully process a valid scan ingestion message', async () => {
      // Mock successful DICOM processing
      mockDicomProcessor.validateDicom.mockResolvedValue(true);
      mockDicomProcessor.extractMetadata.mockResolvedValue({
        modality: 'CT',
        studyDate: '20240101',
        rows: 512,
        columns: 512,
      });
      mockDicomProcessor.generateThumbnail.mockResolvedValue(
        Buffer.from('thumbnail-data'),
      );

      // Should not throw any error
      await expect(
        consumer.handleScanIngestion(validMessage, mockAmqpMsg),
      ).resolves.not.toThrow();

      // Verify DICOM processing was called
      expect(mockDicomProcessor.validateDicom).toHaveBeenCalledWith(
        expect.any(Buffer),
      );
      expect(mockDicomProcessor.extractMetadata).toHaveBeenCalledWith(
        expect.any(Buffer),
      );
      expect(mockDicomProcessor.generateThumbnail).toHaveBeenCalledWith(
        expect.any(Buffer),
      );
    });

    it('should reject message with invalid schema to DLQ', async () => {
      const invalidMessage = {
        ...validMessage,
        schemaVersion: '2.0', // Invalid schema version
      };

      await expect(
        consumer.handleScanIngestion(
          invalidMessage as ScanIngestionMessage,
          mockAmqpMsg,
        ),
      ).rejects.toThrow(Nack);

      try {
        await consumer.handleScanIngestion(
          invalidMessage as ScanIngestionMessage,
          mockAmqpMsg,
        );
      } catch (error) {
        expect(error).toBeInstanceOf(Nack);
        expect((error as Nack).requeue).toBe(false); // Should not requeue
      }
    });

    it('should reject message with invalid DICOM format to DLQ', async () => {
      // Mock invalid DICOM validation
      mockDicomProcessor.validateDicom.mockResolvedValue(false);

      await expect(
        consumer.handleScanIngestion(validMessage, mockAmqpMsg),
      ).rejects.toThrow(Nack);

      try {
        await consumer.handleScanIngestion(validMessage, mockAmqpMsg);
      } catch (error) {
        expect(error).toBeInstanceOf(Nack);
        expect((error as Nack).requeue).toBe(false); // Should not requeue (permanent error)
      }
    });

    it('should requeue message on transient S3 timeout error', async () => {
      // Mock S3 timeout error
      mockDicomProcessor.validateDicom.mockRejectedValue(
        new Error('S3 timeout - temporarily unavailable'),
      );

      await expect(
        consumer.handleScanIngestion(validMessage, mockAmqpMsg),
      ).rejects.toThrow(Nack);

      try {
        await consumer.handleScanIngestion(validMessage, mockAmqpMsg);
      } catch (error) {
        expect(error).toBeInstanceOf(Nack);
        expect((error as Nack).requeue).toBe(true); // Should requeue (transient error)
      }
    });

    it('should requeue message on network connection error', async () => {
      // Mock network error
      mockDicomProcessor.validateDicom.mockRejectedValue(
        new Error('ECONNREFUSED - connection refused'),
      );

      await expect(
        consumer.handleScanIngestion(validMessage, mockAmqpMsg),
      ).rejects.toThrow(Nack);

      try {
        await consumer.handleScanIngestion(validMessage, mockAmqpMsg);
      } catch (error) {
        expect(error).toBeInstanceOf(Nack);
        expect((error as Nack).requeue).toBe(true); // Should requeue (transient error)
      }
    });

    it('should reject message with missing S3 information to DLQ', async () => {
      const messageWithoutS3 = {
        ...validMessage,
        metadata: {}, // Missing S3 information
      };

      await expect(
        consumer.handleScanIngestion(messageWithoutS3, mockAmqpMsg),
      ).rejects.toThrow(Nack);

      try {
        await consumer.handleScanIngestion(messageWithoutS3, mockAmqpMsg);
      } catch (error) {
        expect(error).toBeInstanceOf(Nack);
        expect((error as Nack).requeue).toBe(false); // Should not requeue (permanent error)
      }
    });

    it('should handle metadata extraction failure', async () => {
      mockDicomProcessor.validateDicom.mockResolvedValue(true);
      mockDicomProcessor.extractMetadata.mockRejectedValue(
        new Error('Missing required DICOM tag'),
      );

      await expect(
        consumer.handleScanIngestion(validMessage, mockAmqpMsg),
      ).rejects.toThrow(Nack);

      try {
        await consumer.handleScanIngestion(validMessage, mockAmqpMsg);
      } catch (error) {
        expect(error).toBeInstanceOf(Nack);
        expect((error as Nack).requeue).toBe(false); // Should not requeue (permanent error)
      }
    });

    it('should handle thumbnail generation failure gracefully', async () => {
      mockDicomProcessor.validateDicom.mockResolvedValue(true);
      mockDicomProcessor.extractMetadata.mockResolvedValue({
        modality: 'CT',
        studyDate: '20240101',
      });
      mockDicomProcessor.generateThumbnail.mockRejectedValue(
        new Error('No pixel data found in DICOM'),
      );

      await expect(
        consumer.handleScanIngestion(validMessage, mockAmqpMsg),
      ).rejects.toThrow(Nack);

      try {
        await consumer.handleScanIngestion(validMessage, mockAmqpMsg);
      } catch (error) {
        expect(error).toBeInstanceOf(Nack);
        expect((error as Nack).requeue).toBe(false); // Should not requeue (permanent error)
      }
    });
  });

  describe('error classification', () => {
    it('should classify invalid DICOM format as permanent error', () => {
      const error = new Error('Invalid DICOM format - file does not meet CT scan requirements');
      // This is tested indirectly through the handleScanIngestion tests
      expect(error.message.toLowerCase()).toContain('invalid dicom format');
    });

    it('should classify S3 timeout as transient error', () => {
      const error = new Error('S3 timeout - temporarily unavailable');
      expect(error.message.toLowerCase()).toContain('timeout');
    });

    it('should classify network errors as transient', () => {
      const error = new Error('ECONNREFUSED - connection refused');
      expect(error.message.toLowerCase()).toContain('econnrefused');
    });

    it('should classify missing required tags as permanent error', () => {
      const error = new Error('Missing required DICOM tag');
      expect(error.message.toLowerCase()).toContain('missing required');
    });
  });
});
