/**
 * Unit tests for Message Schema Parser and Pretty Printer
 * 
 * Requirements: 21.9, 21.10
 */

import {
  MessageSchemaParser,
  MessageSchemaPrettyPrinter,
  InferenceJobMessage,
  ScanIngestionMessage,
  MessagePriority,
  SourceMode,
  MESSAGE_SCHEMA_VERSION,
  createInferenceJobMessage,
  createScanIngestionMessage,
} from './message.schema';

describe('MessageSchemaParser', () => {
  describe('parseInferenceJobMessage', () => {
    it('should parse a valid inference job message', async () => {
      const validMessage: InferenceJobMessage = {
        schemaVersion: '1.0',
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        scanId: '550e8400-e29b-41d4-a716-446655440001',
        caseId: '550e8400-e29b-41d4-a716-446655440002',
        modelVersionId: 'model-v1.0',
        callbackUrl: 'https://api.example.com/callback',
        priority: MessagePriority.NORMAL,
        createdAt: '2024-01-15T10:30:00.000Z',
        createdBy: 'user-123',
        metadata: {
          patientIdMasked: 'P-12345',
          studyDate: '2024-01-15',
          modality: 'CT',
          bodyPart: 'chest',
        },
        sourceMode: SourceMode.CLOUD,
        scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
      };

      const jsonString = JSON.stringify(validMessage);
      const parsed = await MessageSchemaParser.parseInferenceJobMessage(jsonString);

      expect(parsed).toEqual(validMessage);
    });

    it('should reject message with invalid schemaVersion', async () => {
      const invalidMessage = {
        schemaVersion: '2.0',
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        scanId: '550e8400-e29b-41d4-a716-446655440001',
        caseId: '550e8400-e29b-41d4-a716-446655440002',
        modelVersionId: 'model-v1.0',
        callbackUrl: 'https://api.example.com/callback',
        priority: MessagePriority.NORMAL,
        createdAt: '2024-01-15T10:30:00.000Z',
        createdBy: 'user-123',
        metadata: {},
        sourceMode: SourceMode.CLOUD,
        scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
      };

      const jsonString = JSON.stringify(invalidMessage);
      await expect(MessageSchemaParser.parseInferenceJobMessage(jsonString))
        .rejects.toThrow('schemaVersion must be "1.0"');
    });

    it('should reject message with missing required fields', async () => {
      const invalidMessage = {
        schemaVersion: '1.0',
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        // Missing scanId, caseId, etc.
      };

      const jsonString = JSON.stringify(invalidMessage);
      await expect(MessageSchemaParser.parseInferenceJobMessage(jsonString))
        .rejects.toThrow('Message validation failed');
    });

    it('should reject message with invalid UUID format', async () => {
      const invalidMessage = {
        schemaVersion: '1.0',
        jobId: 'invalid-uuid',
        scanId: '550e8400-e29b-41d4-a716-446655440001',
        caseId: '550e8400-e29b-41d4-a716-446655440002',
        modelVersionId: 'model-v1.0',
        callbackUrl: 'https://api.example.com/callback',
        priority: MessagePriority.NORMAL,
        createdAt: '2024-01-15T10:30:00.000Z',
        createdBy: 'user-123',
        metadata: {},
        sourceMode: SourceMode.CLOUD,
        scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
      };

      const jsonString = JSON.stringify(invalidMessage);
      await expect(MessageSchemaParser.parseInferenceJobMessage(jsonString))
        .rejects.toThrow('jobId must be a valid UUID');
    });

    it('should reject message with invalid priority', async () => {
      const invalidMessage = {
        schemaVersion: '1.0',
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        scanId: '550e8400-e29b-41d4-a716-446655440001',
        caseId: '550e8400-e29b-41d4-a716-446655440002',
        modelVersionId: 'model-v1.0',
        callbackUrl: 'https://api.example.com/callback',
        priority: 'invalid-priority',
        createdAt: '2024-01-15T10:30:00.000Z',
        createdBy: 'user-123',
        metadata: {},
        sourceMode: SourceMode.CLOUD,
        scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
      };

      const jsonString = JSON.stringify(invalidMessage);
      await expect(MessageSchemaParser.parseInferenceJobMessage(jsonString))
        .rejects.toThrow('priority must be one of: urgent, normal, low');
    });

    it('should reject message with invalid sourceMode', async () => {
      const invalidMessage = {
        schemaVersion: '1.0',
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        scanId: '550e8400-e29b-41d4-a716-446655440001',
        caseId: '550e8400-e29b-41d4-a716-446655440002',
        modelVersionId: 'model-v1.0',
        callbackUrl: 'https://api.example.com/callback',
        priority: MessagePriority.NORMAL,
        createdAt: '2024-01-15T10:30:00.000Z',
        createdBy: 'user-123',
        metadata: {},
        sourceMode: 'invalid-mode',
        scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
      };

      const jsonString = JSON.stringify(invalidMessage);
      await expect(MessageSchemaParser.parseInferenceJobMessage(jsonString))
        .rejects.toThrow('sourceMode must be one of: cloud, local-preprocessed');
    });

    it('should require scanUrl when sourceMode is cloud', async () => {
      const invalidMessage = {
        schemaVersion: '1.0',
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        scanId: '550e8400-e29b-41d4-a716-446655440001',
        caseId: '550e8400-e29b-41d4-a716-446655440002',
        modelVersionId: 'model-v1.0',
        callbackUrl: 'https://api.example.com/callback',
        priority: MessagePriority.NORMAL,
        createdAt: '2024-01-15T10:30:00.000Z',
        createdBy: 'user-123',
        metadata: {},
        sourceMode: SourceMode.CLOUD,
        // Missing scanUrl
      };

      const jsonString = JSON.stringify(invalidMessage);
      await expect(MessageSchemaParser.parseInferenceJobMessage(jsonString))
        .rejects.toThrow('scanUrl is required when sourceMode is "cloud"');
    });

    it('should require localPath when sourceMode is local-preprocessed', async () => {
      const invalidMessage = {
        schemaVersion: '1.0',
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        scanId: '550e8400-e29b-41d4-a716-446655440001',
        caseId: '550e8400-e29b-41d4-a716-446655440002',
        modelVersionId: 'model-v1.0',
        callbackUrl: 'https://api.example.com/callback',
        priority: MessagePriority.NORMAL,
        createdAt: '2024-01-15T10:30:00.000Z',
        createdBy: 'user-123',
        metadata: {},
        sourceMode: SourceMode.LOCAL_PREPROCESSED,
        // Missing localPath
      };

      const jsonString = JSON.stringify(invalidMessage);
      await expect(MessageSchemaParser.parseInferenceJobMessage(jsonString))
        .rejects.toThrow('localPath is required when sourceMode is "local-preprocessed"');
    });

    it('should reject invalid JSON', async () => {
      const invalidJson = '{ invalid json }';
      await expect(MessageSchemaParser.parseInferenceJobMessage(invalidJson))
        .rejects.toThrow('Invalid JSON format');
    });

    it('should validate all priority values', async () => {
      const priorities = [MessagePriority.URGENT, MessagePriority.NORMAL, MessagePriority.LOW];

      for (const priority of priorities) {
        const message = {
          schemaVersion: '1.0',
          jobId: '550e8400-e29b-41d4-a716-446655440000',
          scanId: '550e8400-e29b-41d4-a716-446655440001',
          caseId: '550e8400-e29b-41d4-a716-446655440002',
          modelVersionId: 'model-v1.0',
          callbackUrl: 'https://api.example.com/callback',
          priority,
          createdAt: '2024-01-15T10:30:00.000Z',
          createdBy: 'user-123',
          metadata: {},
          sourceMode: SourceMode.CLOUD,
          scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
        };

        const jsonString = JSON.stringify(message);
        const parsed = await MessageSchemaParser.parseInferenceJobMessage(jsonString);
        expect(parsed.priority).toBe(priority);
      }
    });
  });

  describe('parseScanIngestionMessage', () => {
    it('should parse a valid scan ingestion message', async () => {
      const validMessage: ScanIngestionMessage = {
        schemaVersion: '1.0',
        scanId: '550e8400-e29b-41d4-a716-446655440000',
        uploadedBy: 'user-123',
        uploadedAt: '2024-01-15T10:30:00.000Z',
        fileSize: 1024000,
        fileCount: 5,
        priority: MessagePriority.NORMAL,
        metadata: {
          modality: 'CT',
        },
      };

      const jsonString = JSON.stringify(validMessage);
      const parsed = await MessageSchemaParser.parseScanIngestionMessage(jsonString);

      expect(parsed).toEqual(validMessage);
    });

    it('should reject message with invalid schemaVersion', async () => {
      const invalidMessage = {
        schemaVersion: '2.0',
        scanId: '550e8400-e29b-41d4-a716-446655440000',
        uploadedBy: 'user-123',
        uploadedAt: '2024-01-15T10:30:00.000Z',
        fileSize: 1024000,
        fileCount: 5,
        priority: MessagePriority.NORMAL,
      };

      const jsonString = JSON.stringify(invalidMessage);
      await expect(MessageSchemaParser.parseScanIngestionMessage(jsonString))
        .rejects.toThrow('schemaVersion must be "1.0"');
    });

    it('should reject message with negative fileSize', async () => {
      const invalidMessage = {
        schemaVersion: '1.0',
        scanId: '550e8400-e29b-41d4-a716-446655440000',
        uploadedBy: 'user-123',
        uploadedAt: '2024-01-15T10:30:00.000Z',
        fileSize: -100,
        fileCount: 5,
        priority: MessagePriority.NORMAL,
      };

      const jsonString = JSON.stringify(invalidMessage);
      await expect(MessageSchemaParser.parseScanIngestionMessage(jsonString))
        .rejects.toThrow('fileSize must be a non-negative number');
    });

    it('should reject message with zero fileCount', async () => {
      const invalidMessage = {
        schemaVersion: '1.0',
        scanId: '550e8400-e29b-41d4-a716-446655440000',
        uploadedBy: 'user-123',
        uploadedAt: '2024-01-15T10:30:00.000Z',
        fileSize: 1024000,
        fileCount: 0,
        priority: MessagePriority.NORMAL,
      };

      const jsonString = JSON.stringify(invalidMessage);
      await expect(MessageSchemaParser.parseScanIngestionMessage(jsonString))
        .rejects.toThrow('fileCount must be a positive number');
    });
  });
});

