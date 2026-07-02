import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { HttpThrottlerGuard } from './common/guards/http-throttler.guard';
import { CsrfGuard } from './common/guards/csrf.guard';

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
  providers: [
    { provide: APP_GUARD, useClass: HttpThrottlerGuard },
    // Ordered after auth: CsrfGuard relies on req.authVia set by JwtStrategy.
    { provide: APP_GUARD, useClass: CsrfGuard },
  ],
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

    // Rate limiting. Named throttlers let individual controllers opt into
    // stricter or looser limits via @Throttle({ <name>: { limit, ttl } }).
    // NOTE: in-memory storage caps requests per process; behind multiple
    // replicas, swap in a Redis-backed ThrottlerStorage.
    ThrottlerModule.forRoot([
      { name: 'default', ttl: 60_000, limit: 3000 }, // Increased for testing
      { name: 'auth', ttl: 60_000, limit: 100 }, // Increased for testing
      { name: 'callback', ttl: 60_000, limit: 6000 },
    ]),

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
