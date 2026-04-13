import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Status } from '../cases/entities/status.entity';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(Status)
    private statusRepository: Repository<Status>,
  ) {}

  async getStatuses() {
    return this.statusRepository.find({
      order: { status_name: 'ASC' },
    });
  }

  async createStatus(statusName: string) {
    const existing = await this.statusRepository.findOne({
      where: { status_name: statusName },
    });

    if (existing) {
      throw new ConflictException('Status already exists');
    }

    const status = this.statusRepository.create({
      status_name: statusName,
    });

    return this.statusRepository.save(status);
  }

  async updateStatus(id: string, statusName: string) {
    const status = await this.statusRepository.findOne({
      where: { status_id: id },
    });

    if (!status) {
      throw new NotFoundException('Status not found');
    }

    status.status_name = statusName;
    return this.statusRepository.save(status);
  }

  async deleteStatus(id: string) {
    const status = await this.statusRepository.findOne({
      where: { status_id: id },
    });

    if (!status) {
      throw new NotFoundException('Status not found');
    }

    await this.statusRepository.remove(status);
    return { message: 'Status deleted successfully' };
  }

  async getAssignmentRules() {
    return {
      autoAssignment: false,
      rules: {
        specialty_based: true,
        workload_balancing: false,
      },
    };
  }

  async updateAssignmentRules(rules: Record<string, unknown>) {
    return {
      message: 'Assignment rules updated successfully',
      rules,
    };
  }
}
