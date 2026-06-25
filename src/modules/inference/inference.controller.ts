import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { InferenceService } from './inference.service';
import { StartInferenceDto } from './dto/start-inference.dto';
import { InferenceCallbackDto } from './dto/inference-callback.dto';
import { CreateModelDto } from './dto/create-model.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { InferenceCallbackGuard } from '../../common/guards/inference-callback.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleEnum } from '../../common/enums/role.enum';
import { SkipCsrf } from '../../common/decorators/skip-csrf.decorator';
import { AuditInterceptor } from '../../common/interceptors/audit.interceptor';
import { AuditRead } from '../../common/decorators/audit-read.decorator';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { VisualizationTypeEnum } from '../../common/enums/visualization-type.enum';

@ApiTags('inference')
@Controller('inference')
export class InferenceController {
  constructor(private readonly inferenceService: InferenceService) {}

  @Post('start')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(AuditInterceptor)
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Start AI inference job for a scan' })
  @ApiResponse({ status: 201, description: 'Inference job started successfully' })
  async startInference(@Body() dto: StartInferenceDto) {
    return this.inferenceService.startInference(dto);
  }

  @Get('job/:jobId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER, RoleEnum.DOCTOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get inference job status' })
  @ApiResponse({ status: 200, description: 'Job status retrieved successfully' })
  async getJobStatus(@Param('jobId') jobId: string) {
    return this.inferenceService.getJobStatus(jobId);
  }

  @Post('callback')
  @SkipCsrf()
  @UseGuards(InferenceCallbackGuard)
  @Throttle({ callback: { limit: 600, ttl: 60_000 } })
  @ApiHeader({
    name: 'X-Inference-Signature',
    required: true,
    description: 'HMAC-SHA256 over `${unixSeconds}.${rawBody}` as t=<sec>,v1=<hex>',
  })
  @ApiOperation({ summary: 'AI service callback endpoint (internal use)' })
  @ApiResponse({ status: 200, description: 'Callback processed successfully' })
  @ApiResponse({ status: 401, description: 'Invalid or missing signature' })
  async handleCallback(@Body() dto: InferenceCallbackDto) {
    return this.inferenceService.handleCallback(dto);
  }

  @Get('results/case/:caseId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR, RoleEnum.AI_ENGINEER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get all AI diagnoses for a case' })
  @ApiResponse({ status: 200, description: 'Diagnoses retrieved successfully' })
  async getResultsByCase(@Param('caseId') caseId: string) {
    return this.inferenceService.getResultsByCase(caseId);
  }

  @Get('results/:diagnosisId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR, RoleEnum.AI_ENGINEER)
  @AuditRead('ai_diagnosis')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get single diagnosis with visualizations' })
  @ApiResponse({ status: 200, description: 'Diagnosis retrieved successfully' })
  async getResultById(@Param('diagnosisId') diagnosisId: string) {
    return this.inferenceService.getResultById(diagnosisId);
  }

  @Post('results/:diagnosisId/visualizations')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(AuditInterceptor)
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Request a missing visualization type for an existing diagnosis' })
  @ApiResponse({ status: 201, description: 'Visualization request queued successfully' })
  async requestVisualizationForDiagnosis(
    @Param('diagnosisId') diagnosisId: string,
    @Body() body: { visualization_type: VisualizationTypeEnum.HEATMAP | VisualizationTypeEnum.BOUNDING_BOX },
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.inferenceService.requestVisualizationForDiagnosis(
      diagnosisId,
      body.visualization_type,
      user?.sub,
    );
  }

  @Get('models')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get all model versions' })
  @ApiResponse({ status: 200, description: 'Models retrieved successfully' })
  async getModels() {
    return this.inferenceService.getModels();
  }

  @Get('models/active')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER, RoleEnum.DOCTOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get currently active model version' })
  @ApiResponse({ status: 200, description: 'Active model retrieved successfully' })
  async getActiveModel() {
    return this.inferenceService.getActiveModel();
  }

  @Post('models')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(AuditInterceptor)
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Register new model version' })
  @ApiResponse({ status: 201, description: 'Model registered successfully' })
  async createModel(@Body() dto: CreateModelDto) {
    return this.inferenceService.createModel(dto);
  }

  @Post('models/:id/deploy')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(AuditInterceptor)
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Deploy model version (set as active)' })
  @ApiResponse({ status: 200, description: 'Model deployed successfully' })
  async deployModel(@Param('id') id: string) {
    return this.inferenceService.deployModel(id);
  }

  @Post('models/:id/retire')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(AuditInterceptor)
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retire model version (deactivate)' })
  @ApiResponse({ status: 200, description: 'Model retired successfully' })
  async retireModel(@Param('id') id: string) {
    return this.inferenceService.retireModel(id);
  }

  // Queue management endpoints
  @Post('job/:jobId/cancel')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(AuditInterceptor)
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cancel a queued inference job' })
  @ApiResponse({ status: 200, description: 'Job cancelled successfully' })
  async cancelJob(@Param('jobId') jobId: string) {
    return this.inferenceService.cancelInferenceJob(jobId);
  }

  @Post('job/:jobId/retry')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(AuditInterceptor)
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retry a failed inference job' })
  @ApiResponse({ status: 200, description: 'Job retry initiated successfully' })
  async retryJob(@Param('jobId') jobId: string) {
    return this.inferenceService.retryInferenceJob(jobId);
  }

  @Get('queue/metrics')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get inference queue metrics' })
  @ApiResponse({ status: 200, description: 'Queue metrics retrieved successfully' })
  async getQueueMetrics() {
    return this.inferenceService.getQueueMetrics();
  }

  @Post('regenerate-url/:jobId')
  @UseGuards(InferenceCallbackGuard)
  @Throttle({ callback: { limit: 600, ttl: 60_000 } })
  @ApiHeader({
    name: 'X-Inference-Signature',
    required: true,
    description: 'HMAC-SHA256 over `${unixSeconds}.${rawBody}` as t=<sec>,v1=<hex>',
  })
  @ApiOperation({ summary: 'Regenerate S3 presigned URL for a job (AI Worker use)' })
  @ApiResponse({ status: 200, description: 'Presigned URL regenerated successfully' })
  @ApiResponse({ status: 401, description: 'Invalid or missing signature' })
  @ApiResponse({ status: 404, description: 'Job not found' })
  @ApiResponse({ status: 429, description: 'Rate limit exceeded' })
  async regeneratePresignedUrl(@Param('jobId') jobId: string) {
    return this.inferenceService.regeneratePresignedUrl(jobId);
  }
}
