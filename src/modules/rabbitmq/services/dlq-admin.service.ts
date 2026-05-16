/**
 * DLQ Admin Service
 * 
 * This service provides administrative operations for Dead Letter Queues (DLQs),
 * including listing messages, retrying failed messages, and purging queues.
 * 
 * Requirements:
 * - REQ-10.6: GET /api/v1/admin/dlq/messages endpoint to list DLQ messages
 * - REQ-10.7: POST /api/v1/admin/dlq/retry/:messageId endpoint to republish from DLQ
 * - REQ-10.8: DELETE /api/v1/admin/dlq/purge endpoint to clear all DLQ messages
 * - REQ-10.10: Send alerts when DLQ message count exceeds 10
 * - REQ-14.1-14.4: DLQ management operations
 */

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AmqpConnection } from '@golevelup/nestjs-rabbitmq';
import { RABBITMQ_CONFIG } from '../rabbitmq.config';
import { Channel, Message } from 'amqplib';

/**
 * DLQ Message representation
 */
export interface DLQMessage {
  /**
   * Message ID
   */
  messageId: string;

  /**
   * Queue name where the message is located
   */
  queue: string;

  /**
   * Message content (parsed JSON)
   */
  content: any;

  /**
   * Message properties
   */
  properties: {
    contentType?: string;
    correlationId?: string;
    timestamp?: number;
    appId?: string;
    priority?: number;
    expiration?: string;
  };

  /**
   * Death information (why message was sent to DLQ)
   */
  deathInfo?: {
    reason?: string;
    queue?: string;
    time?: Date;
    exchange?: string;
    routingKeys?: string[];
    count?: number;
  }[];

  /**
   * Delivery tag for acknowledgment
   */
  deliveryTag: number;
}

/**
 * DLQ Statistics
 */
export interface DLQStats {
  /**
   * Queue name
   */
  queue: string;

  /**
   * Number of messages in the queue
   */
  messageCount: number;

  /**
   * Number of consumers
   */
  consumerCount: number;

  /**
   * Whether alert threshold is exceeded
   */
  alertThresholdExceeded: boolean;
}

/**
 * Result of a retry operation
 */
export interface RetryResult {
  /**
   * Whether the retry was successful
   */
  success: boolean;

  /**
   * Message ID that was retried
   */
  messageId?: string;

  /**
   * Error message if retry failed
   */
  error?: string;
}

/**
 * Result of a purge operation
 */
export interface PurgeResult {
  /**
   * Whether the purge was successful
   */
  success: boolean;

  /**
   * Number of messages purged
   */
  messagesPurged?: number;

  /**
   * Queue that was purged
   */
  queue?: string;

  /**
   * Error message if purge failed
   */
  error?: string;
}

@Injectable()
export class DLQAdminService {
  private readonly logger = new Logger(DLQAdminService.name);
  private readonly ALERT_THRESHOLD = 10; // REQ-10.10

  constructor(private readonly amqpConnection: AmqpConnection) {}

  /**
   * List all messages from a specific DLQ
   * 
   * Requirement REQ-10.6: Provide endpoint to list DLQ messages
   * 
   * @param queueName - Name of the DLQ to list messages from
   * @param limit - Maximum number of messages to retrieve (default: 100)
   * @returns Array of DLQ messages
   */
  async listDLQMessages(
    queueName: string,
    limit: number = 100,
  ): Promise<DLQMessage[]> {
    this.logger.log(`Listing messages from DLQ: ${queueName}, limit: ${limit}`);

    try {
      const channel = this.amqpConnection.channel;
      if (!channel) {
        throw new Error('RabbitMQ channel is not available');
      }

      const messages: DLQMessage[] = [];

      // Get messages from queue without consuming them (using basic.get)
      for (let i = 0; i < limit; i++) {
        const message = await channel.get(queueName, { noAck: false });

        if (!message) {
          // No more messages in queue
          break;
        }

        // Parse message content
        let content: any;
        try {
          content = JSON.parse(message.content.toString());
        } catch (error) {
          content = message.content.toString();
        }

        // Extract death information from x-death header
        const deathInfo = this.extractDeathInfo(message);

        const dlqMessage: DLQMessage = {
          messageId: message.properties.messageId || `msg-${i}`,
          queue: queueName,
          content,
          properties: {
            contentType: message.properties.contentType,
            correlationId: message.properties.correlationId,
            timestamp: message.properties.timestamp,
            appId: message.properties.appId,
            priority: message.properties.priority,
            expiration: message.properties.expiration,
          },
          deathInfo,
          deliveryTag: message.fields.deliveryTag,
        };

        messages.push(dlqMessage);

        // Requeue the message (nack with requeue=true) so it stays in DLQ
        await channel.nack(message, false, true);
      }

      this.logger.log(
        `Retrieved ${messages.length} messages from DLQ: ${queueName}`,
      );

      return messages;
    } catch (error) {
      this.logger.error(
        `Failed to list messages from DLQ ${queueName}: ${error.message}`,
      );
      throw error;
    }
  }

