# RabbitMQ Message Schemas

This module provides TypeScript interfaces, validators, and utilities for RabbitMQ messages exchanged between the Backend and AI Worker.

## Overview

The message schema module implements:
- **Type-safe message interfaces** for InferenceJobMessage and ScanIngestionMessage
- **Schema validation** with descriptive error messages
- **Pretty printing** with sorted keys and consistent formatting
- **Helper functions** for creating valid messages

## Requirements

This module satisfies the following requirements:
- Requirements 5.1-5.13: Message Schema Definition and Versioning
- Requirements 21.1-21.4, 21.7: Parser and Pretty Printer for Message Schema

## Message Types

### InferenceJobMessage

Represents a job sent from Backend to AI Worker for CT scan inference.

**Required Fields:**
- `schemaVersion`: Must be "1.0"
- `jobId`: UUID v4 string
- `scanId`: UUID string
- `caseId`: UUID string
- `modelVersionId`: String identifying the AI model version
- `callbackUrl`: HTTP URL for result notification
- `priority`: One of "urgent", "normal", or "low"
- `createdAt`: ISO-8601 formatted timestamp
- `createdBy`: User identifier string
- `metadata`: Object with optional fields (patientIdMasked, studyDate, modality, bodyPart)
- `sourceMode`: One of "cloud" or "local-preprocessed"

**Conditional Fields:**
- `scanUrl`: Required when sourceMode is "cloud" (S3 presigned URL)
- `localPath`: Required when sourceMode is "local-preprocessed" (filesystem path)

**Optional Fields:**
- `correlationId`: UUID for distributed tracing

### ScanIngestionMessage

Represents a scan ingestion job for DICOM processing.

**Required Fields:**
- `schemaVersion`: Must be "1.0"
- `scanId`: UUID string
- `uploadedBy`: User identifier string
- `uploadedAt`: ISO-8601 formatted timestamp
- `fileSize`: Non-negative number (bytes)
- `fileCount`: Positive number
- `priority`: One of "urgent", "normal", or "low"

**Optional Fields:**
- `metadata`: Object with custom fields

## Usage

### Parsing Messages

```typescript
import { MessageSchemaParser } from './schemas';

// Parse and validate an inference job message
try {
  const message = await MessageSchemaParser.parseInferenceJobMessage(jsonString);
  console.log('Valid message:', message);
} catch (error) {
  console.error('Validation failed:', error.message);
}

// Parse and validate a scan ingestion message
try {
  const message = await MessageSchemaParser.parseScanIngestionMessage(jsonString);
  console.log('Valid message:', message);
} catch (error) {
  console.error('Validation failed:', error.message);
}
```

### Creating Messages

```typescript
import { 
  createInferenceJobMessage, 
  MessagePriority, 
  SourceMode 
} from './schemas';

// Create an inference job message
const message = createInferenceJobMessage({
  jobId: '550e8400-e29b-41d4-a716-446655440000',
  scanId: '550e8400-e29b-41d4-a716-446655440001',
  caseId: '550e8400-e29b-41d4-a716-446655440002',
  modelVersionId: 'model-v1.0',
  callbackUrl: 'https://api.example.com/callback',
  priority: MessagePriority.URGENT,
  createdBy: 'user-123',
  sourceMode: SourceMode.CLOUD,
  scanUrl: 'https://s3.amazonaws.com/bucket/scan.dcm',
  metadata: {
    patientIdMasked: 'P-12345',
    studyDate: '2024-01-15',
  },
});
```

### Pretty Printing Messages

```typescript
import { MessageSchemaPrettyPrinter } from './schemas';

// Format a message for logging or display
const formatted = MessageSchemaPrettyPrinter.formatInferenceJobMessage(message);
console.log(formatted);
// Output:
// {
//   "callbackUrl": "https://api.example.com/callback",
//   "caseId": "550e8400-e29b-41d4-a716-446655440002",
//   "createdAt": "2024-01-15T10:30:00.000Z",
//   ...
// }
```

### Validation Only

```typescript
import { MessageSchemaParser } from './schemas';

// Validate without throwing
const result = await MessageSchemaParser.validateInferenceJobMessage(data);

if (!result.valid) {
  result.errors.forEach(error => {
    console.error(`${error.field}: ${error.message}`);
  });
}
```

## Validation Rules

### Schema Version
- Must be exactly "1.0"
- Enforced for all message types

### Priority Values
- `urgent`: High priority (mapped to RabbitMQ priority 10)
- `normal`: Normal priority (mapped to RabbitMQ priority 5)
- `low`: Low priority (mapped to RabbitMQ priority 1)

### Source Mode Values
- `cloud`: Scan data is in S3 (requires scanUrl)
- `local-preprocessed`: Scan data is on local filesystem (requires localPath)

### UUID Format
- Must match UUID v4 format: `xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx`
- Applied to: jobId, scanId, caseId, correlationId

### URL Format
- Must be valid HTTP or HTTPS URL
- Applied to: callbackUrl, scanUrl

### ISO-8601 Timestamp Format
- Must be valid ISO-8601 format: `YYYY-MM-DDTHH:mm:ss.sssZ`
- Applied to: createdAt, uploadedAt

## Error Handling

Validation errors include:
- **field**: The field name that failed validation
- **value**: The actual value provided
- **constraint**: The validation rule that failed
- **message**: Human-readable error message

Example error:
```typescript
{
  field: 'priority',
  value: 'invalid-priority',
  constraint: 'isEnum',
  message: 'priority must be one of: urgent, normal, low'
}
```

## Round-Trip Property

The parser and pretty printer maintain the round-trip property:

```
parse(message) → format(message) → parse(message) = original message
```

This ensures that:
1. Parsing a valid message succeeds
2. Formatting the parsed message produces valid JSON
3. Parsing the formatted JSON produces an equivalent message

## Testing

Run the test suite:

```bash
npm test -- message.schema.spec.ts
```

The test suite includes:
- Valid message parsing
- Invalid message rejection
- Field validation (UUID, URL, ISO-8601, enums)
- Conditional field validation (scanUrl, localPath)
- Pretty printing with sorted keys
- Round-trip property verification
- Helper function validation

## Integration

This module is used by:
- **RabbitMQ Publisher Service**: Validates messages before publishing
- **RabbitMQ Consumer**: Validates messages after receiving
- **API Controllers**: Creates messages from API requests
- **Testing**: Generates valid test messages

## Future Enhancements

Potential improvements:
- Support for additional message types (e.g., callback messages)
- Schema versioning with backward compatibility
- JSON Schema export for documentation
- OpenAPI/Swagger integration
