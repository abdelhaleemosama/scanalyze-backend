import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { ScanQueueService } from './scan-queue.service';
import { ScanQueueProcessor } from './scan-queue.processor';
import { DicomProcessorService } from './dicom-processor.service';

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
  ],
  providers: [ScanQueueService, ScanQueueProcessor, DicomProcessorService],
  exports: [ScanQueueService],
})
export class ScanQueueModule {}
