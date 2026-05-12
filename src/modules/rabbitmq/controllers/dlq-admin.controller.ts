/**
 * DLQ Admin Controller
 * 
 * REST API endpoints for Dead Letter Queue (DLQ) management operations.
 * Provides administrative capabilities to list, inspect, retry, and purge
 * messages from DLQs.
 * 
 * Requirements:
 * - REQ-10.6: GET /api/v1/admin/dlq/messages endpoint to list DLQ messages
 * - REQ-10.7: POST /api/v1/admin/dlq/retry/:messageId endpoint to republish from DLQ
 * - REQ-10.8: DELETE /api/v1/admin/dlq/purge endpoint to clear all DLQ messages
 * - REQ-14.1-14.4: DLQ management operations
 * 
 * Authorization:
 * - All endpoints require JWT authentication
 * - All endpoints require ADMIN role
 */

import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { DLQAdminService } from '../services/dlq-admin.service';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { RoleEnum } from '../../../common/enums/role.enum';

/**
 * DLQ Admin Controller
 * 
 * Provides REST API endpoints for managing Dead Letter Queues.
 * All endpoints require admin authentication and authorization.
 */
@ApiTags('admin/dlq')
@Controller('admin/dlq')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleEnum.ADMIN)
@ApiBearerAuth()
export class DLQAdminController {
  private readonly logger = new Logger(DLQAdminController.name);

  constructor(private readonly dlqAdminService: DLQAdminService) {}

