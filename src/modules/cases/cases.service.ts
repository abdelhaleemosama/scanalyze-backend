import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, QueryFailedError } from 'typeorm';
import { Case } from './entities/case.entity';
import { Status } from './entities/status.entity';
import { CaseStatusHistory } from './entities/case-status-history.entity';
import { CreateCaseDto } from './dto/create-case.dto';
import { UpdateCaseDto } from './dto/update-case.dto';
import { FilterCasesDto } from './dto/filter-cases.dto';
import { createPaginatedResult } from '../../common/pagination/paginated-result.interface';
import { CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { RoleEnum } from '../../common/enums/role.enum';
import { AssignmentTypeEnum } from '../../common/enums/assignment-type.enum';
import { CASE_STATUS_NAMES } from './constants/case-status.constants';

@Injectable()
export class CasesService {
  constructor(
    @InjectRepository(Case)
    private caseRepository: Repository<Case>,
    @InjectRepository(Status)
    private statusRepository: Repository<Status>,
    @InjectRepository(CaseStatusHistory)
    private caseStatusHistoryRepository: Repository<CaseStatusHistory>,
  ) {}

  async findAll(filters: FilterCasesDto, user: CurrentUserPayload) {
    const { page = 1, limit = 20, sortBy = 'created_at', sortOrder = 'DESC' } = filters;
    
    const query = this.caseRepository
      .createQueryBuilder('case')
      .leftJoinAndSelect('case.patient', 'patient')
      .leftJoinAndSelect('case.assignedDoctor', 'assignedDoctor')
      .leftJoinAndSelect('case.specialty', 'specialty')
      .leftJoinAndSelect('case.caseStatus', 'caseStatus');

    if (user.role === RoleEnum.DOCTOR) {
      query.andWhere('case.assigned_doctor_id = :doctorId', { doctorId: user.sub });
    }

    if (filters.status) {
      query.andWhere('caseStatus.status_name = :status', { status: filters.status });
    }

    if (filters.assignedDoctorId) {
      query.andWhere('case.assigned_doctor_id = :assignedDoctorId', {
        assignedDoctorId: filters.assignedDoctorId,
      });
    }

    if (filters.patientId) {
      query.andWhere('case.patient_id = :patientId', { patientId: filters.patientId });
    }

    if (filters.specialtyId) {
      query.andWhere('case.specialty_id = :specialtyId', { specialtyId: filters.specialtyId });
    }

    if (filters.assignmentType) {
      query.andWhere('case.assignment_type = :assignmentType', {
        assignmentType: filters.assignmentType,
      });
    }

    if (filters.fromDate) {
      query.andWhere('case.created_at >= :fromDate', { fromDate: new Date(filters.fromDate) });
    }

    if (filters.toDate) {
      query.andWhere('case.created_at <= :toDate', { toDate: new Date(filters.toDate) });
    }

    if (filters.search) {
      query.andWhere(
        '(CAST(case.case_id AS text) ILIKE :search OR CAST(case.patient_id AS text) ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    const [data, total] = await query
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy(`case.${sortBy}`, sortOrder)
      .getManyAndCount();

    return createPaginatedResult(data, total, page, limit);
  }

  async getStatusCounts(user: CurrentUserPayload): Promise<Record<string, number>> {
    const query = this.caseRepository
      .createQueryBuilder('case')
      .select('caseStatus.status_name', 'status')
      .addSelect('COUNT(case.case_id)', 'count')
      .leftJoin('case.caseStatus', 'caseStatus')
      .groupBy('caseStatus.status_name');

    // Doctors only see their own cases
    if (user.role === RoleEnum.DOCTOR) {
      query.where('case.assigned_doctor_id = :doctorId', { doctorId: user.sub });
    }

    const rows: { status: string; count: string }[] = await query.getRawMany();

    const counts: Record<string, number> = {};
    for (const row of rows) {
      counts[row.status] = Number(row.count);
    }
    return counts;
  }

  async findOne(id: string, user: CurrentUserPayload) {
    const caseRecord = await this.caseRepository.findOne({
      where: { case_id: id },
      relations: ['patient', 'assignedDoctor', 'specialty', 'caseStatus'],
    });

    if (!caseRecord) {
      throw new NotFoundException('Case not found');
    }

    if (user.role === RoleEnum.DOCTOR && caseRecord.assigned_doctor_id !== user.sub) {
      throw new ForbiddenException('You do not have access to this case');
    }

    return caseRecord;
  }

  async getCaseDetails(id: string, user: CurrentUserPayload) {
    const query = this.caseRepository
      .createQueryBuilder('case')
      .leftJoinAndSelect('case.patient', 'patient')
      .leftJoinAndSelect('case.assignedDoctor', 'assignedDoctor')
      .leftJoinAndSelect('assignedDoctor.role', 'doctorRole')
      .leftJoinAndSelect('case.specialty', 'specialty')
      .leftJoinAndSelect('case.caseStatus', 'caseStatus')
      .where('case.case_id = :id', { id });

    const caseRecord = await query.getOne();

    if (!caseRecord) {
      throw new NotFoundException('Case not found');
    }

    if (user.role === RoleEnum.DOCTOR && caseRecord.assigned_doctor_id !== user.sub) {
      throw new ForbiddenException('You do not have access to this case');
    }

    // Get scans for this case
    const scans = await this.caseRepository.manager
      .createQueryBuilder()
      .select('scan')
      .from('scan', 'scan')
      .where('scan.case_id = :caseId', { caseId: id })
      .orderBy('scan.ingestion_date', 'DESC')
      .getMany();

    // Get AI diagnoses for this case
    const diagnoses = await this.caseRepository.manager
      .createQueryBuilder()
      .select('diagnosis')
      .from('ai_diagnosis', 'diagnosis')
      .leftJoinAndSelect('diagnosis.modelVersion', 'modelVersion')
      .where('diagnosis.case_id = :caseId', { caseId: id })
      .orderBy('diagnosis.inference_timestamp', 'DESC')
      .getMany();

    // Get visualizations for diagnoses
    for (const diagnosis of diagnoses) {
      const visualizations = await this.caseRepository.manager
        .createQueryBuilder()
        .select('viz')
        .from('visualization', 'viz')
        .where('viz.diagnosis_id = :diagnosisId', { diagnosisId: diagnosis.diagnosis_id })
        .getMany();
      (diagnosis as any).visualizations = visualizations;

      const sourceArtifactPath = (diagnosis as any).visualization_source_artifact_path;
      (diagnosis as any).visualization_source = sourceArtifactPath
        ? {
            diagnosis_id: diagnosis.diagnosis_id,
            case_id: diagnosis.case_id,
            source_artifact_path: sourceArtifactPath,
            metadata: (diagnosis as any).visualization_source_metadata || null,
            created_at: (diagnosis as any).visualization_source_created_at || null,
          }
        : null;
      (diagnosis as any).has_visualization_source = Boolean(sourceArtifactPath);
    }

    return {
      ...caseRecord,
      scans,
      aiDiagnoses: diagnoses,
    };
  }

  async create(dto: CreateCaseDto) {
    const newScanStatus = await this.statusRepository.findOne({
      where: { status_name: CASE_STATUS_NAMES.NEW_SCAN },
    });

    if (!newScanStatus) {
      throw new NotFoundException('New Scan status not found');
    }

    const caseRecord = this.caseRepository.create({
      patient_id: dto.patient_id,
      specialty_id: dto.specialty_id || null,
      case_status_id: newScanStatus.status_id,
      assignment_type: dto.assignment_type || AssignmentTypeEnum.MANUAL,
      assigned_doctor_id: null,
    });

    const savedCase = await this.caseRepository.save(caseRecord);

    await this.caseStatusHistoryRepository.save({
      case_id: savedCase.case_id,
      status_id: newScanStatus.status_id,
    });

    return savedCase;
  }

  async update(id: string, dto: UpdateCaseDto, user: CurrentUserPayload) {
    const caseRecord = await this.findOne(id, user);

    if (caseRecord.finalized_at) {
      throw new ForbiddenException('Cannot modify a finalized case');
    }

    if (dto.patient_id) caseRecord.patient_id = dto.patient_id;
    if (dto.specialty_id) caseRecord.specialty_id = dto.specialty_id;
    if (dto.assignment_type) caseRecord.assignment_type = dto.assignment_type;

    return this.caseRepository.save(caseRecord);
  }

  async assignDoctor(caseId: string, doctorId: string) {
    const caseRecord = await this.caseRepository.findOne({
      where: { case_id: caseId },
    });

    if (!caseRecord) {
      throw new NotFoundException('Case not found');
    }

    if (caseRecord.finalized_at) {
      throw new ForbiddenException('Cannot assign a doctor to a finalized case');
    }

    caseRecord.assigned_doctor_id = doctorId;
    const assignedStatus = await this.statusRepository.findOne({
      where: { status_name: CASE_STATUS_NAMES.ASSIGNED },
    });

    if (assignedStatus) {
      caseRecord.case_status_id = assignedStatus.status_id;
    }

    await this.caseRepository.save(caseRecord);

    return this.caseRepository.findOne({
      where: { case_id: caseId },
      relations: ['patient', 'assignedDoctor', 'specialty', 'caseStatus'],
    });
  }

  async updateStatus(
    caseId: string,
    statusId: string | undefined,
    user: CurrentUserPayload,
    statusName?: string,
  ) {
    const caseRecord = await this.findOne(caseId, user);

    if (!statusId && !statusName) {
      throw new BadRequestException('status_id or status_name is required');
    }

    const status = await this.statusRepository.findOne({
      where: statusId ? { status_id: statusId } : { status_name: statusName },
    });

    if (!status) {
      throw new NotFoundException('Status not found');
    }

    caseRecord.case_status_id = status.status_id;

    const normalizedStatusName = status.status_name.trim().toLowerCase();
    const finalizedStatusNames = [
      CASE_STATUS_NAMES.FINALIZED,
      CASE_STATUS_NAMES.ARCHIVED,
    ].map((statusName) => statusName.toLowerCase());

    if (finalizedStatusNames.includes(normalizedStatusName)) {
      caseRecord.finalized_at = new Date();
    }

    await this.caseRepository.save(caseRecord);

    await this.caseStatusHistoryRepository.save({
      case_id: caseId,
      status_id: status.status_id,
    });

    return this.findOne(caseId, user);
  }

  async getStatusHistory(caseId: string) {
    return this.caseStatusHistoryRepository.find({
      where: { case_id: caseId },
      relations: ['status'],
      order: { changed_at: 'DESC' },
    });
  }

  async delete(id: string) {
    const caseRecord = await this.caseRepository.findOne({
      where: { case_id: id },
    });

    if (!caseRecord) {
      throw new NotFoundException('Case not found');
    }

    try {
      await this.caseRepository.manager.transaction(async (manager) => {
        // A case always has status-history rows; remove them first.
        await manager.delete(CaseStatusHistory, { case_id: id });
        await manager.delete(Case, { case_id: id });
      });
    } catch (error) {
      if (error instanceof QueryFailedError && (error as { code?: string }).code === '23503') {
        throw new ConflictException(
          'Cannot delete case because it is referenced by related records (scan, report, diagnosis, feedback, or collaboration). Remove dependent records first.',
        );
      }

      throw error;
    }

    return { message: 'Case deleted successfully' };
  }
}
