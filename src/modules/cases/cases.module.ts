import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CasesController } from './cases.controller';
import { CasesService } from './cases.service';
import { Case } from './entities/case.entity';
import { Status } from './entities/status.entity';
import { CaseStatusHistory } from './entities/case-status-history.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Case, Status, CaseStatusHistory])],
  controllers: [CasesController],
  providers: [CasesService],
  exports: [CasesService],
})
export class CasesModule {}