  /**
   * Get statistics for all DLQs
   * 
   * Returns message counts and alert status for all configured DLQs.
   * Useful for monitoring DLQ health and identifying queues that need attention.
   * 
   * @returns Array of DLQ statistics
   */
  @Get('stats')
  @ApiOperation({
    summary: 'Get DLQ statistics',
    description: 'Retrieve message counts and alert status for all Dead Letter Queues',
  })
  @ApiResponse({
    status: 200,
    description: 'DLQ statistics retrieved successfully',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          queue: { type: 'string', example: 'inference.jobs.dlq' },
          messageCount: { type: 'number', example: 5 },
          consumerCount: { type: 'number', example: 0 },
          alertThresholdExceeded: { type: 'boolean', example: false },
        },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - JWT token missing or invalid',
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - User does not have ADMIN role',
  })
  async getDLQStats() {
    this.logger.log('GET /admin/dlq/stats - Retrieving DLQ statistics');
    return this.dlqAdminService.getDLQStats();
  }

  /**
   * List messages from a specific DLQ
   * 
   * Requirement REQ-10.6: Provide endpoint to list DLQ messages
   * 
   * Retrieves messages from the specified DLQ without removing them.
   * Messages are returned with their content, properties, and death information.
   * 
   * @param queueName - Name of the DLQ to list messages from
   * @param limit - Maximum number of messages to retrieve (default: 100, max: 1000)
   * @returns Array of DLQ messages
   */
  @Get('messages')
  @ApiOperation({
    summary: 'List DLQ messages',
    description: 'Retrieve messages from a Dead Letter Queue without removing them',
  })
  @ApiQuery({
    name: 'queue',
    required: true,
    description: 'Name of the DLQ to list messages from',
    example: 'inference.jobs.dlq',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: 'Maximum number of messages to retrieve',
    example: 100,
    type: Number,
  })
  @ApiResponse({
    status: 200,
    description: 'Messages retrieved successfully',
    schema: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          messageId: { type: 'string', example: 'abc123-def456' },
          queue: { type: 'string', example: 'inference.jobs.dlq' },
          content: { type: 'object' },
          properties: {
            type: 'object',
            properties: {
              contentType: { type: 'string', example: 'application/json' },
              correlationId: { type: 'string' },
              timestamp: { type: 'number' },
              appId: { type: 'string', example: 'scanalyze-backend' },
              priority: { type: 'number', example: 5 },
            },
          },
          deathInfo: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                reason: { type: 'string', example: 'rejected' },
                queue: { type: 'string', example: 'inference.jobs' },
                time: { type: 'string', format: 'date-time' },
                exchange: { type: 'string', example: 'scanalyze.inference' },
                routingKeys: { type: 'array', items: { type: 'string' } },
                count: { type: 'number', example: 1 },
              },
            },
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad Request - Invalid queue name or limit',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - JWT token missing or invalid',
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - User does not have ADMIN role',
  })
  async listDLQMessages(
    @Query('queue') queueName: string,
    @Query('limit') limit?: number,
  ) {
    this.logger.log(
      `GET /admin/dlq/messages - Listing messages from queue: ${queueName}, limit: ${limit || 100}`,
    );

    const messageLimit = Math.min(limit || 100, 1000);
    return this.dlqAdminService.listDLQMessages(queueName, messageLimit);
  }

  /**
   * Inspect a specific message in a DLQ
   * 
   * Retrieves detailed information about a specific message in a DLQ.
   * Useful for investigating why a message failed and determining if it should be retried.
   * 
   * @param queueName - Name of the DLQ
   * @param messageId - ID of the message to inspect
   * @returns DLQ message details
   */
  @Get('messages/:messageId')
  @ApiOperation({
    summary: 'Inspect a specific DLQ message',
    description: 'Retrieve detailed information about a specific message in a DLQ',
  })
  @ApiParam({
    name: 'messageId',
    description: 'ID of the message to inspect',
    example: 'abc123-def456',
  })
  @ApiQuery({
    name: 'queue',
    required: true,
    description: 'Name of the DLQ containing the message',
    example: 'inference.jobs.dlq',
  })
  @ApiResponse({
    status: 200,
    description: 'Message details retrieved successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Message not found in the specified DLQ',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - JWT token missing or invalid',
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - User does not have ADMIN role',
  })
  async inspectMessage(
    @Param('messageId') messageId: string,
    @Query('queue') queueName: string,
  ) {
    this.logger.log(
      `GET /admin/dlq/messages/${messageId} - Inspecting message in queue: ${queueName}`,
    );
    return this.dlqAdminService.inspectMessage(queueName, messageId);
  }

  /**
   * Retry a failed message from DLQ
   * 
   * Requirement REQ-10.7: Provide endpoint to republish message from DLQ
   * Requirement REQ-8.10: Manually retry jobs from DLQ
   * 
   * Republishes a message from the DLQ to its original exchange and routing key.
   * The message is removed from the DLQ after successful republishing.
   * Retry count is reset to 0 to give the message a fresh chance.
   * 
   * @param messageId - ID of the message to retry
   * @param queueName - Name of the DLQ containing the message
   * @returns Retry result
   */
  @Post('retry/:messageId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Retry a failed message',
    description: 'Republish a message from DLQ to its original queue for reprocessing',
  })
  @ApiParam({
    name: 'messageId',
    description: 'ID of the message to retry',
    example: 'abc123-def456',
  })
  @ApiQuery({
    name: 'queue',
    required: true,
    description: 'Name of the DLQ containing the message',
    example: 'inference.jobs.dlq',
  })
  @ApiResponse({
    status: 200,
    description: 'Message retried successfully',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean', example: true },
        messageId: { type: 'string', example: 'abc123-def456' },
      },
    },
  })
  @ApiResponse({
    status: 404,
    description: 'Message not found in the specified DLQ',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - JWT token missing or invalid',
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - User does not have ADMIN role',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error - Failed to retry message',
  })
  async retryMessage(
    @Param('messageId') messageId: string,
    @Query('queue') queueName: string,
  ) {
    this.logger.log(
      `POST /admin/dlq/retry/${messageId} - Retrying message from queue: ${queueName}`,
    );
    return this.dlqAdminService.retryMessage(queueName, messageId);
  }

  /**
   * Purge all messages from a DLQ
   * 
   * Requirement REQ-10.8: Provide endpoint to clear all DLQ messages
   * 
   * Removes all messages from the specified DLQ.
   * This is a destructive operation and should be used with caution.
   * Typically used after investigating and resolving the root cause of failures.
   * 
   * @param queueName - Name of the DLQ to purge
   * @returns Purge result with count of messages removed
   */
  @Delete('purge')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Purge all messages from a DLQ',
    description: 'Remove all messages from a Dead Letter Queue (destructive operation)',
  })
  @ApiQuery({
    name: 'queue',
    required: true,
    description: 'Name of the DLQ to purge',
    example: 'inference.jobs.dlq',
  })
  @ApiResponse({
    status: 200,
    description: 'DLQ purged successfully',
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean', example: true },
        messagesPurged: { type: 'number', example: 15 },
        queue: { type: 'string', example: 'inference.jobs.dlq' },
      },
    },
  })
  @ApiResponse({
    status: 400,
    description: 'Bad Request - Invalid queue name',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - JWT token missing or invalid',
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - User does not have ADMIN role',
  })
  @ApiResponse({
    status: 500,
    description: 'Internal server error - Failed to purge DLQ',
  })
  async purgeDLQ(@Query('queue') queueName: string) {
    this.logger.log(
      `DELETE /admin/dlq/purge - Purging queue: ${queueName}`,
    );
    return this.dlqAdminService.purgeDLQ(queueName);
  }
}
