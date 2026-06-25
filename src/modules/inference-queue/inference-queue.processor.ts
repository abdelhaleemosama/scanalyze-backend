import { Logger } from '@nestjs/common';

export class InferenceQueueProcessor {
  private readonly logger = new Logger(InferenceQueueProcessor.name);

  logDeprecated() {
    this.logger.debug('Inference jobs are processed through RabbitMQ and the external AI worker.');
  }
}
