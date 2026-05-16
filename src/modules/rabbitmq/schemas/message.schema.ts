/**
 * Message Schema Definitions and Validators for RabbitMQ Messages
 * 
 * This module defines TypeScript interfaces and validation classes for messages
 * exchanged between Backend and AI Worker via RabbitMQ.
 * 
 * Requirements: 5.1-5.13, 21.1-21.4, 21.7
 */

import { IsString, IsUUID, IsUrl, IsEnum, IsISO8601, IsObject, IsOptional, ValidateNested, IsIn, validate } from 'class-validator';
import { Type } from 'class-transformer';
import { VisualizationTypeEnum } from '../../../common/enums/visualization-type.enum';

/**
 * Schema version for message format
 */
export const MESSAGE_SCHEMA_VERSION = '1.0';

/**
 * Allowed priority values for job messages
 */
export enum MessagePriority {
  URGENT = 'urgent',
  NORMAL = 'normal',
  LOW = 'low',
}

/**
 * Allowed source mode values for scan data location
 */
export enum SourceMode {
  CLOUD = 'cloud',
  LOCAL_PREPROCESSED = 'local-preprocessed',
}

/**
 * Optional metadata fields for inference job messages
 */
export interface JobMetadata {
  patientIdMasked?: string;
  studyDate?: string;
  modality?: string;
  bodyPart?: string;
  retryCount?: number;
  maxRetries?: number;
  [key: string]: any;
}

/**
 * Base interface for all RabbitMQ messages
 */
export interface BaseMessage {
  schemaVersion: string;
  correlationId?: string;
}

/**
 * Interface for inference job messages sent from Backend to AI Worker
 * 
 * Requirements: 5.1-5.13
 */
export interface InferenceJobMessage extends BaseMessage {
  schemaVersion: '1.0';
  jobId: string;
  scanId: string;
  caseId: string;
  modelVersionId: string;
  callbackUrl: string;
  priority: MessagePriority;
  createdAt: string;
  createdBy: string;
  metadata: JobMetadata;
  visualizationType: VisualizationTypeEnum;
  sourceMode: SourceMode;
  scanUrl?: string;
  localPath?: string;
}

/**
 * Interface for scan ingestion messages
 * 
 * Requirements: 22.2
 */
export interface ScanIngestionMessage extends BaseMessage {
  schemaVersion: '1.0';
  scanId: string;
  uploadedBy: string;
  uploadedAt: string;
  fileSize: number;
  fileCount: number;
  priority: MessagePriority;
  metadata?: Record<string, any>;
  visualizationType: VisualizationTypeEnum;
}

/**
 * Validation error details
 */
export interface ValidationError {
  field: string;
  value: any;
  constraint: string;
  message: string;
}

/**
 * Result of message validation
 */
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

/**
 * Message Schema Parser class for validating and parsing JSON messages
 * 
 * Requirements: 21.1, 21.2
 */
