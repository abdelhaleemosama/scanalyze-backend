import { Module } from '@nestjs/common';
import { ScanQueueService } from './scan-queue.service';
import { DicomProcessorService } from './dicom-processor.service';
import { RabbitmqModule } from '../rabbitmq/rabbitmq.module';
import { AdminModule } from '../admin/admin.module';

@Module({
  imports: [
    RabbitmqModule,
    AdminModule,
  ],
  providers: [ScanQueueService, DicomProcessorService],
  exports: [ScanQueueService, DicomProcessorService],
})
export class ScanQueueModule {}
