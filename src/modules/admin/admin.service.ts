import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Status } from '../cases/entities/status.entity';
import { VisualizationTypeEnum } from '../../common/enums/visualization-type.enum';
import { SystemSetting } from './entities/system-setting.entity';

export const SYSTEM_SETTING_KEYS = {
  VISUALIZATION_TYPE: 'visualization_type',
} as const;

export const DEFAULT_VISUALIZATION_TYPE = VisualizationTypeEnum.HEATMAP;

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(Status)
    private statusRepository: Repository<Status>,
    @InjectRepository(SystemSetting)
    private systemSettingRepository: Repository<SystemSetting>,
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

  async getVisualizationType() {
    const setting = await this.systemSettingRepository.findOne({
      where: { key: SYSTEM_SETTING_KEYS.VISUALIZATION_TYPE },
    });

    return {
      visualization_type: (setting?.value as VisualizationTypeEnum) || DEFAULT_VISUALIZATION_TYPE,
    };
  }

  async updateVisualizationType(visualizationType: VisualizationTypeEnum) {
    const setting = this.systemSettingRepository.create({
      key: SYSTEM_SETTING_KEYS.VISUALIZATION_TYPE,
      value: visualizationType,
    });

    await this.systemSettingRepository.save(setting);

    return {
      message: 'Visualization type updated successfully',
      visualization_type: visualizationType,
    };
  }
}
