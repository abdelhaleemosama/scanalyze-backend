import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Case } from '../cases/entities/case.entity';
import { AiDiagnosis } from '../inference/entities/ai-diagnosis.entity';
import { DoctorFeedback } from '../feedback/entities/doctor-feedback.entity';
import { Status } from '../cases/entities/status.entity';
import { CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { RoleEnum } from '../../common/enums/role.enum';
import { CASE_STATUS_NAMES } from '../cases/constants/case-status.constants';

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Case)
    private caseRepository: Repository<Case>,
    @InjectRepository(AiDiagnosis)
    private diagnosisRepository: Repository<AiDiagnosis>,
    @InjectRepository(DoctorFeedback)
    private feedbackRepository: Repository<DoctorFeedback>,
    @InjectRepository(Status)
    private statusRepository: Repository<Status>,
  ) {}

  async getActiveCases(user: CurrentUserPayload, limit: number = 10) {
    const inactiveStatusNames = [CASE_STATUS_NAMES.FINALIZED, CASE_STATUS_NAMES.ARCHIVED].map(
      (statusName) => statusName.toLowerCase(),
    );

    const queryBuilder = this.caseRepository
      .createQueryBuilder('case')
      .leftJoinAndSelect('case.patient', 'patient')
      .leftJoinAndSelect('case.caseStatus', 'status')
      .leftJoinAndSelect('case.assignedDoctor', 'doctor')
      .where('LOWER(status.status_name) NOT IN (:...inactiveStatusNames)', {
        inactiveStatusNames,
      });

    // Doctors only see their assigned cases
    if (user.role === RoleEnum.DOCTOR) {
      queryBuilder.andWhere('case.assigned_doctor_id = :doctorId', {
        doctorId: user.sub,
      });
    }

    const [cases, total] = await queryBuilder
      .orderBy('case.created_at', 'DESC')
      .take(limit)
      .getManyAndCount();

    return {
      total,
      cases: cases.map((c) => ({
        case_id: c.case_id,
        patient_name: c.patient?.name,
        status: c.caseStatus?.status_name,
        assigned_doctor: c.assignedDoctor?.username,
        created_at: c.created_at,
      })),
    };
  }

  async getAiPerformance() {
    const totalDiagnoses = await this.diagnosisRepository.count();

    const avgConfidence = await this.diagnosisRepository
      .createQueryBuilder('diagnosis')
      .select('AVG(diagnosis.confidence_score)', 'avg')
      .where('diagnosis.confidence_score IS NOT NULL')
      .getRawOne();

    const feedbackStats = await this.feedbackRepository
      .createQueryBuilder('feedback')
      .select('feedback.feedback_type', 'type')
      .addSelect('COUNT(*)', 'count')
      .groupBy('feedback.feedback_type')
      .getRawMany();

    const confirmations = feedbackStats.find((f) => f.type === 'confirmation')?.count || 0;
    const corrections = feedbackStats.find((f) => f.type === 'correction')?.count || 0;
    const flags = feedbackStats.find((f) => f.type === 'flag')?.count || 0;

    const totalFeedback = confirmations + corrections + flags;
    const accuracyRate = totalFeedback > 0 ? (confirmations / totalFeedback) * 100 : 0;

    return {
      totalDiagnoses,
      averageConfidence: parseFloat(avgConfidence?.avg || '0'),
      accuracyRate: parseFloat(accuracyRate.toFixed(2)),
      feedback: {
        confirmations,
        corrections,
        flags,
        total: totalFeedback,
      },
    };
  }

  async getFlaggedCases(limit: number = 20) {
    const flaggedStatus = await this.statusRepository.findOne({
      where: { status_name: CASE_STATUS_NAMES.COLLABORATION_PENDING },
    });

    if (!flaggedStatus) {
      return { total: 0, cases: [] };
    }

    const [cases, total] = await this.caseRepository.findAndCount({
      where: { case_status_id: flaggedStatus.status_id },
      relations: ['patient', 'caseStatus', 'assignedDoctor'],
      order: { updated_at: 'DESC' },
      take: limit,
    });

    return {
      total,
      cases: cases.map((c) => ({
        case_id: c.case_id,
        patient_name: c.patient?.name,
        assigned_doctor: c.assignedDoctor?.username,
        updated_at: c.updated_at,
      })),
    };
  }
}
