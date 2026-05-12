# Task 4.4: Presigned URL Regeneration Endpoint

## Overview

This document describes the implementation of the presigned URL regeneration endpoint for the RabbitMQ migration project.

## Requirements

- **REQ-12.1**: S3 URL regeneration
- **REQ-9.1**: 2-hour expiry for presigned URLs
- **REQ-12.3**: POST /api/v1/inference/regenerate-url/:jobId endpoint
- **REQ-12.4**: Validate authentication token
- **REQ-12.6**: Log regeneration requests
- **REQ-12.10**: Rate limiting (10 requests per minute per scanId)

## Implementation

### Endpoint

**POST** `/api/v1/inference/regenerate-url/:jobId`

### Authentication

The endpoint uses API key authentication via the `x-inference-api-key` header. This is the same authentication mechanism used by the AI Worker for callbacks.

### Request

```http
POST /api/v1/inference/regenerate-url/123e4567-e89b-12d3-a456-426614174000 HTTP/1.1
Host: localhost:3000
x-inference-api-key: your-inference-callback-secret
```

### Response

#### Success (200 OK)

```json
{
  "jobId": "123e4567-e89b-12d3-a456-426614174000",
  "scanId": "scan-456",
  "presignedUrl": "https://s3.amazonaws.com/bucket/path?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=...",
  "expiresIn": 7200,
  "generatedAt": "2024-01-15T10:30:00.000Z"
}
```

#### Error Responses

**401 Unauthorized** - Invalid or missing API key
```json
{
  "statusCode": 401,
  "message": "Invalid API key"
}
```

**404 Not Found** - Job or scan not found
```json
{
  "statusCode": 404,
  "message": "Job not found"
}
```

**429 Too Many Requests** - Rate limit exceeded
```json
{
  "statusCode": 400,
  "message": "Rate limit exceeded: maximum 10 requests per minute per scan"
}
```

## Features

### 1. Job Validation

The endpoint validates that the job exists by checking Redis cache:
- Retrieves job data from `job:{jobId}` key
- Extracts scanId from job data
- Validates scan exists in database

### 2. Rate Limiting

Implements rate limiting per scanId:
- Maximum 10 requests per minute per scan
- Uses Redis counter with 60-second TTL
- Key format: `ratelimit:presigned-url:{scanId}`

### 3. Presigned URL Generation

Generates new S3 presigned URL:
- 7200 seconds (2 hours) expiry
- Uses StorageService.getSignedDownloadUrl()
- Returns URL with expiration information

### 4. Logging

Logs all regeneration requests with:
- Timestamp
- Job ID
- Scan ID
- Case ID
- Structured JSON format

## Code Changes

### Files Modified

1. **src/modules/inference/inference.controller.ts**
   - Added `regeneratePresignedUrl` endpoint
   - Uses API key authentication
   - Returns presigned URL response

2. **src/modules/inference/inference.service.ts**
   - Added `regeneratePresignedUrl` method
   - Implements job validation
   - Implements rate limiting
   - Generates new presigned URL
   - Logs regeneration requests

## Testing

### Unit Tests

Created test file: `test/inference-url-regeneration.spec.ts`

Test cases:
1. ✅ Successfully regenerate presigned URL for valid job
2. ✅ Throw NotFoundException when job does not exist
3. ✅ Throw NotFoundException when scan does not exist
4. ✅ Enforce rate limiting (10 requests per minute)
5. ✅ Increment rate limit counter on successful regeneration

### Manual Testing

To test the endpoint manually:

1. Start the backend server:
   ```bash
   npm run start:dev
   ```

2. Create a test job (via inference start endpoint)

3. Test URL regeneration:
   ```bash
   curl -X POST http://localhost:3000/api/v1/inference/regenerate-url/{jobId} \
     -H "x-inference-api-key: your-secret-key"
   ```

4. Test rate limiting (make 11 requests within 1 minute):
   ```bash
   for i in {1..11}; do
     curl -X POST http://localhost:3000/api/v1/inference/regenerate-url/{jobId} \
       -H "x-inference-api-key: your-secret-key"
     echo ""
   done
   ```

## Integration with AI Worker

The AI Worker can use this endpoint when it detects an expired presigned URL:

```python
import requests

def regenerate_presigned_url(job_id: str, api_key: str) -> str:
    """
    Regenerate presigned URL for a job
    
    Args:
        job_id: The job ID
        api_key: The inference callback API key
        
    Returns:
        New presigned URL
    """
    url = f"http://backend:3000/api/v1/inference/regenerate-url/{job_id}"
    headers = {"x-inference-api-key": api_key}
    
    response = requests.post(url, headers=headers)
    response.raise_for_status()
    
    data = response.json()
    return data["presignedUrl"]
```

## Security Considerations

1. **Authentication**: Uses the same API key as callback endpoint (INFERENCE_CALLBACK_SECRET)
2. **Rate Limiting**: Prevents abuse with 10 requests/minute per scan
3. **Job Validation**: Ensures only valid jobs can regenerate URLs
4. **Logging**: All requests are logged for audit purposes

## Performance Considerations

1. **Redis Cache**: Fast job lookup using Redis
2. **Rate Limiting**: Efficient Redis-based counter
3. **S3 URL Generation**: Minimal overhead, no S3 API calls

## Future Enhancements

1. Add metrics for URL regeneration requests
2. Add alerting for high regeneration rates
3. Consider implementing exponential backoff for repeated regenerations
4. Add support for batch URL regeneration

## Deployment Notes

1. Ensure INFERENCE_CALLBACK_SECRET is set in environment
2. Ensure Redis is available for rate limiting
3. Ensure S3 credentials are configured
4. Monitor rate limit counters in Redis

## Related Tasks

- Task 2.6: Update InferenceQueueService to support both Bull and RabbitMQ
- Task 4.1: Create callback retry consumer
- Task 5.5: Implement S3 presigned URL expiry handler (AI Worker)

## Status

✅ **Completed**

- Endpoint implemented
- Rate limiting implemented
- Logging implemented
- Unit tests created
- Documentation completed
