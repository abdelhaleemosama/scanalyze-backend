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

export enum JobType {
  INFERENCE = 'inference',
  VISUALIZATION = 'visualization',
}

/**
 * Allowed source mode values for scan data location
 */
export enum SourceMode {
  CLOUD = 'cloud',
  PREPROCESSED = 'preprocessed',
  LOCAL_PREPROCESSED = 'local-preprocessed',
  CACHED_RESULTS = 'cached_results',
}

export enum ScanInputType {
  OBJECT_URL = 'object_url',
  S3_PREFIX = 's3_prefix',
  PREPROCESSED = 'preprocessed',
}

export interface ScanInput {
  type: ScanInputType;
  scanUrl?: string;
  s3Bucket?: string;
  s3Prefix?: string;
  preprocessedPath?: string;
  rawDicomPath?: string;
}

export enum ScanFileSourceType {
  S3 = 's3',
  PREPROCESSED = 'preprocessed',
}

export interface ScanFileSource {
  type: ScanFileSourceType;
  uri: string;
  bucket?: string;
  authRef?: string;
  credentialsRef?: string;
}

export interface ScanPreprocessingOptions {
  required: boolean;
  alreadyPreprocessed: boolean;
  artifactLocation?: string;
  preprocessingVersion?: string;
}

export interface ScanIngestionPatient {
  clinicId: string;
  name: string;
  dateOfBirth: string;
  gender: string;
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
  jobType?: JobType.INFERENCE;
  jobId: string;
  scanId: string;
  caseId: string;
  modelVersionId: string;
  modelVersion?: string;
  modelArtifactPath?: string;
  callbackUrl: string;
  priority: MessagePriority;
  createdAt: string;
  createdBy: string;
  metadata: JobMetadata;
  visualizationType: VisualizationTypeEnum;
  sourceMode: SourceMode;
  scanInput: ScanInput;
  scanUrl?: string;
  localPath?: string;
  preprocessingBypassed: boolean;
  preprocessingVersion?: string;
}

export interface VisualizationJobMessage extends BaseMessage {
  schemaVersion: '1.0';
  jobType: JobType.VISUALIZATION;
  jobId: string;
  caseId: string;
  diagnosisId: string;
  callbackUrl: string;
  priority: MessagePriority;
  createdAt: string;
  createdBy: string;
  metadata: JobMetadata;
  visualizationType: VisualizationTypeEnum;
  sourceArtifactPath: string;
}

/**
 * Interface for scan ingestion messages
 * 
 * Requirements: 22.2
 */
