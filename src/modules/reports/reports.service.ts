import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Report } from './entities/report.entity';
import { CreateReportDto } from './dto/create-report.dto';
import { UpdateReportDto } from './dto/update-report.dto';

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Report)
    private reportRepository: Repository<Report>,
  ) {}

  async create(dto: CreateReportDto) {
    const report = this.reportRepository.create({
      case_id: dto.case_id,
      content: dto.content,
      is_final: dto.is_final || false,
    });

    return this.reportRepository.save(report);
  }

  async findByCase(caseId: string) {
    return this.reportRepository.find({
      where: { case_id: caseId },
      order: { created_at: 'DESC' },
    });
  }

  async findOne(id: string) {
    const report = await this.reportRepository.findOne({
      where: { report_id: id },
      relations: ['case'],
    });

    if (!report) {
      throw new NotFoundException('Report not found');
    }

    return report;
  }

  async update(id: string, dto: UpdateReportDto) {
    const report = await this.findOne(id);

    if (report.is_final) {
      throw new ForbiddenException('Cannot modify a finalized report');
    }

    if (report.case?.finalized_at) {
      throw new ForbiddenException('Cannot modify a report belonging to a finalized case');
    }

    if (dto.content) {
      report.content = dto.content;
    }
    if (typeof dto.is_final === 'boolean') {
      report.is_final = dto.is_final;
    }

    return this.reportRepository.save(report);
  }

  async finalize(id: string) {
    const report = await this.findOne(id);
    report.is_final = true;
    const savedReport = await this.reportRepository.save(report);
    return { message: 'Report finalized successfully', report: savedReport };
  }
}
