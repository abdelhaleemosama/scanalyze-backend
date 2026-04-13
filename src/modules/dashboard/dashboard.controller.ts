import { Controller, Get, UseGuards, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleEnum } from '../../common/enums/role.enum';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';

@ApiTags('dashboard')
@Controller('dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('active-cases')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR)
  @ApiOperation({ summary: 'Get count and list of active cases' })
  @ApiResponse({ status: 200, description: 'Active cases retrieved successfully' })
  async getActiveCases(
    @CurrentUser() user: CurrentUserPayload,
    @Query('limit') limit?: number,
  ) {
    return this.dashboardService.getActiveCases(user, limit);
  }

  @Get('ai-performance')
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get AI model performance metrics' })
  @ApiResponse({ status: 200, description: 'AI performance metrics retrieved successfully' })
  async getAiPerformance() {
    return this.dashboardService.getAiPerformance();
  }

  @Get('flagged-cases')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get cases with flagged status' })
  @ApiResponse({ status: 200, description: 'Flagged cases retrieved successfully' })
  async getFlaggedCases(@Query('limit') limit?: number) {
    return this.dashboardService.getFlaggedCases(limit);
  }
}
