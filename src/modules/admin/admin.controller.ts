import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { StatusConfigDto } from './dto/status-config.dto';
import { AssignmentRulesDto } from './dto/assignment-rules.dto';
import { VisualizationTypeDto } from './dto/visualization-type.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleEnum } from '../../common/enums/role.enum';

@ApiTags('admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleEnum.ADMIN)
@ApiBearerAuth()
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('statuses')
  @ApiOperation({ summary: 'Get all case statuses' })
  @ApiResponse({ status: 200, description: 'Statuses retrieved successfully' })
  async getStatuses() {
    return this.adminService.getStatuses();
  }

  @Post('statuses')
  @ApiOperation({ summary: 'Create new status' })
  @ApiResponse({ status: 201, description: 'Status created successfully' })
  async createStatus(@Body() dto: StatusConfigDto) {
    return this.adminService.createStatus(dto.status_name);
  }

  @Patch('statuses/:id')
  @ApiOperation({ summary: 'Update status name' })
  @ApiResponse({ status: 200, description: 'Status updated successfully' })
  async updateStatus(@Param('id') id: string, @Body() dto: StatusConfigDto) {
    return this.adminService.updateStatus(id, dto.status_name);
  }

  @Delete('statuses/:id')
  @ApiOperation({ summary: 'Delete status' })
  @ApiResponse({ status: 200, description: 'Status deleted successfully' })
  async deleteStatus(@Param('id') id: string) {
    return this.adminService.deleteStatus(id);
  }

  @Get('assignment-rules')
  @ApiOperation({ summary: 'Get assignment rules configuration' })
  @ApiResponse({ status: 200, description: 'Assignment rules retrieved successfully' })
  async getAssignmentRules() {
    return this.adminService.getAssignmentRules();
  }

  @Patch('assignment-rules')
  @ApiOperation({ summary: 'Update assignment rules' })
  @ApiResponse({ status: 200, description: 'Assignment rules updated successfully' })
  async updateAssignmentRules(@Body() dto: AssignmentRulesDto) {
    return this.adminService.updateAssignmentRules(dto.rules || {});
  }

  @Get('visualization-type')
  @ApiOperation({ summary: 'Get AI visualization type configuration' })
  @ApiResponse({ status: 200, description: 'Visualization type retrieved successfully' })
  async getVisualizationType() {
    return this.adminService.getVisualizationType();
  }

  @Patch('visualization-type')
  @ApiOperation({ summary: 'Update AI visualization type configuration' })
  @ApiResponse({ status: 200, description: 'Visualization type updated successfully' })
  async updateVisualizationType(@Body() dto: VisualizationTypeDto) {
    return this.adminService.updateVisualizationType(dto.visualization_type);
  }
}
