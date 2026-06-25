import { Controller, Get, Post, Patch, Body, Param, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import { CreateReportDto } from './dto/create-report.dto';
import { UpdateReportDto } from './dto/update-report.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleEnum } from '../../common/enums/role.enum';
import { AuditInterceptor } from '../../common/interceptors/audit.interceptor';
import { AuditRead } from '../../common/decorators/audit-read.decorator';

@ApiTags('reports')
@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post()
  @Roles(RoleEnum.DOCTOR)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Create report for a case' })
  @ApiResponse({ status: 201, description: 'Report created successfully' })
  async create(@Body() dto: CreateReportDto) {
    return this.reportsService.create(dto);
  }

  @Get('case/:caseId')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR)
  @ApiOperation({ summary: 'Get reports for a case' })
  @ApiResponse({ status: 200, description: 'Reports retrieved successfully' })
  async findByCase(@Param('caseId') caseId: string) {
    return this.reportsService.findByCase(caseId);
  }

  @Get(':id')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR)
  @AuditRead('report')
  @ApiOperation({ summary: 'Get single report' })
  @ApiResponse({ status: 200, description: 'Report retrieved successfully' })
  async findOne(@Param('id') id: string) {
    return this.reportsService.findOne(id);
  }

  @Patch(':id')
  @Roles(RoleEnum.DOCTOR)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Update report' })
  @ApiResponse({ status: 200, description: 'Report updated successfully' })
  async update(@Param('id') id: string, @Body() dto: UpdateReportDto) {
    return this.reportsService.update(id, dto);
  }

  @Patch(':id/finalize')
  @Roles(RoleEnum.DOCTOR, RoleEnum.ADMIN)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Mark report as final' })
  @ApiResponse({ status: 200, description: 'Report finalized successfully' })
  async finalize(@Param('id') id: string) {
    return this.reportsService.finalize(id);
  }
}
