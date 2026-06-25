import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { CollaborationService } from './collaboration.service';
import { CreateCollaborationDto } from './dto/create-collaboration.dto';
import { UpdateCollaborationDto } from './dto/update-collaboration.dto';
import { CollaboratorCommentDto } from './dto/collaborator-comment.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleEnum } from '../../common/enums/role.enum';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { AuditInterceptor } from '../../common/interceptors/audit.interceptor';
import { SkipCsrf } from '../../common/decorators/skip-csrf.decorator';

@ApiTags('collaboration')
@Controller('collaboration')
export class CollaborationController {
  constructor(private readonly collaborationService: CollaborationService) {}

  // ─────────────────────────────────────────────────────────────────────────
  // PUBLIC ENDPOINTS — No JWT required; protected by token + TTL only
  // ─────────────────────────────────────────────────────────────────────────

  @Get('view/:token')
  @ApiOperation({ summary: 'Public: Validate collaboration token and return read-only case data' })
  @ApiResponse({ status: 200, description: 'Collaboration data returned (read-only)' })
  @ApiResponse({ status: 403, description: 'Token has expired (8-hour TTL)' })
  @ApiResponse({ status: 404, description: 'Token not found' })
  async viewByToken(@Param('token') token: string) {
    return this.collaborationService.getCollaborationByToken(token);
  }

  @Post('view/:token/comment')
  @SkipCsrf()
  @ApiOperation({ summary: 'Public: Submit a collaborator comment identified by name' })
  @ApiResponse({ status: 201, description: 'Comment submitted successfully' })
  @ApiResponse({ status: 403, description: 'Token has expired (8-hour TTL)' })
  @ApiResponse({ status: 404, description: 'Token not found' })
  async submitComment(
    @Param('token') token: string,
    @Body() dto: CollaboratorCommentDto,
  ) {
    return this.collaborationService.submitComment(token, dto);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // AUTHENTICATED ENDPOINTS — JWT + role required
  // ─────────────────────────────────────────────────────────────────────────

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @Roles(RoleEnum.DOCTOR)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Create collaboration invite (generates 8-hour token link)' })
  @ApiResponse({ status: 201, description: 'Collaboration created — link returned' })
  async create(
    @Body() dto: CreateCollaborationDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.collaborationService.create(dto, user.sub);
  }

  @Get('case/:caseId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR)
  @ApiOperation({ summary: 'Get all collaborations for a case' })
  @ApiResponse({ status: 200, description: 'Collaborations retrieved successfully' })
  async findByCase(@Param('caseId') caseId: string) {
    return this.collaborationService.findByCase(caseId);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @Roles(RoleEnum.DOCTOR)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Update collaboration opinion (authenticated)' })
  @ApiResponse({ status: 200, description: 'Collaboration updated successfully' })
  async update(@Param('id') id: string, @Body() dto: UpdateCollaborationDto) {
    return this.collaborationService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @Roles(RoleEnum.DOCTOR, RoleEnum.ADMIN)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'End/revoke collaboration' })
  @ApiResponse({ status: 200, description: 'Collaboration ended successfully' })
  async delete(@Param('id') id: string) {
    return this.collaborationService.delete(id);
  }
}
