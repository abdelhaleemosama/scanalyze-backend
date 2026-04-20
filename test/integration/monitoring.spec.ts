import { Test, TestingModule } from '@nestjs/testing';
import { MonitoringService } from '../../src/modules/monitoring/monitoring.service';
import { MetricsService } from '../../src/modules/monitoring/metrics.service';
import { BullModule } from '@nestjs/bull';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';

describe('Monitoring Integration Tests', () => {
  let monitoringService: MonitoringService;
  let metricsService: MetricsService;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        TypeOrmModule.forRootAsync({
          imports: [ConfigModule],
          useFactory: (configService: ConfigService) => ({
            type: 'postgres',
            host: configService.get('DB_HOST', 'localhost'),
            port: configService.get('DB_PORT', 5432),
            username: configService.get('DB_USERNAME', 'postgres'),
            password: configService.get('DB_PASSWORD', 'postgres'),
            database: configService.get('DB_NAME', 'scanalyze_test'),
            autoLoadEntities: true,
            synchronize: true,
          }),
          inject: [ConfigService],
        }),
        BullModule.forRoot({
          redis: {
            host: process.env.REDIS_HOST || 'localhost',
            port: parseInt(process.env.REDIS_PORT || '6379'),
          },
        }),
        BullModule.registerQueue({ name: 'inference' }),
        BullModule.registerQueue({ name: 'scan-ingestion' }),
      ],
      providers: [MonitoringService, MetricsService],
    }).compile();

    monitoringService = module.get<MonitoringService>(MonitoringService);
    metricsService = module.get<MetricsService>(MetricsService);
  });

  describe('System Health', () => {
    it('should get system health status', async () => {
      const health = await monitoringService.getSystemHealth();

      expect(health).toHaveProperty('status');
      expect(health).toHaveProperty('timestamp');
      expect(health).toHaveProperty('components');
      expect(health.components).toHaveProperty('database');
      expect(health.components).toHaveProperty('redis');
      expect(health.components).toHaveProperty('queues');
      expect(health.components).toHaveProperty('system');
    });

    it('should check database health', async () => {
      const dbHealth = await monitoringService.getDatabaseHealth();

      expect(dbHealth).toHaveProperty('healthy');
      expect(dbHealth.healthy).toBe(true);
      expect(dbHealth).toHaveProperty('responseTime');
      expect(dbHealth).toHaveProperty('connections');
    });

    it('should check Redis health', async () => {
      const redisHealth = await monitoringService.getRedisHealth();

      expect(redisHealth).toHaveProperty('healthy');
      expect(redisHealth.healthy).toBe(true);
      expect(redisHealth).toHaveProperty('responseTime');
    });

    it('should check queue health', async () => {
      const queueHealth = await monitoringService.getQueueHealth();

      expect(queueHealth).toHaveProperty('healthy');
      expect(queueHealth).toHaveProperty('inference');
      expect(queueHealth).toHaveProperty('scanIngestion');
    });
  });

  describe('System Metrics', () => {
    it('should get system metrics', () => {
      const metrics = monitoringService.getSystemMetrics();

      expect(metrics).toHaveProperty('cpu');
      expect(metrics).toHaveProperty('memory');
      expect(metrics).toHaveProperty('uptime');
      expect(metrics).toHaveProperty('platform');
      expect(metrics).toHaveProperty('nodeVersion');
    });

    it('should get detailed metrics', async () => {
      const metrics = await monitoringService.getDetailedMetrics();

      expect(metrics).toHaveProperty('timestamp');
      expect(metrics).toHaveProperty('queues');
      expect(metrics).toHaveProperty('database');
      expect(metrics).toHaveProperty('errors');
    });

    it('should get queue metrics', async () => {
      const inferenceMetrics = await monitoringService.getQueueMetrics('inference');
      const scanMetrics = await monitoringService.getQueueMetrics('scan-ingestion');

      expect(inferenceMetrics).toHaveProperty('waiting');
      expect(inferenceMetrics).toHaveProperty('active');
      expect(inferenceMetrics).toHaveProperty('completed');
      expect(inferenceMetrics).toHaveProperty('failed');

      expect(scanMetrics).toHaveProperty('waiting');
      expect(scanMetrics).toHaveProperty('active');
    });
  });

  describe('Alerts', () => {
    it('should get system alerts', async () => {
      const alerts = await monitoringService.getAlerts();

      expect(Array.isArray(alerts)).toBe(true);
      
      if (alerts.length > 0) {
        expect(alerts[0]).toHaveProperty('severity');
        expect(alerts[0]).toHaveProperty('component');
        expect(alerts[0]).toHaveProperty('message');
        expect(alerts[0]).toHaveProperty('timestamp');
      }
    });
  });

  describe('Metrics Service', () => {
    it('should record and retrieve metrics', () => {
      metricsService.recordMetric('test_metric', 100);
      metricsService.recordMetric('test_metric', 200);
      metricsService.recordMetric('test_metric', 150);

      const stats = metricsService.getMetricStats('test_metric');

      expect(stats.count).toBe(3);
      expect(stats.min).toBe(100);
      expect(stats.max).toBe(200);
      expect(stats.avg).toBe(150);
      expect(stats.sum).toBe(450);
    });

    it('should get all metrics', () => {
      metricsService.recordMetric('metric1', 10);
      metricsService.recordMetric('metric2', 20);

      const allMetrics = metricsService.getAllMetrics();

      expect(allMetrics).toHaveProperty('metric1');
      expect(allMetrics).toHaveProperty('metric2');
    });

    it('should clear metrics', () => {
      metricsService.recordMetric('temp_metric', 100);
      metricsService.clearMetric('temp_metric');

      const data = metricsService.getMetric('temp_metric');
      expect(data.length).toBe(0);
    });
  });
});