  /**
   * Get statistics for all DLQs
   * 
   * Requirement REQ-10.10: Alert when DLQ message count exceeds 10
   * 
   * @returns Array of DLQ statistics
   */
  async getDLQStats(): Promise<DLQStats[]> {
    this.logger.log('Retrieving DLQ statistics');

    try {
      const channel = this.amqpConnection.channel;
      if (!channel) {
        throw new Error('RabbitMQ channel is not available');
      }

      const dlqQueues = [
        RABBITMQ_CONFIG.INFERENCE_DLQ,
        RABBITMQ_CONFIG.SCAN_INGESTION_DLQ,
      ];

      const stats: DLQStats[] = [];

      for (const queueName of dlqQueues) {
        try {
          // Check queue status
          const queueInfo = await channel.checkQueue(queueName);

          const stat: DLQStats = {
            queue: queueName,
            messageCount: queueInfo.messageCount,
            consumerCount: queueInfo.consumerCount,
            alertThresholdExceeded: queueInfo.messageCount > this.ALERT_THRESHOLD,
          };

          stats.push(stat);

          // Log alert if threshold exceeded (REQ-10.10)
          if (stat.alertThresholdExceeded) {
            this.logger.warn(
              `ALERT: DLQ ${queueName} has ${queueInfo.messageCount} messages, ` +
              `exceeding threshold of ${this.ALERT_THRESHOLD}`,
            );
          }
        } catch (error) {
          this.logger.error(
            `Failed to get stats for DLQ ${queueName}: ${error.message}`,
          );
        }
      }

      return stats;
    } catch (error) {
      this.logger.error(`Failed to retrieve DLQ statistics: ${error.message}`);
      throw error;
    }
  }

  /**
   * Inspect a specific message in a DLQ
   * 
   * @param queueName - Name of the DLQ
   * @param messageId - ID of the message to inspect
   * @returns DLQ message details
   */
  async inspectMessage(
    queueName: string,
    messageId: string,
  ): Promise<DLQMessage> {
    this.logger.log(
      `Inspecting message ${messageId} in DLQ: ${queueName}`,
    );

    try {
      // List all messages and find the one with matching messageId
      const messages = await this.listDLQMessages(queueName, 1000);
      const message = messages.find(msg => msg.messageId === messageId);

      if (!message) {
        throw new NotFoundException(
          `Message ${messageId} not found in DLQ ${queueName}`,
        );
      }

      return message;
    } catch (error) {
      this.logger.error(
        `Failed to inspect message ${messageId} in DLQ ${queueName}: ${error.message}`,
      );
      throw error;
    }
  }