describe('MessageSchemaPrettyPrinter', () => {
  describe('formatInferenceJobMessage', () => {
    it('should format message with 2-space indentation', () => {
      const message: InferenceJobMessage = {
        schemaVersion: '1.0',
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        scanId: '550e8400-e29b-41d4-a716-446655440001',
        caseId: '550e8400-e29b-41d4-a716-446655440002',
        modelVersionId: 'model-v1.0',
        callbackUrl: 'https://api.example.com/callback',
        priority: MessagePriority.NORMAL,
        createdAt: '2024-01-15T10:30:00.000Z',
        createdBy: 'user-123',
        metadata: {},
        sourceMode: SourceMode.CLOUD,
        scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
      };

      const formatted = MessageSchemaPrettyPrinter.formatInferenceJobMessage(message);

      expect(formatted).toContain('  "callbackUrl"');
      expect(formatted).toContain('  "caseId"');
    });

    it('should sort keys alphabetically', () => {
      const message: InferenceJobMessage = {
        schemaVersion: '1.0',
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        scanId: '550e8400-e29b-41d4-a716-446655440001',
        caseId: '550e8400-e29b-41d4-a716-446655440002',
        modelVersionId: 'model-v1.0',
        callbackUrl: 'https://api.example.com/callback',
        priority: MessagePriority.NORMAL,
        createdAt: '2024-01-15T10:30:00.000Z',
        createdBy: 'user-123',
        metadata: {
          zebra: 'last',
          apple: 'first',
        },
        sourceMode: SourceMode.CLOUD,
        scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
      };

      const formatted = MessageSchemaPrettyPrinter.formatInferenceJobMessage(message);
      const lines = formatted.split('\n');

      // Find metadata section
      const metadataIndex = lines.findIndex(line => line.includes('"metadata"'));
      const appleIndex = lines.findIndex(line => line.includes('"apple"'));
      const zebraIndex = lines.findIndex(line => line.includes('"zebra"'));

      expect(appleIndex).toBeGreaterThan(metadataIndex);
      expect(zebraIndex).toBeGreaterThan(appleIndex);
    });
  });

  describe('formatScanIngestionMessage', () => {
    it('should format scan ingestion message correctly', () => {
      const message: ScanIngestionMessage = {
        schemaVersion: '1.0',
        scanId: '550e8400-e29b-41d4-a716-446655440000',
        uploadedBy: 'user-123',
        uploadedAt: '2024-01-15T10:30:00.000Z',
        fileSize: 1024000,
        fileCount: 5,
        priority: MessagePriority.NORMAL,
      };

      const formatted = MessageSchemaPrettyPrinter.formatScanIngestionMessage(message);

      expect(formatted).toContain('  "fileCount"');
      expect(formatted).toContain('  "fileSize"');
      expect(formatted).toContain('  "priority"');
    });
  });
});

