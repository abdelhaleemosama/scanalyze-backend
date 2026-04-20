import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DoctorFeedback } from './entities/doctor-feedback.entity';
import { SubmitFeedbackDto } from './dto/submit-feedback.dto';
import { PaginationDto } from '../../common/pagination/pagination.dto';
import { createPaginatedResult } from '../../common/pagination/paginated-result.interface';

@Injectable()
export class FeedbackService {
  constructor(
    @InjectRepository(DoctorFeedback)
    private feedbackRepository: Repository<DoctorFeedback>,
  ) {}

  async create(dto: SubmitFeedbackDto, doctorId: string) {
    const feedback = this.feedbackRepository.create({
      case_id: dto.case_id,
      doctor_id: doctorId,
      feedback_type: dto.feedback_type,
      correct_diagnosis: dto.correct_diagnosis || null,
      description: dto.description || null,
    });

    return this.feedbackRepository.save(feedback);
  }

  async findByCase(caseId: string) {
    return this.feedbackRepository.find({
      where: { case_id: caseId },
      relations: ['doctor'],
      order: { submitted_at: 'DESC' },
    });
  }

  async findAll(pagination: PaginationDto) {
    const { page = 1, limit = 20 } = pagination;

    const [data, total] = await this.feedbackRepository.findAndCount({
      relations: ['case', 'doctor'],
      skip: (page - 1) * limit,
      take: limit,
      order: { submitted_at: 'DESC' },
    });

    return createPaginatedResult(data, total, page, limit);
  }

  async getTrends() {
    const totalFeedback = await this.feedbackRepository.count();

    // Feedback by type
    const feedbackByType = await this.feedbackRepository
      .createQueryBuilder('feedback')
      .select('feedback.feedback_type', 'type')
      .addSelect('COUNT(*)', 'count')
      .groupBy('feedback.feedback_type')
      .getRawMany();

    // Feedback by model version (via diagnosis)
    const feedbackByModel = await this.feedbackRepository
      .createQueryBuilder('feedback')
      .leftJoin('ai_diagnosis', 'diagnosis', 'diagnosis.case_id = feedback.case_id')
      .leftJoin('model_version', 'model', 'model.model_version_id = diagnosis.model_version_id')
      .select('model.version_number', 'model_version')
      .addSelect('COUNT(*)', 'count')
      .where('model.version_number IS NOT NULL')
      .groupBy('model.version_number')
      .getRawMany();

    // Average confidence for cases with feedback
    const avgConfidence = await this.feedbackRepository
      .createQueryBuilder('feedback')
      .leftJoin('ai_diagnosis', 'diagnosis', 'diagnosis.case_id = feedback.case_id')
      .select('AVG(diagnosis.confidence_score)', 'avg_confidence')
      .where('diagnosis.confidence_score IS NOT NULL')
      .getRawOne();

    // Feedback trends over last 30 days
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const recentTrends = await this.feedbackRepository
      .createQueryBuilder('feedback')
      .select('DATE(feedback.submitted_at)', 'date')
      .addSelect('COUNT(*)', 'count')
      .where('feedback.submitted_at >= :date', { date: thirtyDaysAgo })
      .groupBy('DATE(feedback.submitted_at)')
      .orderBy('DATE(feedback.submitted_at)', 'ASC')
      .getRawMany();

    return {
      total: totalFeedback,
      byType: feedbackByType.reduce((acc, item) => {
        acc[item.type] = parseInt(item.count);
        return acc;
      }, {} as Record<string, number>),
      byModel: feedbackByModel.map((item) => ({
        model_version: item.model_version,
        count: parseInt(item.count),
      })),
      averageConfidence: parseFloat(avgConfidence?.avg_confidence || '0'),
      last30Days: recentTrends.map((item) => ({
        date: item.date,
        count: parseInt(item.count),
      })),
    };
  }

  async findByDiagnosis(diagnosisId: string) {
    // Find feedback for cases that have this diagnosis
    const feedback = await this.feedbackRepository
      .createQueryBuilder('feedback')
      .leftJoin('ai_diagnosis', 'diagnosis', 'diagnosis.case_id = feedback.case_id')
      .where('diagnosis.diagnosis_id = :diagnosisId', { diagnosisId })
      .orderBy('feedback.submitted_at', 'DESC')
      .getMany();

    return feedback;
  }

  async findByDoctor(doctorId: string) {
    return this.feedbackRepository.find({
      where: { doctor_id: doctorId },
      relations: ['case'],
      order: { submitted_at: 'DESC' },
    });
  }
}
