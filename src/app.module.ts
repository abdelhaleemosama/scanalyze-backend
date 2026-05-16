import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { ExpressAdapter } from '@bull-board/express';
import { BullBoardModule } from '@bull-board/nestjs';
import { BullAdapter } from '@bull-board/api/bullAdapter';

// Core Modules
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { RedisModule } from './modules/redis/redis.module';

// Business Modules
import { PatientsModule } from './modules/patients/patients.module';
import { CasesModule } from './modules/cases/cases.module';
import { ScansModule } from './modules/scans/scans.module';
import { InferenceModule } from './modules/inference/inference.module';
import { ReportsModule } from './modules/reports/reports.module';
import { FeedbackModule } from './modules/feedback/feedback.module';
import { CollaborationModule } from './modules/collaboration/collaboration.module';

// Queue Modules
import { InferenceQueueModule } from './modules/inference-queue/inference-queue.module';
import { ScanQueueModule } from './modules/scan-queue/scan-queue.module';
import { RabbitmqModule } from './modules/rabbitmq/rabbitmq.module';

// Utility Modules
import { StorageModule } from './modules/storage/storage.module';
import { AuditModule } from './modules/audit/audit.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { AdminModule } from './modules/admin/admin.module';
import { HealthModule } from './modules/health/health.module';
import { MonitoringModule } from './modules/monitoring/monitoring.module';

// Database Configuration
import { databaseConfig } from './config/database.config';
import redisConfig from './config/redis.config';
import s3Config from './config/s3.config';
import jwtConfig from './config/jwt.config';
import { LoggingMiddleware } from './common/middleware/logging.middleware';
import { LoggingModule } from './common/logging';

@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      load: [databaseConfig, redisConfig, s3Config, jwtConfig],
    }),

    // Database
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) =>
        configService.get('database'),
      inject: [ConfigService],
    }),

    // Bull Queue Configuration
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        redis: {
          host: configService.get('REDIS_HOST', 'localhost'),
          port: configService.get('REDIS_PORT', 6379),
          password: configService.get('REDIS_PASSWORD'),
          keyPrefix: 'queue:',
        },
      }),
      inject: [ConfigService],
    }),

    // Bull Board for Queue Monitoring
    BullBoardModule.forRoot({
      route: '/admin/queues',
      adapter: ExpressAdapter,
    }),

    // Core Modules
    RedisModule,
    AuthModule,
    UsersModule,
    LoggingModule,

    // Business Modules
    PatientsModule,
    CasesModule,
    ScansModule,
    InferenceModule,
    ReportsModule,
    FeedbackModule,
    CollaborationModule,

    // Queue Modules
    InferenceQueueModule,
    ScanQueueModule,
    RabbitmqModule,

    // Utility Modules
    StorageModule,
    AuditModule,
    DashboardModule,
    AdminModule,
    HealthModule,
    MonitoringModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(LoggingMiddleware).forRoutes('*');
  }
}