describe('Round-trip property', () => {
  it('should maintain equivalence after parse -> format -> parse for InferenceJobMessage', async () => {
    const originalMessage: InferenceJobMessage = {
      schemaVersion: '1.0',
      jobId: '550e8400-e29b-41d4-a716-446655440000',
      scanId: '550e8400-e29b-41d4-a716-446655440001',
      caseId: '550e8400-e29b-41d4-a716-446655440002',
      modelVersionId: 'model-v1.0',
      callbackUrl: 'https://api.example.com/callback',
      priority: MessagePriority.URGENT,
      createdAt: '2024-01-15T10:30:00.000Z',
      createdBy: 'user-123',
      metadata: {
        patientIdMasked: 'P-12345',
        studyDate: '2024-01-15',
        modality: 'CT',
        bodyPart: 'chest',
      },
      sourceMode: SourceMode.CLOUD,
      scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
      correlationId: '550e8400-e29b-41d4-a716-446655440003',
    };

    // Parse
    const jsonString1 = JSON.stringify(originalMessage);
    const parsed1 = await MessageSchemaParser.parseInferenceJobMessage(jsonString1);

    // Format
    const formatted = MessageSchemaPrettyPrinter.formatInferenceJobMessage(parsed1);

    // Parse again
    const parsed2 = await MessageSchemaParser.parseInferenceJobMessage(formatted);

    // Compare
    expect(parsed2).toEqual(originalMessage);
  });

  it('should maintain equivalence after parse -> format -> parse for ScanIngestionMessage', async () => {
    const originalMessage: ScanIngestionMessage = {
      schemaVersion: '1.0',
      scanId: '550e8400-e29b-41d4-a716-446655440000',
      uploadedBy: 'user-123',
      uploadedAt: '2024-01-15T10:30:00.000Z',
      fileSize: 1024000,
      fileCount: 5,
      priority: MessagePriority.LOW,
      metadata: {
        modality: 'CT',
        studyDate: '2024-01-15',
      },
    };

    // Parse
    const jsonString1 = JSON.stringify(originalMessage);
    const parsed1 = await MessageSchemaParser.parseScanIngestionMessage(jsonString1);

    // Format
    const formatted = MessageSchemaPrettyPrinter.formatScanIngestionMessage(parsed1);

    // Parse again
    const parsed2 = await MessageSchemaParser.parseScanIngestionMessage(formatted);

    // Compare
    expect(parsed2).toEqual(originalMessage);
  });
});

