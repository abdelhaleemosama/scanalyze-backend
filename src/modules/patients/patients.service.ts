import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Patient } from './entities/patient.entity';
import { CreatePatientDto } from './dto/create-patient.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';
import { PaginationDto } from '../../common/pagination/pagination.dto';
import { createPaginatedResult } from '../../common/pagination/paginated-result.interface';

@Injectable()
export class PatientsService {
  constructor(
    @InjectRepository(Patient)
    private patientRepository: Repository<Patient>,
  ) {}

  async findAll(pagination: PaginationDto, filters?: any) {
    const { page = 1, limit = 20 } = pagination;
    const query = this.patientRepository.createQueryBuilder('patient');

    if (filters?.clinic_id) {
      query.andWhere('patient.clinic_id = :clinic_id', { clinic_id: filters.clinic_id });
    }

    if (filters?.gender) {
      query.andWhere('patient.gender = :gender', { gender: filters.gender });
    }

    const [data, total] = await query
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('patient.created_at', 'DESC')
      .getManyAndCount();

    return createPaginatedResult(data, total, page, limit);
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
