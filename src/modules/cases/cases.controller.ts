import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { CasesService } from './cases.service';
import { CreateCaseDto } from './dto/create-case.dto';
import { UpdateCaseDto } from './dto/update-case.dto';
import { AssignDoctorDto } from './dto/assign-doctor.dto';
import { FilterCasesDto } from './dto/filter-cases.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleEnum } from '../../common/enums/role.enum';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { AuditInterceptor } from '../../common/interceptors/audit.interceptor';
import { AuditRead } from '../../common/decorators/audit-read.decorator';

@ApiTags('cases')
@Controller('cases')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class CasesController {
  constructor(private readonly casesService: CasesService) {}

  @Get('counts')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get case counts grouped by status (single query)' })
  @ApiResponse({ status: 200, description: 'Status counts returned' })
  async getStatusCounts(@CurrentUser() user: CurrentUserPayload) {
    return this.casesService.getStatusCounts(user);
  }

  @Get()
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get all cases (filtered and paginated)' })
  @ApiResponse({ status: 200, description: 'Cases retrieved successfully' })
  async findAll(@Query() filters: FilterCasesDto, @CurrentUser() user: CurrentUserPayload) {
    return this.casesService.findAll(filters, user);
  }

  @Post()
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Create a new case' })
  @ApiResponse({ status: 201, description: 'Case created successfully' })
  async create(@Body() dto: CreateCaseDto) {
    return this.casesService.create(dto);
  }

  @Get(':id')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR, RoleEnum.AI_ENGINEER)
  @AuditRead('case')
  @ApiOperation({ summary: 'Get case by ID' })
  @ApiResponse({ status: 200, description: 'Case retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Case not found' })
  async findOne(@Param('id') id: string, @CurrentUser() user: CurrentUserPayload) {
    return this.casesService.findOne(id, user);
  }

  @Get(':id/details')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR, RoleEnum.AI_ENGINEER)
  @AuditRead('case')
  @ApiOperation({ summary: 'Get case with all related data (patient, doctor, scans, diagnoses)' })
  @ApiResponse({ status: 200, description: 'Case details retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Case not found' })
  async getCaseDetails(@Param('id') id: string, @CurrentUser() user: CurrentUserPayload) {
    return this.casesService.getCaseDetails(id, user);
  }

  @Patch(':id')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Update case' })
  @ApiResponse({ status: 200, description: 'Case updated successfully' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateCaseDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.casesService.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(RoleEnum.ADMIN)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Delete case' })
  @ApiResponse({ status: 200, description: 'Case deleted successfully' })
  async delete(@Param('id') id: string) {
    return this.casesService.delete(id);
  }

  @Post(':id/assign')
  @Roles(RoleEnum.ADMIN)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Assign doctor to case' })
  @ApiResponse({ status: 200, description: 'Doctor assigned successfully' })
  async assignDoctor(@Param('id') id: string, @Body() dto: AssignDoctorDto) {
    return this.casesService.assignDoctor(id, dto.doctor_id);
  }

  @Patch(':id/status')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Update case status' })
  @ApiResponse({ status: 200, description: 'Status updated successfully' })
  async updateStatus(
    @Param('id') id: string,
    @Body() body: { status_id?: string; status_name?: string },
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.casesService.updateStatus(id, body.status_id, user, body.status_name);
  }

  @Get(':id/status-history')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR)
  @ApiOperation({ summary: 'Get case status history' })
  @ApiResponse({ status: 200, description: 'Status history retrieved successfully' })
  async getStatusHistory(@Param('id') id: string) {
    return this.casesService.getStatusHistory(id);
  }
}