export interface ScanIngestionMessage extends BaseMessage {
  schemaVersion: '1.0';
  scanId?: string;
  caseId?: string;
  patient: ScanIngestionPatient;
  uploadedBy: string;
  uploadedAt: string;
  fileSize: number;
  fileCount: number;
  priority: MessagePriority;
  fileSource: ScanFileSource;
  preprocessing: ScanPreprocessingOptions;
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
  static async parseInferenceJobMessage(jsonString: string): Promise<InferenceJobMessage | VisualizationJobMessage> {
    try {
      const data = JSON.parse(jsonString);
      const validationResult = await this.validateInferenceJobMessage(data);
      
      if (!validationResult.valid) {
        const errorMessages = validationResult.errors
          .map(err => `${err.field}: ${err.message}`)
          .join('; ');
        throw new Error(`Message validation failed: ${errorMessages}`);
      }
      
      return data as InferenceJobMessage | VisualizationJobMessage;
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

    if (data.jobType && !Object.values(JobType).includes(data.jobType)) {
      errors.push({
        field: 'jobType',
        value: data.jobType,
        constraint: 'isEnum',
        message: `jobType must be one of: ${Object.values(JobType).join(', ')}`,
      });
    }

    if (data.jobType === JobType.VISUALIZATION) {
      return this.validateVisualizationJobMessage(data, errors);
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
    if (!data.scanInput || typeof data.scanInput !== 'object' || Array.isArray(data.scanInput)) {
      errors.push({
        field: 'scanInput',
        value: data.scanInput,
        constraint: 'isObject',
        message: 'scanInput must be an object',
      });
    } else if (!Object.values(ScanInputType).includes(data.scanInput.type)) {
      errors.push({
        field: 'scanInput.type',
        value: data.scanInput.type,
        constraint: 'isEnum',
        message: `scanInput.type must be one of: ${Object.values(ScanInputType).join(', ')}`,
      });
    } else if (data.scanInput.type === ScanInputType.OBJECT_URL) {
      if (!data.scanInput.scanUrl || typeof data.scanInput.scanUrl !== 'string') {
        errors.push({
          field: 'scanInput.scanUrl',
          value: data.scanInput.scanUrl,
          constraint: 'required',
          message: 'scanInput.scanUrl is required when scanInput.type is "object_url"',
        });
      }
    } else if (data.scanInput.type === ScanInputType.S3_PREFIX) {
      if (!data.scanInput.s3Bucket || typeof data.scanInput.s3Bucket !== 'string') {
        errors.push({
          field: 'scanInput.s3Bucket',
          value: data.scanInput.s3Bucket,
          constraint: 'required',
          message: 'scanInput.s3Bucket is required when scanInput.type is "s3_prefix"',
        });
      }

      if (!data.scanInput.s3Prefix || typeof data.scanInput.s3Prefix !== 'string') {
        errors.push({
          field: 'scanInput.s3Prefix',
          value: data.scanInput.s3Prefix,
          constraint: 'required',
          message: 'scanInput.s3Prefix is required when scanInput.type is "s3_prefix"',
        });
      }
    } else if (data.scanInput.type === ScanInputType.PREPROCESSED) {
      if (!data.scanInput.preprocessedPath || typeof data.scanInput.preprocessedPath !== 'string') {
        errors.push({
          field: 'scanInput.preprocessedPath',
          value: data.scanInput.preprocessedPath,
          constraint: 'required',
          message: 'scanInput.preprocessedPath is required when scanInput.type is "preprocessed"',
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

  private static async validateVisualizationJobMessage(
    data: any,
    errors: ValidationError[],
  ): Promise<ValidationResult> {
    const requiredStringFields = ['jobId', 'caseId', 'diagnosisId', 'callbackUrl', 'createdAt', 'createdBy', 'sourceArtifactPath'];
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

    const uuidFields = ['jobId', 'caseId', 'diagnosisId'];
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

    if (data.callbackUrl && !this.isValidUrl(data.callbackUrl)) {
      errors.push({
        field: 'callbackUrl',
        value: data.callbackUrl,
        constraint: 'isUrl',
        message: 'callbackUrl must be a valid HTTP URL',
      });
    }

    if (!data.priority || !Object.values(MessagePriority).includes(data.priority)) {
      errors.push({
        field: 'priority',
        value: data.priority,
        constraint: 'isEnum',
        message: `priority must be one of: ${Object.values(MessagePriority).join(', ')}`,
      });
    }

    if (data.createdAt && !this.isValidISO8601(data.createdAt)) {
      errors.push({
        field: 'createdAt',
        value: data.createdAt,
        constraint: 'isISO8601',
        message: 'createdAt must be a valid ISO-8601 formatted timestamp',
      });
    }

    if (!data.metadata || typeof data.metadata !== 'object' || Array.isArray(data.metadata)) {
      errors.push({
        field: 'metadata',
        value: data.metadata,
        constraint: 'isObject',
        message: 'metadata must be an object',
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
    const requiredStringFields = [
      'uploadedBy',
      'uploadedAt',
    ];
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

    if (!data.fileSource || typeof data.fileSource !== 'object' || Array.isArray(data.fileSource)) {
      errors.push({
        field: 'fileSource',
        value: data.fileSource,
        constraint: 'isObject',
        message: 'fileSource must be an object',
      });
    } else {
      if (![ScanFileSourceType.S3, ScanFileSourceType.PREPROCESSED].includes(data.fileSource.type)) {
        errors.push({
          field: 'fileSource.type',
          value: data.fileSource.type,
          constraint: 'isEnum',
          message: `fileSource.type must be one of: ${ScanFileSourceType.S3}, ${ScanFileSourceType.PREPROCESSED}`,
        });
      }

      if (!data.fileSource.uri || typeof data.fileSource.uri !== 'string') {
        errors.push({
          field: 'fileSource.uri',
          value: data.fileSource.uri,
          constraint: 'isString',
          message: 'fileSource.uri must be a non-empty string',
        });
      }
    }

    if (!data.patient || typeof data.patient !== 'object' || Array.isArray(data.patient)) {
      errors.push({
        field: 'patient',
        value: data.patient,
        constraint: 'isObject',
        message: 'patient must be an object',
      });
    } else {
      for (const field of ['clinicId', 'name', 'dateOfBirth', 'gender']) {
        if (!data.patient[field] || typeof data.patient[field] !== 'string') {
          errors.push({
            field: `patient.${field}`,
            value: data.patient[field],
            constraint: 'isString',
            message: `patient.${field} must be a non-empty string`,
          });
        }
      }
    }

    if (!data.preprocessing || typeof data.preprocessing !== 'object' || Array.isArray(data.preprocessing)) {
      errors.push({
        field: 'preprocessing',
        value: data.preprocessing,
        constraint: 'isObject',
        message: 'preprocessing must be an object',
      });
    } else {
      if (typeof data.preprocessing.required !== 'boolean') {
        errors.push({
          field: 'preprocessing.required',
          value: data.preprocessing.required,
          constraint: 'isBoolean',
          message: 'preprocessing.required must be a boolean',
        });
      }

      if (typeof data.preprocessing.alreadyPreprocessed !== 'boolean') {
        errors.push({
          field: 'preprocessing.alreadyPreprocessed',
          value: data.preprocessing.alreadyPreprocessed,
          constraint: 'isBoolean',
          message: 'preprocessing.alreadyPreprocessed must be a boolean',
        });
      }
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
  modelVersion?: string;
  modelArtifactPath?: string;
  callbackUrl: string;
  priority: MessagePriority;
  createdBy: string;
  metadata?: JobMetadata;
  visualizationType: VisualizationTypeEnum;
  sourceMode: SourceMode;
  scanInput: ScanInput;
  scanUrl?: string;
  localPath?: string;
  preprocessingBypassed?: boolean;
  preprocessingVersion?: string;
  correlationId?: string;
}): InferenceJobMessage {
  return {
    schemaVersion: MESSAGE_SCHEMA_VERSION,
    jobType: JobType.INFERENCE,
    jobId: params.jobId,
    scanId: params.scanId,
    caseId: params.caseId,
    modelVersionId: params.modelVersionId,
    modelVersion: params.modelVersion,
    modelArtifactPath: params.modelArtifactPath,
    callbackUrl: params.callbackUrl,
    priority: params.priority,
    createdAt: new Date().toISOString(),
    createdBy: params.createdBy,
    metadata: params.metadata || {},
    visualizationType: params.visualizationType,
    sourceMode: params.sourceMode,
    scanInput: params.scanInput,
    scanUrl: params.scanUrl,
    localPath: params.localPath,
    preprocessingBypassed: params.preprocessingBypassed || false,
    preprocessingVersion: params.preprocessingVersion,
    correlationId: params.correlationId,
  };
}

export function createVisualizationJobMessage(params: {
  jobId: string;
  caseId: string;
  diagnosisId: string;
  callbackUrl: string;
  priority: MessagePriority;
  createdBy: string;
  visualizationType: VisualizationTypeEnum;
  sourceArtifactPath: string;
  metadata?: JobMetadata;
  correlationId?: string;
}): VisualizationJobMessage {
  return {
    schemaVersion: MESSAGE_SCHEMA_VERSION,
    jobType: JobType.VISUALIZATION,
    jobId: params.jobId,
    caseId: params.caseId,
    diagnosisId: params.diagnosisId,
    callbackUrl: params.callbackUrl,
    priority: params.priority,
    createdAt: new Date().toISOString(),
    createdBy: params.createdBy,
    metadata: params.metadata || {},
    visualizationType: params.visualizationType,
    sourceArtifactPath: params.sourceArtifactPath,
    correlationId: params.correlationId,
  };
}

/**
 * Helper function to create a valid ScanIngestionMessage
 */
export function createScanIngestionMessage(params: {
  scanId: string;
  caseId?: string;
  patient: ScanIngestionPatient;
  uploadedBy: string;
  fileSize: number;
  fileCount: number;
  priority?: MessagePriority;
  fileSource: ScanFileSource;
  preprocessing: ScanPreprocessingOptions;
  metadata?: Record<string, any>;
  visualizationType: VisualizationTypeEnum;
}): ScanIngestionMessage {
  return {
    schemaVersion: MESSAGE_SCHEMA_VERSION,
    scanId: params.scanId,
    caseId: params.caseId,
    patient: params.patient,
    uploadedBy: params.uploadedBy,
    uploadedAt: new Date().toISOString(),
    fileSize: params.fileSize,
    fileCount: params.fileCount,
    priority: params.priority || MessagePriority.NORMAL,
    fileSource: params.fileSource,
    preprocessing: params.preprocessing,
    metadata: params.metadata,
    visualizationType: params.visualizationType,
  };
}
