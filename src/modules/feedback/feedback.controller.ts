import { Controller, Get, Post, Body, Param, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { FeedbackService } from './feedback.service';
import { SubmitFeedbackDto } from './dto/submit-feedback.dto';
import { PaginationDto } from '../../common/pagination/pagination.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleEnum } from '../../common/enums/role.enum';
import { CurrentUser, CurrentUserPayload } from '../../common/decorators/current-user.decorator';
import { AuditInterceptor } from '../../common/interceptors/audit.interceptor';

@ApiTags('feedback')
@Controller('feedback')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class FeedbackController {
  constructor(private readonly feedbackService: FeedbackService) {}

  @Post()
  @Roles(RoleEnum.DOCTOR)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Submit feedback on a diagnosis' })
  @ApiResponse({ status: 201, description: 'Feedback submitted successfully' })
  async create(@Body() dto: SubmitFeedbackDto, @CurrentUser() user: CurrentUserPayload) {
    return this.feedbackService.create(dto, user.sub);
  }

  @Get('case/:caseId')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR)
  @ApiOperation({ summary: 'Get feedback for a case' })
  @ApiResponse({ status: 200, description: 'Feedback retrieved successfully' })
  async findByCase(@Param('caseId') caseId: string) {
    return this.feedbackService.findByCase(caseId);
  }

  @Get('diagnosis/:diagnosisId')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get feedback for a specific diagnosis' })
  @ApiResponse({ status: 200, description: 'Feedback retrieved successfully' })
  async findByDiagnosis(@Param('diagnosisId') diagnosisId: string) {
    return this.feedbackService.findByDiagnosis(diagnosisId);
  }

  @Get('my-feedback')
  @Roles(RoleEnum.DOCTOR)
  @ApiOperation({ summary: 'Get current user feedback history' })
  @ApiResponse({ status: 200, description: 'Feedback retrieved successfully' })
  async getMyFeedback(@CurrentUser() user: CurrentUserPayload) {
    return this.feedbackService.findByDoctor(user.sub);
  }

  @Get()
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get all feedback (paginated)' })
  @ApiResponse({ status: 200, description: 'Feedback retrieved successfully' })
  async findAll(@Query() pagination: PaginationDto) {
    return this.feedbackService.findAll(pagination);
  }

  @Get('trends')
  @Roles(RoleEnum.ADMIN, RoleEnum.AI_ENGINEER)
  @ApiOperation({ summary: 'Get feedback analytics summary' })
  @ApiResponse({ status: 200, description: 'Trends retrieved successfully' })
  async getTrends() {
    return this.feedbackService.getTrends();
  }
}