  /**
   * Retry a failed message by republishing it to the original queue
   * 
   * Requirement REQ-10.7: Provide endpoint to republish message from DLQ
   * Requirement REQ-8.10: Manually retry jobs from DLQ
   * 
   * @param queueName - Name of the DLQ
   * @param messageId - ID of the message to retry
   * @returns Retry result
   */
  async retryMessage(
    queueName: string,
    messageId: string,
  ): Promise<RetryResult> {
    this.logger.log(
      `Retrying message ${messageId} from DLQ: ${queueName}`,
    );

    try {
      const channel = this.amqpConnection.channel;
      if (!channel) {
        throw new Error('RabbitMQ channel is not available');
      }

      // Find the message in the DLQ
      let targetMessage: Message | null = null;
      let found = false;

      // Consume messages until we find the target
      for (let i = 0; i < 1000; i++) {
        const message = await channel.get(queueName, { noAck: false });

        if (!message) {
          break;
        }

        if (message.properties.messageId === messageId) {
          targetMessage = message;
          found = true;
          break;
        } else {
          // Requeue messages that don't match
          await channel.nack(message, false, true);
        }
      }

      if (!found || !targetMessage) {
        throw new NotFoundException(
          `Message ${messageId} not found in DLQ ${queueName}`,
        );
      }

      // Determine the original exchange and routing key from death info
      const deathInfo = this.extractDeathInfo(targetMessage);
      let exchange = RABBITMQ_CONFIG.INFERENCE_EXCHANGE;
      let routingKey = RABBITMQ_CONFIG.ROUTING_KEY_INFERENCE;

      if (deathInfo && deathInfo.length > 0) {
        const lastDeath = deathInfo[0];
        if (lastDeath.exchange) {
          exchange = lastDeath.exchange;
        }
        if (lastDeath.routingKeys && lastDeath.routingKeys.length > 0) {
          routingKey = lastDeath.routingKeys[0];
        }
      }

      // Parse message content
      let content: any;
      try {
        content = JSON.parse(targetMessage.content.toString());
      } catch (error) {
        content = targetMessage.content.toString();
      }

      // Reset retry count if present
      if (content.retryCount !== undefined) {
        content.retryCount = 0;
      }

      // Republish the message to the original exchange
      await channel.publish(
        exchange,
        routingKey,
        Buffer.from(JSON.stringify(content)),
        {
          ...targetMessage.properties,
          headers: {
            ...targetMessage.properties.headers,
            'x-retry-from-dlq': true,
            'x-retry-timestamp': Date.now(),
          },
        },
      );

      // Acknowledge the message from DLQ (remove it)
      await channel.ack(targetMessage);

      this.logger.log(
        `Successfully retried message ${messageId} from DLQ ${queueName} ` +
        `to exchange ${exchange} with routing key ${routingKey}`,
      );

      return {
        success: true,
        messageId,
      };
    } catch (error) {
      this.logger.error(
        `Failed to retry message ${messageId} from DLQ ${queueName}: ${error.message}`,
      );

      if (error instanceof NotFoundException) {
        throw error;
      }

      return {
        success: false,
        messageId,
        error: error.message,
      };
    }
  }

  /**
   * Purge all messages from a DLQ
   * 
   * Requirement REQ-10.8: Provide endpoint to clear all DLQ messages
   * 
   * @param queueName - Name of the DLQ to purge
   * @returns Purge result
   */
  async purgeDLQ(queueName: string): Promise<PurgeResult> {
    this.logger.log(`Purging DLQ: ${queueName}`);

    try {
      const channel = this.amqpConnection.channel;
      if (!channel) {
        throw new Error('RabbitMQ channel is not available');
      }

      // Purge the queue
      const result = await channel.purgeQueue(queueName);

      this.logger.log(
        `Successfully purged ${result.messageCount} messages from DLQ: ${queueName}`,
      );

      return {
        success: true,
        messagesPurged: result.messageCount,
        queue: queueName,
      };
    } catch (error) {
      this.logger.error(
        `Failed to purge DLQ ${queueName}: ${error.message}`,
      );

      return {
        success: false,
        queue: queueName,
        error: error.message,
      };
    }
  }

  /**
   * Extract death information from message headers
   * 
   * @param message - RabbitMQ message
   * @returns Array of death information
   */
  private extractDeathInfo(message: Message): DLQMessage['deathInfo'] {
    const xDeath = message.properties.headers?.['x-death'];

    if (!xDeath || !Array.isArray(xDeath)) {
      return undefined;
    }

    return xDeath.map(death => ({
      reason: death.reason,
      queue: death.queue,
      time: death.time ? new Date((death.time as any).value || (death.time as any)) : undefined,
      exchange: death.exchange,
      routingKeys: death['routing-keys'],
      count: death.count,
    }));
  }
}
