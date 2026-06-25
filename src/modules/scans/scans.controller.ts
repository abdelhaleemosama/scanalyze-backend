import { Controller, Get, Post, Delete, Body, Param, UseGuards, UseInterceptors, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ScansService } from './scans.service';
import { RegisterScanDto } from './dto/register-scan.dto';
import { GetUploadUrlDto } from './dto/get-upload-url.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleEnum } from '../../common/enums/role.enum';
import { AuditInterceptor } from '../../common/interceptors/audit.interceptor';
import { AuditRead } from '../../common/decorators/audit-read.decorator';

@ApiTags('scans')
@Controller('scans')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ScansController {
  constructor(private readonly scansService: ScansService) {}

  @Post()
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Register a new scan' })
  @ApiResponse({ status: 201, description: 'Scan registered successfully' })
  async register(@Body() dto: RegisterScanDto, @Req() req: any) {
    const userId = req.user?.user_id || 'system';
    return this.scansService.register(dto, userId);
  }

  @Post('upload-url')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR)
  @ApiOperation({ summary: 'Get S3 pre-signed upload URL for new scan' })
  @ApiResponse({ status: 200, description: 'Upload URL generated successfully' })
  async getUploadUrl(@Body() dto: GetUploadUrlDto) {
    return this.scansService.getUploadUrl(dto.case_id, dto.filename);
  }

  @Get('case/:caseId')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get all scans for a case' })
  @ApiResponse({ status: 200, description: 'Scans retrieved successfully' })
  async findByCase(@Param('caseId') caseId: string) {
    return this.scansService.findByCase(caseId);
  }

  @Get(':id')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR, RoleEnum.AI_ENGINEER)
  @AuditRead('scan')
  @ApiOperation({ summary: 'Get scan by ID' })
  @ApiResponse({ status: 200, description: 'Scan retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Scan not found' })
  async findOne(@Param('id') id: string) {
    return this.scansService.findOne(id);
  }

  @Get(':id/link')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR, RoleEnum.AI_ENGINEER)
  @AuditRead('scan')
  @ApiOperation({ summary: 'Get S3 pre-signed download URL for scan' })
  @ApiResponse({ status: 200, description: 'Download link generated successfully' })
  async getDownloadLink(@Param('id') id: string) {
    return this.scansService.getDownloadLink(id);
  }

  @Delete(':id')
  @Roles(RoleEnum.ADMIN)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Delete scan' })
  @ApiResponse({ status: 200, description: 'Scan deleted successfully' })
  async delete(@Param('id') id: string) {
    return this.scansService.delete(id);
  }

  @Get('queue/job/:jobId')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get scan queue job status' })
  @ApiResponse({ status: 200, description: 'Job status retrieved successfully' })
  async getScanJobStatus(@Param('jobId') jobId: string) {
    return this.scansService.getScanJobStatus(jobId);
  }

  @Get('queue/metrics')
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get scan queue metrics' })
  @ApiResponse({ status: 200, description: 'Queue metrics retrieved successfully' })
  async getScanQueueMetrics() {
    return this.scansService.getScanQueueMetrics();
  }
}
