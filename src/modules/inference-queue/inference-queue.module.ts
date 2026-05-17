import { Module, forwardRef } from '@nestjs/common';
import { InferenceQueueService } from './inference-queue.service';
import { RabbitmqModule } from '../rabbitmq/rabbitmq.module';
import { StorageModule } from '../storage/storage.module';
import { AdminModule } from '../admin/admin.module';

@Module({
  imports: [
    forwardRef(() => RabbitmqModule),
    StorageModule,
    AdminModule,
  ],
  providers: [InferenceQueueService],
  exports: [InferenceQueueService],
})
export class InferenceQueueModule {}
