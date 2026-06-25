import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { InferenceController } from './inference.controller';
import { InferenceService } from './inference.service';
import { InferenceClientService } from './inference-client.service';
import { InferencePollerService } from './inference-poller.service';
import { AnonymizationService } from './anonymization.service';
import { AiDiagnosis } from './entities/ai-diagnosis.entity';
import { Visualization } from './entities/visualization.entity';
import { ModelVersion } from './entities/model-version.entity';
import { Scan } from '../scans/entities/scan.entity';
import { Case } from '../cases/entities/case.entity';
import { Status } from '../cases/entities/status.entity';
import { CaseStatusHistory } from '../cases/entities/case-status-history.entity';
import { StorageModule } from '../storage/storage.module';
import { InferenceQueueModule } from '../inference-queue/inference-queue.module';
import { InferenceCallbackGuard } from '../../common/guards/inference-callback.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AiDiagnosis,
      Visualization,
      ModelVersion,
      Scan,
      Case,
      Status,
      CaseStatusHistory,
    ]),
    HttpModule,
    StorageModule,
    InferenceQueueModule,
  ],
  controllers: [InferenceController],
  providers: [
    InferenceService,
    InferenceClientService,
    InferencePollerService,
    AnonymizationService,
    InferenceCallbackGuard,
  ],
  exports: [InferenceService],
})
export class InferenceModule {}
