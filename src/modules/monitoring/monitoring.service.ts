import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import * as os from 'os';
import Redis from 'ioredis';

@Injectable()
export class MonitoringService {
  private readonly logger = new Logger(MonitoringService.name);

  constructor(
    @InjectDataSource() private dataSource: DataSource,
    @Inject('REDIS_CLIENT') private redisClient: Redis,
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
    
    const [connectionResult, sizeResult] = await Promise.all([
      this.dataSource.query(`
        SELECT count(*) as count 
        FROM pg_stat_activity 
        WHERE datname = current_database()
      `),
      this.dataSource.query(`
        SELECT pg_size_pretty(pg_database_size(current_database())) as size
      `),
    ]);

    const responseTime = Date.now() - start;

    return {
      responseTime,
      connections: parseInt(connectionResult[0]?.count || '0'),
      size: sizeResult[0]?.size || 'unknown',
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
    const tables = [
      'user',
      'patient',
      'case',
      'scan',
      'ai_diagnosis',
      'report',
      'audit_log',
    ];

    const counts = await Promise.all(
      tables.map(async (table) => {
        try {
          const result = await this.dataSource.query(
            `SELECT COUNT(*) as count FROM "${table}"`,
          );
          return { table, count: parseInt(result[0]?.count || '0') };
        } catch (error) {
          return { table, count: 0, error: error.message };
        }
      }),
    );

    return counts.reduce((acc, { table, count }) => {
      acc[table] = count;
      return acc;
    }, {});
  }

  private async getErrorStatistics() {
    try {
      const last24Hours = new Date(Date.now() - 24 * 60 * 60 * 1000);

      const errorLogs = await this.dataSource.query(
        `
        SELECT 
          COUNT(*) as total_errors,
          COUNT(CASE WHEN severity = 'ERROR' THEN 1 END) as errors,
          COUNT(CASE WHEN severity = 'WARN' THEN 1 END) as warnings
        FROM audit_log
        WHERE created_at > $1
        AND severity IN ('ERROR', 'WARN')
      `,
        [last24Hours],
      );

      return {
        last24Hours: {
          total: parseInt(errorLogs[0]?.total_errors || '0'),
          errors: parseInt(errorLogs[0]?.errors || '0'),
          warnings: parseInt(errorLogs[0]?.warnings || '0'),
        },
      };
    } catch (error) {
      this.logger.error('Failed to get error statistics', error);
      return {
        last24Hours: {
          total: 0,
          errors: 0,
          warnings: 0,
        },
      };
    }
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
