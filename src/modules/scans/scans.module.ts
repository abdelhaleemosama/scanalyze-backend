import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScansController } from './scans.controller';
import { ScansService } from './scans.service';
import { Scan } from './entities/scan.entity';
import { StorageModule } from '../storage/storage.module';
import { ScanQueueModule } from '../scan-queue/scan-queue.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Scan]),
    StorageModule,
    ScanQueueModule,
  ],
  controllers: [ScansController],
  providers: [ScansService],
  exports: [ScansService],
})
export class ScansModule {}