export class MessageSchemaParser {
  /**
   * Parse and validate an InferenceJobMessage from JSON string
   * 
   * @param jsonString - JSON string to parse
   * @returns Parsed and validated InferenceJobMessage
   * @throws Error with descriptive message if validation fails
   */
  static async parseInferenceJobMessage(jsonString: string): Promise<InferenceJobMessage> {
    try {
      const data = JSON.parse(jsonString);
      const validationResult = await this.validateInferenceJobMessage(data);
      
      if (!validationResult.valid) {
        const errorMessages = validationResult.errors
          .map(err => `${err.field}: ${err.message}`)
          .join('; ');
        throw new Error(`Message validation failed: ${errorMessages}`);
      }
      
      return data as InferenceJobMessage;
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error(`Invalid JSON format: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Parse and validate a ScanIngestionMessage from JSON string
   * 
   * @param jsonString - JSON string to parse
   * @returns Parsed and validated ScanIngestionMessage
   * @throws Error with descriptive message if validation fails
   */
  static async parseScanIngestionMessage(jsonString: string): Promise<ScanIngestionMessage> {
    try {
      const data = JSON.parse(jsonString);
      const validationResult = await this.validateScanIngestionMessage(data);
      
      if (!validationResult.valid) {
        const errorMessages = validationResult.errors
          .map(err => `${err.field}: ${err.message}`)
          .join('; ');
        throw new Error(`Message validation failed: ${errorMessages}`);
      }
      
      return data as ScanIngestionMessage;
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error(`Invalid JSON format: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Validate an InferenceJobMessage object
   * 
   * Requirements: 5.1-5.13, 21.2
   */
  static async validateInferenceJobMessage(data: any): Promise<ValidationResult> {
    const errors: ValidationError[] = [];

    // Validate schemaVersion
    if (data.schemaVersion !== MESSAGE_SCHEMA_VERSION) {
      errors.push({
        field: 'schemaVersion',
        value: data.schemaVersion,
        constraint: 'equals',
        message: `schemaVersion must be "${MESSAGE_SCHEMA_VERSION}"`,
      });
    }

    // Validate required string fields
    const requiredStringFields = ['jobId', 'scanId', 'caseId', 'modelVersionId', 'callbackUrl', 'createdAt', 'createdBy'];
    for (const field of requiredStringFields) {
      if (!data[field] || typeof data[field] !== 'string') {
        errors.push({
          field,
          value: data[field],
          constraint: 'isString',
          message: `${field} must be a non-empty string`,
        });
      }
    }

    // Validate UUID fields
    const uuidFields = ['jobId', 'scanId', 'caseId'];
    for (const field of uuidFields) {
      if (data[field] && !this.isValidUUID(data[field])) {
        errors.push({
          field,
          value: data[field],
          constraint: 'isUUID',
          message: `${field} must be a valid UUID`,
        });
      }
    }

    // Validate callbackUrl
    if (data.callbackUrl && !this.isValidUrl(data.callbackUrl)) {
      errors.push({
        field: 'callbackUrl',
        value: data.callbackUrl,
        constraint: 'isUrl',
        message: 'callbackUrl must be a valid HTTP URL',
      });
    }

    // Validate priority
    if (!data.priority || !Object.values(MessagePriority).includes(data.priority)) {
      errors.push({
        field: 'priority',
        value: data.priority,
        constraint: 'isEnum',
        message: `priority must be one of: ${Object.values(MessagePriority).join(', ')}`,
      });
    }

    // Validate createdAt is ISO-8601 format
    if (data.createdAt && !this.isValidISO8601(data.createdAt)) {
      errors.push({
        field: 'createdAt',
        value: data.createdAt,
        constraint: 'isISO8601',
        message: 'createdAt must be a valid ISO-8601 formatted timestamp',
      });
    }

    // Validate metadata is an object
    if (!data.metadata || typeof data.metadata !== 'object' || Array.isArray(data.metadata)) {
      errors.push({
        field: 'metadata',
        value: data.metadata,
        constraint: 'isObject',
        message: 'metadata must be an object',
      });
    }

    // Validate sourceMode
    if (!data.sourceMode || !Object.values(SourceMode).includes(data.sourceMode)) {
      errors.push({
        field: 'sourceMode',
        value: data.sourceMode,
        constraint: 'isEnum',
        message: `sourceMode must be one of: ${Object.values(SourceMode).join(', ')}`,
      });
    }

    if (
      !data.visualizationType ||
      ![VisualizationTypeEnum.BOUNDING_BOX, VisualizationTypeEnum.HEATMAP].includes(data.visualizationType)
    ) {
      errors.push({
        field: 'visualizationType',
        value: data.visualizationType,
        constraint: 'isIn',
        message: `visualizationType must be one of: ${VisualizationTypeEnum.BOUNDING_BOX}, ${VisualizationTypeEnum.HEATMAP}`,
      });
    }

    // Validate conditional fields based on sourceMode
    if (data.sourceMode === SourceMode.CLOUD) {
      if (!data.scanUrl || typeof data.scanUrl !== 'string') {
        errors.push({
          field: 'scanUrl',
          value: data.scanUrl,
          constraint: 'required',
          message: 'scanUrl is required when sourceMode is "cloud"',
        });
      }
    }

    if (data.sourceMode === SourceMode.LOCAL_PREPROCESSED) {
      if (!data.localPath || typeof data.localPath !== 'string') {
        errors.push({
          field: 'localPath',
          value: data.localPath,
          constraint: 'required',
          message: 'localPath is required when sourceMode is "local-preprocessed"',
        });
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Validate a ScanIngestionMessage object
   * 
   * Requirements: 22.2
   */
  static async validateScanIngestionMessage(data: any): Promise<ValidationResult> {
    const errors: ValidationError[] = [];

    // Validate schemaVersion
    if (data.schemaVersion !== MESSAGE_SCHEMA_VERSION) {
      errors.push({
        field: 'schemaVersion',
        value: data.schemaVersion,
        constraint: 'equals',
        message: `schemaVersion must be "${MESSAGE_SCHEMA_VERSION}"`,
      });
    }

    // Validate required string fields
    const requiredStringFields = ['scanId', 'uploadedBy', 'uploadedAt'];
    for (const field of requiredStringFields) {
      if (!data[field] || typeof data[field] !== 'string') {
        errors.push({
          field,
          value: data[field],
          constraint: 'isString',
          message: `${field} must be a non-empty string`,
        });
      }
    }

    // Validate scanId is UUID
    if (data.scanId && !this.isValidUUID(data.scanId)) {
      errors.push({
        field: 'scanId',
        value: data.scanId,
        constraint: 'isUUID',
        message: 'scanId must be a valid UUID',
      });
    }

    // Validate uploadedAt is ISO-8601 format
    if (data.uploadedAt && !this.isValidISO8601(data.uploadedAt)) {
      errors.push({
        field: 'uploadedAt',
        value: data.uploadedAt,
        constraint: 'isISO8601',
        message: 'uploadedAt must be a valid ISO-8601 formatted timestamp',
      });
    }

    // Validate numeric fields
    if (typeof data.fileSize !== 'number' || data.fileSize < 0) {
      errors.push({
        field: 'fileSize',
        value: data.fileSize,
        constraint: 'isNumber',
        message: 'fileSize must be a non-negative number',
      });
    }

    if (typeof data.fileCount !== 'number' || data.fileCount < 1) {
      errors.push({
        field: 'fileCount',
        value: data.fileCount,
        constraint: 'isNumber',
        message: 'fileCount must be a positive number',
      });
    }

    // Validate priority
    if (!data.priority || !Object.values(MessagePriority).includes(data.priority)) {
      errors.push({
        field: 'priority',
        value: data.priority,
        constraint: 'isEnum',
        message: `priority must be one of: ${Object.values(MessagePriority).join(', ')}`,
      });
    }

    if (
      !data.visualizationType ||
      ![VisualizationTypeEnum.BOUNDING_BOX, VisualizationTypeEnum.HEATMAP].includes(data.visualizationType)
    ) {
      errors.push({
        field: 'visualizationType',
        value: data.visualizationType,
        constraint: 'isIn',
        message: `visualizationType must be one of: ${VisualizationTypeEnum.BOUNDING_BOX}, ${VisualizationTypeEnum.HEATMAP}`,
      });
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Helper method to validate UUID format
   */
  private static isValidUUID(value: string): boolean {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(value);
  }

  /**
   * Helper method to validate URL format
   */
  private static isValidUrl(value: string): boolean {
    try {
      const url = new URL(value);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  }

  /**
   * Helper method to validate ISO-8601 date format
   */
  private static isValidISO8601(value: string): boolean {
    const iso8601Regex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z?$/;
    if (!iso8601Regex.test(value)) {
      return false;
    }
    const date = new Date(value);
    return !isNaN(date.getTime());
  }
}

/**
 * Message Schema Pretty Printer class for formatting messages
 * 
 * Requirements: 21.3, 21.4
 */
export class MessageSchemaPrettyPrinter {
  /**
   * Format an InferenceJobMessage into human-readable JSON string
   * 
   * @param message - InferenceJobMessage to format
   * @returns Formatted JSON string with 2-space indentation and sorted keys
   */
  static formatInferenceJobMessage(message: InferenceJobMessage): string {
    return this.formatMessage(message);
  }

  /**
   * Format a ScanIngestionMessage into human-readable JSON string
   * 
   * @param message - ScanIngestionMessage to format
   * @returns Formatted JSON string with 2-space indentation and sorted keys
   */
  static formatScanIngestionMessage(message: ScanIngestionMessage): string {
    return this.formatMessage(message);
  }

  /**
   * Format any message object into human-readable JSON string
   * 
   * @param message - Message object to format
   * @returns Formatted JSON string with 2-space indentation and sorted keys
   */
  private static formatMessage(message: any): string {
    // Sort keys recursively
    const sortedMessage = this.sortObjectKeys(message);
    
    // Format with 2-space indentation
    return JSON.stringify(sortedMessage, null, 2);
  }

  /**
   * Recursively sort object keys alphabetically
   * 
   * @param obj - Object to sort
   * @returns New object with sorted keys
   */
  private static sortObjectKeys(obj: any): any {
    if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
      return obj;
    }

    const sortedObj: any = {};
    const keys = Object.keys(obj).sort();

    for (const key of keys) {
      sortedObj[key] = this.sortObjectKeys(obj[key]);
    }

    return sortedObj;
  }
}

/**
 * Helper function to create a valid InferenceJobMessage
 */
export function createInferenceJobMessage(params: {
  jobId: string;
  scanId: string;
  caseId: string;
  modelVersionId: string;
  callbackUrl: string;
  priority: MessagePriority;
  createdBy: string;
  metadata?: JobMetadata;
  visualizationType: VisualizationTypeEnum;
  sourceMode: SourceMode;
  scanUrl?: string;
  localPath?: string;
  correlationId?: string;
}): InferenceJobMessage {
  return {
    schemaVersion: MESSAGE_SCHEMA_VERSION,
    jobId: params.jobId,
    scanId: params.scanId,
    caseId: params.caseId,
    modelVersionId: params.modelVersionId,
    callbackUrl: params.callbackUrl,
    priority: params.priority,
    createdAt: new Date().toISOString(),
    createdBy: params.createdBy,
    metadata: params.metadata || {},
    visualizationType: params.visualizationType,
    sourceMode: params.sourceMode,
    scanUrl: params.scanUrl,
    localPath: params.localPath,
    correlationId: params.correlationId,
  };
}

/**
 * Helper function to create a valid ScanIngestionMessage
 */
export function createScanIngestionMessage(params: {
  scanId: string;
  uploadedBy: string;
  fileSize: number;
  fileCount: number;
  priority?: MessagePriority;
  metadata?: Record<string, any>;
  visualizationType: VisualizationTypeEnum;
}): ScanIngestionMessage {
  return {
    schemaVersion: MESSAGE_SCHEMA_VERSION,
    scanId: params.scanId,
    uploadedBy: params.uploadedBy,
    uploadedAt: new Date().toISOString(),
    fileSize: params.fileSize,
    fileCount: params.fileCount,
    priority: params.priority || MessagePriority.NORMAL,
    metadata: params.metadata,
    visualizationType: params.visualizationType,
  };
}
