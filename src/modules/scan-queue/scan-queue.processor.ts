import { Logger } from '@nestjs/common';

export class ScanQueueProcessor {
  private readonly logger = new Logger(ScanQueueProcessor.name);

  logDeprecated() {
    this.logger.debug('Scan ingestion is processed by the RabbitMQ clinic scan consumer.');
  }
}
