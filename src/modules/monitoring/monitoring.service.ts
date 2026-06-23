import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as os from 'os';
import Redis from 'ioredis';
import { User } from '../users/entities/user.entity';
import { Patient } from '../patients/entities/patient.entity';
import { Case } from '../cases/entities/case.entity';
import { Scan } from '../scans/entities/scan.entity';
import { AiDiagnosis } from '../inference/entities/ai-diagnosis.entity';
import { Report } from '../reports/entities/report.entity';
import { AuditLog } from '../audit/entities/audit-log.entity';

@Injectable()
export class MonitoringService {
  private readonly logger = new Logger(MonitoringService.name);

  constructor(
    @InjectDataSource() private dataSource: DataSource,
    @Inject('REDIS_CLIENT') private redisClient: Redis,
    @InjectRepository(User)       private userRepo: Repository<User>,
    @InjectRepository(Patient)    private patientRepo: Repository<Patient>,
    @InjectRepository(Case)       private caseRepo: Repository<Case>,
    @InjectRepository(Scan)       private scanRepo: Repository<Scan>,
    @InjectRepository(AiDiagnosis) private diagnosisRepo: Repository<AiDiagnosis>,
    @InjectRepository(Report)     private reportRepo: Repository<Report>,
    @InjectRepository(AuditLog)   private auditLogRepo: Repository<AuditLog>,
  ) {}

  async getSystemHealth() {
    const [database, redis, queues, system] = await Promise.all([
      this.getDatabaseHealth(),
      this.getRedisHealth(),
      this.getQueueHealth(),
      this.getSystemMetrics(),
    ]);

    const isHealthy = database.healthy && redis.healthy && queues.healthy;

    return {
      status: isHealthy ? 'healthy' : 'unhealthy',
      timestamp: new Date().toISOString(),
      components: {
        database,
        redis,
        queues,
        system,
      },
    };
  }

  async getDatabaseHealth() {
    try {
      await this.dataSource.query('SELECT 1');
      
      const stats = await this.getDatabaseStats();

      return {
        healthy: true,
        responseTime: stats.responseTime,
        connections: stats.connections,
        size: stats.size,
      };
    } catch (error) {
      this.logger.error('Database health check failed', error);
      return {
        healthy: false,
        error: error.message,
      };
    }
  }

  async getRedisHealth() {
    try {
      const start = Date.now();
      await this.redisClient.ping();
      const responseTime = Date.now() - start;
      const info = await this.redisClient.info('memory');
      const memoryMatch = info.match(/used_memory_human:(.+)/);
      const memory = memoryMatch ? memoryMatch[1].trim() : 'unknown';

      return {
        healthy: true,
        responseTime,
        memory,
        note: 'Queue state is RabbitMQ-backed; Redis is used for app job snapshots only.',
      };
    } catch (error) {
      this.logger.error('Redis health check failed', error);
      return {
        healthy: false,
        error: error.message,
      };
    }
  }

  async getQueueHealth() {
    try {
      const [inferenceMetrics, scanMetrics] = await Promise.all([
        this.getQueueMetrics('inference'),
        this.getQueueMetrics('scan-ingestion'),
      ]);

      const totalFailed = inferenceMetrics.failed + scanMetrics.failed;
      const totalActive = inferenceMetrics.active + scanMetrics.active;
      const healthy = totalFailed < 100 && totalActive < 1000;

      return {
        healthy,
        inference: inferenceMetrics,
        scanIngestion: scanMetrics,
      };
    } catch (error) {
      this.logger.error('Queue health check failed', error);
      return {
        healthy: false,
        error: error.message,
      };
    }
  }

  async getQueueMetrics(queueName: string) {
    return {
      queue: queueName,
      implementation: 'RabbitMQ',
      waiting: 0,
      active: 0,
      completed: 0,
      failed: 0,
      delayed: 0,
      paused: false,
      total: 0,
      note: 'RabbitMQ queue depth is exposed through RabbitMQ management/Prometheus metrics.',
    };
  }

  getSystemMetrics() {
    const cpus = os.cpus();
    const totalMemory = os.totalmem();
    const freeMemory = os.freemem();
    const usedMemory = totalMemory - freeMemory;

    return {
      cpu: {
        count: cpus.length,
        model: cpus[0]?.model || 'unknown',
        usage: this.getCpuUsage(),
      },
      memory: {
        total: this.formatBytes(totalMemory),
        used: this.formatBytes(usedMemory),
        free: this.formatBytes(freeMemory),
        usagePercent: ((usedMemory / totalMemory) * 100).toFixed(2),
      },
      uptime: {
        system: os.uptime(),
        process: process.uptime(),
      },
      platform: os.platform(),
      nodeVersion: process.version,
    };
  }

