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
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { AssignRoleDto } from './dto/assign-role.dto';
import { PaginationDto } from '../../common/pagination/pagination.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RoleEnum } from '../../common/enums/role.enum';
import { AuditInterceptor } from '../../common/interceptors/audit.interceptor';

@ApiTags('users')
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles(RoleEnum.ADMIN)
  @ApiOperation({ summary: 'Get all users (paginated)' })
  @ApiResponse({ status: 200, description: 'Users retrieved successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async findAll(@Query() pagination: PaginationDto) {
    return this.usersService.findAll(pagination);
  }

  @Get('roles')
  @Roles(RoleEnum.ADMIN)
  @ApiOperation({ summary: 'Get all available roles' })
  @ApiResponse({ status: 200, description: 'Roles retrieved successfully' })
  async getRoles() {
    return this.usersService.getRoles();
  }

  @Get('specialties')
  @Roles(RoleEnum.ADMIN, RoleEnum.DOCTOR)
  @ApiOperation({ summary: 'Get all available specialties' })
  @ApiResponse({ status: 200, description: 'Specialties retrieved successfully' })
  async getSpecialties() {
    return this.usersService.getSpecialties();
  }

  @Get('permissions')
  @Roles(RoleEnum.ADMIN)
  @ApiOperation({ summary: 'Get all available permissions' })
  @ApiResponse({ status: 200, description: 'Permissions retrieved successfully' })
  async getPermissions() {
    return this.usersService.getPermissions();
  }

  @Post()
  @Roles(RoleEnum.ADMIN)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Create a new user' })
  @ApiResponse({ status: 201, description: 'User created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  @ApiResponse({ status: 409, description: 'Username or email already exists' })
  async create(@Body() dto: CreateUserDto) {
    return this.usersService.create(dto);
  }

  @Get(':id')
  @Roles(RoleEnum.ADMIN)
  @ApiOperation({ summary: 'Get user by ID' })
  @ApiResponse({ status: 200, description: 'User retrieved successfully' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async findOne(@Param('id') id: string) {
    return this.usersService.findOne(id);
  }

  @Patch(':id')
  @Roles(RoleEnum.ADMIN)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Update user' })
  @ApiResponse({ status: 200, description: 'User updated successfully' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async update(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.usersService.update(id, dto);
  }

  @Delete(':id')
  @Roles(RoleEnum.ADMIN)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Deactivate user (soft delete)' })
  @ApiResponse({ status: 200, description: 'User deactivated successfully' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async deactivate(@Param('id') id: string) {
    return this.usersService.deactivate(id);
  }

  @Post(':id/role')
  @Roles(RoleEnum.ADMIN)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Assign role to user' })
  @ApiResponse({ status: 200, description: 'Role assigned successfully' })
  @ApiResponse({ status: 404, description: 'User or role not found' })
  async assignRole(@Param('id') id: string, @Body() dto: AssignRoleDto) {
    return this.usersService.assignRole(id, dto.role_id);
  }

  @Post(':id/specialty')
  @Roles(RoleEnum.ADMIN)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Assign specialty to user' })
  @ApiResponse({ status: 200, description: 'Specialty assigned successfully' })
  @ApiResponse({ status: 404, description: 'User or specialty not found' })
  async assignSpecialty(
    @Param('id') id: string,
    @Body() body: { specialty_id: string },
  ) {
    return this.usersService.assignSpecialty(id, body.specialty_id);
  }

  @Delete(':id/specialty/:specialtyId')
  @Roles(RoleEnum.ADMIN)
  @UseInterceptors(AuditInterceptor)
  @ApiOperation({ summary: 'Remove specialty from user' })
  @ApiResponse({ status: 200, description: 'Specialty removed successfully' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async removeSpecialty(
    @Param('id') id: string,
    @Param('specialtyId') specialtyId: string,
  ) {
    return this.usersService.removeSpecialty(id, specialtyId);
  }
}
