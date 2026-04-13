import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './entities/audit-log.entity';
import { SearchAuditDto } from './dto/search-audit.dto';
import { createPaginatedResult } from '../../common/pagination/paginated-result.interface';

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog)
    private auditLogRepository: Repository<AuditLog>,
  ) {}

  async log(data: {
    userId: string | null;
    recordId: string;
    tableName: string;
    action: string;
    oldValues?: Record<string, unknown>;
    newValues?: Record<string, unknown>;
  }) {
    const auditLog = this.auditLogRepository.create({
      user_id: data.userId,
      record_id: data.recordId,
      table_name: data.tableName,
      action: data.action,
      old_values: data.oldValues || null,
      new_values: data.newValues || null,
    });

    await this.auditLogRepository.save(auditLog);
  }

  async findAll(filters: SearchAuditDto) {
    const { page = 1, limit = 20, userId, tableName, action } = filters;

    const query = this.auditLogRepository.createQueryBuilder('audit');

    if (userId) {
      query.andWhere('audit.user_id = :userId', { userId });
    }

    if (tableName) {
      query.andWhere('audit.table_name = :tableName', { tableName });
    }

    if (action) {
      query.andWhere('audit.action = :action', { action });
    }

    const [data, total] = await query
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('audit.timestamp', 'DESC')
      .getManyAndCount();

    return createPaginatedResult(data, total, page, limit);
  }

  async findByUser(userId: string, filters?: SearchAuditDto) {
    const query = this.auditLogRepository.createQueryBuilder('audit')
      .where('audit.user_id = :userId', { userId });

    if (filters?.tableName) {
      query.andWhere('audit.table_name = :tableName', { tableName: filters.tableName });
    }

    if (filters?.action) {
      query.andWhere('audit.action = :action', { action: filters.action });
    }

    const limit = filters?.limit || 100;
    const page = filters?.page || 1;

    const [data, total] = await query
      .skip((page - 1) * limit)
      .take(limit)
      .orderBy('audit.timestamp', 'DESC')
      .getManyAndCount();

    return createPaginatedResult(data, total, page, limit);
  }

  async findByCase(caseId: string) {
    return this.auditLogRepository.find({
      where: { record_id: caseId, table_name: 'case' },
      order: { timestamp: 'DESC' },
    });
  }

  async findByEntity(entityType: string, entityId: string) {
    return this.auditLogRepository.find({
      where: { record_id: entityId, table_name: entityType },
      order: { timestamp: 'DESC' },
    });
  }

  async exportToCsv(filters: SearchAuditDto) {
    const { userId, tableName, action } = filters;

    const query = this.auditLogRepository.createQueryBuilder('audit');

    if (userId) {
      query.andWhere('audit.user_id = :userId', { userId });
    }

    if (tableName) {
      query.andWhere('audit.table_name = :tableName', { tableName });
    }

    if (action) {
      query.andWhere('audit.action = :action', { action });
    }

    const data = await query
      .orderBy('audit.timestamp', 'DESC')
      .getMany();

    // Convert to CSV format
    const headers = ['Timestamp', 'User ID', 'Table', 'Action', 'Record ID', 'Old Values', 'New Values'];
    const rows = data.map(log => [
      log.timestamp.toISOString(),
      log.user_id || 'N/A',
      log.table_name,
      log.action,
      log.record_id,
      JSON.stringify(log.old_values || {}),
      JSON.stringify(log.new_values || {}),
    ]);

    const csv = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
    ].join('\n');

    return {
      filename: `audit-logs-${new Date().toISOString()}.csv`,
      content: csv,
      contentType: 'text/csv',
    };
  }
}
