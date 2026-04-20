import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { StorageService } from './storage.service';
import { S3Adapter } from './s3.adapter';

@Module({
  imports: [ConfigModule],
  providers: [StorageService, S3Adapter],
  exports: [StorageService, S3Adapter],
})
export class StorageModule {}