describe('Helper functions', () => {
  describe('createInferenceJobMessage', () => {
    it('should create a valid inference job message', async () => {
      const message = createInferenceJobMessage({
        jobId: '550e8400-e29b-41d4-a716-446655440000',
        scanId: '550e8400-e29b-41d4-a716-446655440001',
        caseId: '550e8400-e29b-41d4-a716-446655440002',
        modelVersionId: 'model-v1.0',
        callbackUrl: 'https://api.example.com/callback',
        priority: MessagePriority.NORMAL,
        createdBy: 'user-123',
        sourceMode: SourceMode.CLOUD,
        scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
      });

      expect(message.schemaVersion).toBe('1.0');
      expect(message.jobId).toBe('550e8400-e29b-41d4-a716-446655440000');
      expect(message.createdAt).toBeDefined();
      expect(message.metadata).toEqual({});

      // Validate the created message
      const jsonString = JSON.stringify(message);
      const parsed = await MessageSchemaParser.parseInferenceJobMessage(jsonString);
      expect(parsed).toBeDefined();
    });
  });

  describe('createScanIngestionMessage', () => {
    it('should create a valid scan ingestion message', async () => {
      const message = createScanIngestionMessage({
        scanId: '550e8400-e29b-41d4-a716-446655440000',
        uploadedBy: 'user-123',
        fileSize: 1024000,
        fileCount: 5,
      });

      expect(message.schemaVersion).toBe('1.0');
      expect(message.scanId).toBe('550e8400-e29b-41d4-a716-446655440000');
      expect(message.uploadedAt).toBeDefined();
      expect(message.priority).toBe(MessagePriority.NORMAL);

      // Validate the created message
      const jsonString = JSON.stringify(message);
      const parsed = await MessageSchemaParser.parseScanIngestionMessage(jsonString);
      expect(parsed).toBeDefined();
    });
  });
});
