import { Controller, Get, UseGuards, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { MonitoringService } from './monitoring.service';
import { MetricsService } from './metrics.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleEnum } from '../../common/enums/role.enum';

@ApiTags('monitoring')
@Controller('monitoring')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class MonitoringController {
  constructor(
    private readonly monitoringService: MonitoringService,
    private readonly metricsService: MetricsService,
  ) {}

  @Get('health')
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get system health status' })
  @ApiResponse({ status: 200, description: 'Health status retrieved' })
  async getHealth() {
    return this.monitoringService.getSystemHealth();
  }

  @Get('metrics')
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get detailed system metrics' })
  @ApiResponse({ status: 200, description: 'Metrics retrieved' })
  async getMetrics() {
    return this.monitoringService.getDetailedMetrics();
  }

  @Get('metrics/all')
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get all recorded metrics' })
  @ApiResponse({ status: 200, description: 'All metrics retrieved' })
  async getAllMetrics() {
    return this.metricsService.getAllMetrics();
  }

  @Get('alerts')
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get system alerts' })
  @ApiResponse({ status: 200, description: 'Alerts retrieved' })
  async getAlerts() {
    return this.monitoringService.getAlerts();
  }

  @Get('queues/inference')
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get inference queue metrics' })
  @ApiResponse({ status: 200, description: 'Queue metrics retrieved' })
  async getInferenceQueueMetrics() {
    return this.monitoringService.getQueueMetrics('inference');
  }

  @Get('queues/scan-ingestion')
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get scan ingestion queue metrics' })
  @ApiResponse({ status: 200, description: 'Queue metrics retrieved' })
  async getScanQueueMetrics() {
    return this.monitoringService.getQueueMetrics('scan-ingestion');
  }

  @Get('database')
  @Roles(RoleEnum.ADMIN)
  @ApiOperation({ summary: 'Get database health and statistics' })
  @ApiResponse({ status: 200, description: 'Database stats retrieved' })
  async getDatabaseStats() {
    return this.monitoringService.getDatabaseHealth();
  }

  @Get('system')
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get system resource metrics' })
  @ApiResponse({ status: 200, description: 'System metrics retrieved' })
  async getSystemMetrics() {
    return this.monitoringService.getSystemMetrics();
  }
}
