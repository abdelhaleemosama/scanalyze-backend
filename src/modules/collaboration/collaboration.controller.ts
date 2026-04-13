import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { CollaborationService } from './collaboration.service';
import { CreateCollaborationDto } from './dto/create-collaboration.dto';
import { UpdateCollaborationDto } from './dto/update-collaboration.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleEnum } from '../../common/enums/role.enum';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { AuditInterceptor } from '../../common/interceptors/audit.interceptor';

@ApiTags('collaboration')
@Controller('collaboration')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class CollaborationController {
  constructor(private readonly collaborationService: CollaborationService) {}

  @Post()
  @Roles(RoleEnum.DOCTOR)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Create collaboration invite' })
  @ApiResponse({ status: 201, description: 'Collaboration created successfully' })
  async create(@Body() dto: CreateCollaborationDto, @CurrentUser() user: CurrentUserPayload) {
    return this.collaborationService.create(dto, user.sub);
  }

  @Get('case/:caseId')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR)
  @ApiOperation({ summary: 'Get collaborations for a case' })
  @ApiResponse({ status: 200, description: 'Collaborations retrieved successfully' })
  async findByCase(@Param('caseId') caseId: string) {
    return this.collaborationService.findByCase(caseId);
  }

  @Patch(':id')
  @Roles(RoleEnum.DOCTOR)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Update collaboration opinion' })
  @ApiResponse({ status: 200, description: 'Collaboration updated successfully' })
  async update(@Param('id') id: string, @Body() dto: UpdateCollaborationDto) {
    return this.collaborationService.update(id, dto);
  }

  @Delete(':id')
  @Roles(RoleEnum.DOCTOR, RoleEnum.ADMIN)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'End collaboration' })
  @ApiResponse({ status: 200, description: 'Collaboration ended successfully' })
  async delete(@Param('id') id: string) {
    return this.collaborationService.delete(id);
  }
}
