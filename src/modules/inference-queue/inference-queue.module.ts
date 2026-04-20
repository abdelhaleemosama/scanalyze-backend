import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { InferenceQueueService } from './inference-queue.service';
import { InferenceQueueProcessor } from './inference-queue.processor';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'inference',
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        timeout: 300000, // 5 minutes
        removeOnComplete: 100,
        removeOnFail: 500,
      },
    }),
  ],
  providers: [InferenceQueueService, InferenceQueueProcessor],
  exports: [InferenceQueueService],
})
export class InferenceQueueModule {}
