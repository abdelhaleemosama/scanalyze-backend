import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Patient } from './entities/patient.entity';
import { Case } from '../cases/entities/case.entity';
import { CreatePatientDto } from './dto/create-patient.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';
import { FilterPatientsDto } from './dto/filter-patients.dto';
import { createPaginatedResult } from '../../common/pagination/paginated-result.interface';

@Injectable()
export class PatientsService {
  constructor(
    @InjectRepository(Patient)
    private patientRepository: Repository<Patient>,
  ) {}

  async findAll(filters: FilterPatientsDto) {
    const { page = 1, limit = 20 } = filters;
    const query = this.patientRepository.createQueryBuilder('patient');

    if (filters?.clinic_id) {
      query.andWhere('patient.clinic_id ILIKE :clinic_id', { clinic_id: `%${filters.clinic_id}%` });
    }

    if (filters?.search) {
      query.andWhere(
        '(patient.clinic_id ILIKE :search OR patient.name ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    if (filters?.gender) {
      query.andWhere('patient.gender = :gender', { gender: filters.gender });
    }

    if (filters?.minAge) {
      query.andWhere('patient.date_of_birth <= :maxBirthDate', {
        maxBirthDate: this.getBirthDateForAge(Number(filters.minAge)),
      });
    }

    if (filters?.maxAge) {
      query.andWhere('patient.date_of_birth > :minBirthDate', {
        minBirthDate: this.getBirthDateForAge(Number(filters.maxAge)),
      });
    }

    this.applyLatestCaseUpdateRange(query, filters);
    this.applyPatientSort(query, filters?.sortBy);

    const [data, total] = await query
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return createPaginatedResult(data, total, page, limit);
  }

  private applyLatestCaseUpdateRange(
    query: ReturnType<Repository<Patient>['createQueryBuilder']>,
    filters: FilterPatientsDto,
  ) {
    if (!filters.latestCaseUpdatedFrom && !filters.latestCaseUpdatedTo) return;

    const latestUpdateSubquery = query
      .subQuery()
      .select('MAX(caseRecord.updated_at)')
      .from(Case, 'caseRecord')
      .where('caseRecord.patient_id = patient.patient_id')
      .getQuery();

    if (filters.latestCaseUpdatedFrom) {
      query.andWhere(`${latestUpdateSubquery} >= :latestCaseUpdatedFrom`, {
        latestCaseUpdatedFrom: new Date(filters.latestCaseUpdatedFrom),
      });
    }

    if (filters.latestCaseUpdatedTo) {
      query.andWhere(`${latestUpdateSubquery} <= :latestCaseUpdatedTo`, {
        latestCaseUpdatedTo: this.getEndOfDay(filters.latestCaseUpdatedTo),
      });
    }
  }

  private applyPatientSort(query: ReturnType<Repository<Patient>['createQueryBuilder']>, sortBy?: string) {
    if (sortBy === 'latestCase') {
      query
        .addSelect((subQuery) =>
          subQuery
            .select('MAX(caseRecord.created_at)')
            .from(Case, 'caseRecord')
            .where('caseRecord.patient_id = patient.patient_id'),
          'latest_case_created_at',
        )
        .orderBy('latest_case_created_at', 'DESC', 'NULLS LAST')
        .addOrderBy('patient.created_at', 'DESC');
      return;
    }

    if (sortBy === 'latestCaseUpdate') {
      query
        .addSelect((subQuery) =>
          subQuery
            .select('MAX(caseRecord.updated_at)')
            .from(Case, 'caseRecord')
            .where('caseRecord.patient_id = patient.patient_id'),
          'latest_case_updated_at',
        )
        .orderBy('latest_case_updated_at', 'DESC', 'NULLS LAST')
        .addOrderBy('patient.created_at', 'DESC');
      return;
    }

    query.orderBy('patient.created_at', 'DESC');
  }

  private getBirthDateForAge(age: number) {
    const date = new Date();
    date.setFullYear(date.getFullYear() - age);
    return date.toISOString().slice(0, 10);
  }

  private getEndOfDay(dateString: string) {
    const date = new Date(dateString);
    date.setHours(23, 59, 59, 999);
    return date;
  }

  async findOne(id: string) {
    const patient = await this.patientRepository.findOne({
      where: { patient_id: id },
    });

    if (!patient) {
      throw new NotFoundException('Patient not found');
    }

    return patient;
  }

  async create(dto: CreatePatientDto) {
    const patient = this.patientRepository.create({
      clinic_id: dto.clinic_id,
      name: dto.name,
      date_of_birth: new Date(dto.date_of_birth),
      gender: dto.gender,
    });

    return this.patientRepository.save(patient);
  }

  async update(id: string, dto: UpdatePatientDto) {
    const patient = await this.findOne(id);

    if (dto.clinic_id) patient.clinic_id = dto.clinic_id;
    if (dto.name) patient.name = dto.name;
    if (dto.date_of_birth) patient.date_of_birth = new Date(dto.date_of_birth);
    if (dto.gender) patient.gender = dto.gender;

    return this.patientRepository.save(patient);
  }

  async delete(id: string) {
    const patient = await this.findOne(id);
    await this.patientRepository.remove(patient);
    return { message: 'Patient deleted successfully' };
  }
}
