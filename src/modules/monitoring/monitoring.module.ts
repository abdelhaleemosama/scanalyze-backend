import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MonitoringController } from './monitoring.controller';
import { MonitoringService } from './monitoring.service';
import { MetricsService } from './metrics.service';
import { User } from '../users/entities/user.entity';
import { Patient } from '../patients/entities/patient.entity';
import { Case } from '../cases/entities/case.entity';
import { Scan } from '../scans/entities/scan.entity';
import { AiDiagnosis } from '../inference/entities/ai-diagnosis.entity';
import { Report } from '../reports/entities/report.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Patient,
      Case,
      Scan,
      AiDiagnosis,
      Report,
      AuditLog,
    ]),
  ],
  controllers: [MonitoringController],
  providers: [MonitoringService, MetricsService],
  exports: [MonitoringService, MetricsService],
})
export class MonitoringModule {}
