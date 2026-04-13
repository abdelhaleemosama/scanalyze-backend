import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { Case } from '../cases/entities/case.entity';
import { AiDiagnosis } from '../inference/entities/ai-diagnosis.entity';
import { DoctorFeedback } from '../feedback/entities/doctor-feedback.entity';
import { Status } from '../cases/entities/status.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Case, AiDiagnosis, DoctorFeedback, Status])],
  controllers: [DashboardController],
  providers: [DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}
