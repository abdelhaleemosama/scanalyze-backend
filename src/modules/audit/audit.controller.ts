import { Controller, Get, Query, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AuditService } from './audit.service';
import { SearchAuditDto } from './dto/search-audit.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleEnum } from '../../common/enums/role.enum';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';

@ApiTags('audit')
@Controller('audit')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Roles(RoleEnum.ADMIN)
  @ApiOperation({ summary: 'Get all audit logs (paginated and searchable)' })
  @ApiResponse({ status: 200, description: 'Audit logs retrieved successfully' })
  async findAll(@Query() filters: SearchAuditDto) {
    return this.auditService.findAll(filters);
  }

  @Get('my-activity')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get current user audit activity' })
  @ApiResponse({ status: 200, description: 'User activity retrieved successfully' })
  async getMyActivity(@CurrentUser() user: CurrentUserPayload, @Query() filters: SearchAuditDto) {
    return this.auditService.findByUser(user.sub, filters);
  }

  @Get('export')
  @Roles(RoleEnum.ADMIN)
  @ApiOperation({ summary: 'Export audit logs to CSV' })
  @ApiResponse({ status: 200, description: 'Audit logs exported successfully' })
  async exportLogs(@Query() filters: SearchAuditDto) {
    return this.auditService.exportToCsv(filters);
  }

  @Get('user/:userId')
  @Roles(RoleEnum.ADMIN)
  @ApiOperation({ summary: 'Get audit trail for a user' })
  @ApiResponse({ status: 200, description: 'User audit trail retrieved successfully' })
  async findByUser(@Param('userId') userId: string, @Query() filters: SearchAuditDto) {
    return this.auditService.findByUser(userId, filters);
  }

  @Get('case/:caseId')
  @Roles(RoleEnum.ADMIN)
  @ApiOperation({ summary: 'Get audit trail for a case' })
  @ApiResponse({ status: 200, description: 'Case audit trail retrieved successfully' })
  async findByCase(@Param('caseId') caseId: string) {
    return this.auditService.findByCase(caseId);
  }

  @Get(':entityType/:entityId')
  @Roles(RoleEnum.ADMIN)
  @ApiOperation({ summary: 'Get audit trail for any entity' })
  @ApiResponse({ status: 200, description: 'Entity audit trail retrieved successfully' })
  async findByEntity(@Param('entityType') entityType: string, @Param('entityId') entityId: string) {
    return this.auditService.findByEntity(entityType, entityId);
  }
}
