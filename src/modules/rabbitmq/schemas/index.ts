/**
 * RabbitMQ Message Schemas - Public API
 * 
 * This module exports all message schema types, validators, and utilities
 * for use throughout the application.
 */

export {
  // Interfaces
  InferenceJobMessage,
  ScanIngestionMessage,
  BaseMessage,
  JobMetadata,
  ValidationError,
  ValidationResult,
  
  // Enums
  MessagePriority,
  SourceMode,
  
  // Constants
  MESSAGE_SCHEMA_VERSION,
  
  // Classes
  MessageSchemaParser,
  MessageSchemaPrettyPrinter,
  
  // Helper functions
  createInferenceJobMessage,
  createScanIngestionMessage,
} from './message.schema';
