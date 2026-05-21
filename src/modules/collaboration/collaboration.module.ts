import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CollaborationController } from './collaboration.controller';
import { CollaborationService } from './collaboration.service';
import { Collaboration } from './entities/collaboration.entity';
import { Case } from '../cases/entities/case.entity';
import { CaseStatusHistory } from '../cases/entities/case-status-history.entity';
import { Status } from '../cases/entities/status.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Collaboration, Case, CaseStatusHistory, Status])],
  controllers: [CollaborationController],
  providers: [CollaborationService],
  exports: [CollaborationService],
})
export class CollaborationModule {}
