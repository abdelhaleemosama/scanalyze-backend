import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { ScanQueueService } from './scan-queue.service';
import { ScanQueueProcessor } from './scan-queue.processor';
import { DicomProcessorService } from './dicom-processor.service';
import { RabbitmqModule } from '../rabbitmq/rabbitmq.module';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'scan-ingestion',
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
        timeout: 120000, // 2 minutes
        removeOnComplete: 200,
        removeOnFail: 1000,
      },
    }),
    RabbitmqModule, // Import RabbitMQ module for RabbitMQPublisherService
  ],
  providers: [ScanQueueService, ScanQueueProcessor, DicomProcessorService],
  exports: [ScanQueueService, DicomProcessorService],
})
export class ScanQueueModule {}