  private getCpuUsage() {
    const cpus = os.cpus();
    let totalIdle = 0;
    let totalTick = 0;

    cpus.forEach((cpu) => {
      for (const type in cpu.times) {
        totalTick += cpu.times[type];
      }
      totalIdle += cpu.times.idle;
    });

    const idle = totalIdle / cpus.length;
    const total = totalTick / cpus.length;
    const usage = 100 - ~~((100 * idle) / total);

    return `${usage}%`;
  }

  private formatBytes(bytes: number): string {
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    if (bytes === 0) return '0 Bytes';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
  }

  private async getDatabaseStats() {
    const start = Date.now();

    // Use TypeORM's driver pool to get the active connection count.
    // pg_stat_activity is a PostgreSQL system view with no ORM equivalent.
    const driver = this.dataSource.driver as any;
    const pool = driver?.master || driver?.pool;
    const connections = pool?.totalCount ?? pool?.numUsed?.() ?? 0;

    // Warm-up query via ORM to measure round-trip latency.
    await this.userRepo.count();
    const responseTime = Date.now() - start;

    return {
      responseTime,
      connections,
      size: 'N/A', // pg_database_size has no TypeORM equivalent
    };
  }

  async getDetailedMetrics() {
    const [queueStats, dbStats, errorStats] = await Promise.all([
      this.getQueueStatistics(),
      this.getDatabaseStatistics(),
      this.getErrorStatistics(),
    ]);

    return {
      timestamp: new Date().toISOString(),
      queues: queueStats,
      database: dbStats,
      errors: errorStats,
    };
  }

  private async getQueueStatistics() {
    return {
      inference: this.emptyRabbitQueueStats(),
      scanIngestion: this.emptyRabbitQueueStats(),
    };
  }

  private emptyRabbitQueueStats() {
    return {
      totalJobs: 0,
      avgProcessingTime: 0,
      successRate: 0,
      failureRate: 0,
      implementation: 'RabbitMQ',
    };
  }

  private async getDatabaseStatistics() {
    const [users, patients, cases, scans, diagnoses, reports, auditLogs] =
      await Promise.all([
        this.userRepo.count(),
        this.patientRepo.count(),
        this.caseRepo.count(),
        this.scanRepo.count(),
        this.diagnosisRepo.count(),
        this.reportRepo.count(),
        this.auditLogRepo.count(),
      ]);

    return {
      user: users,
      patient: patients,
      case: cases,
      scan: scans,
      ai_diagnosis: diagnoses,
      report: reports,
      audit_log: auditLogs,
    };
  }

  private async getErrorStatistics() {
    // audit_log does not have a severity column — return placeholder zeros.
    // If error tracking is needed in future, add a dedicated error_log table.
    return {
      last24Hours: {
        total: 0,
        errors: 0,
        warnings: 0,
      },
    };
  }

  async getAlerts() {
    const alerts = [];

    // Check queue depth
    const inferenceMetrics = await this.getQueueMetrics('inference');
    if (inferenceMetrics.waiting > 100) {
      alerts.push({
        severity: 'warning',
        component: 'inference-queue',
        message: `High queue depth: ${inferenceMetrics.waiting} jobs waiting`,
        timestamp: new Date().toISOString(),
      });
    }

    if (inferenceMetrics.failed > 50) {
      alerts.push({
        severity: 'error',
        component: 'inference-queue',
        message: `High failure rate: ${inferenceMetrics.failed} failed jobs`,
        timestamp: new Date().toISOString(),
      });
    }

    // Check system resources
    const system = this.getSystemMetrics();
    const memoryUsage = parseFloat(system.memory.usagePercent);
    
    if (memoryUsage > 90) {
      alerts.push({
        severity: 'critical',
        component: 'system',
        message: `Critical memory usage: ${memoryUsage}%`,
        timestamp: new Date().toISOString(),
      });
    } else if (memoryUsage > 80) {
      alerts.push({
        severity: 'warning',
        component: 'system',
        message: `High memory usage: ${memoryUsage}%`,
        timestamp: new Date().toISOString(),
      });
    }

    return alerts;
  }
}
