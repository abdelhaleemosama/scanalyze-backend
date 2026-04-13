import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from './entities/user.entity';
import { Role } from './entities/role.entity';
import { Specialty } from './entities/specialty.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { PaginationDto } from '../../common/pagination/pagination.dto';
import { createPaginatedResult } from '../../common/pagination/paginated-result.interface';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(Role)
    private roleRepository: Repository<Role>,
    @InjectRepository(Specialty)
    private specialtyRepository: Repository<Specialty>,
  ) {}

  async findAll(pagination: PaginationDto) {
    const { page = 1, limit = 20 } = pagination;

    const [data, total] = await this.userRepository.findAndCount({
      relations: ['role', 'specialties'],
      skip: (page - 1) * limit,
      take: limit,
      order: { created_at: 'DESC' },
    });

    const sanitizedData = data.map((user) => {
      const { password_hash, ...rest } = user;
      return rest;
    });

    return createPaginatedResult(sanitizedData, total, page, limit);
  }

  async findOne(id: string) {
    const user = await this.userRepository.findOne({
      where: { user_id: id },
      relations: ['role', 'specialties'],
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const { password_hash, ...result } = user;
    return result;
  }

  async create(dto: CreateUserDto) {
    const existingUser = await this.userRepository.findOne({
      where: [{ username: dto.username }, { email: dto.email }],
    });

    if (existingUser) {
      throw new ConflictException('Username or email already exists');
    }

    const role = await this.roleRepository.findOne({
      where: { role_id: dto.role_id },
    });

    if (!role) {
      throw new BadRequestException('Invalid role ID');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 12);

    const user = this.userRepository.create({
      username: dto.username,
      email: dto.email,
      password_hash: hashedPassword,
      role_id: dto.role_id,
      is_active: true,
    });

    await this.userRepository.save(user);

    const { password_hash, ...result } = user;
    return result;
  }

  async update(id: string, dto: UpdateUserDto) {
    const user = await this.userRepository.findOne({
      where: { user_id: id },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (dto.username && dto.username !== user.username) {
      const existingUser = await this.userRepository.findOne({
        where: { username: dto.username },
      });
      if (existingUser) {
        throw new ConflictException('Username already exists');
      }
    }

    if (dto.email && dto.email !== user.email) {
      const existingUser = await this.userRepository.findOne({
        where: { email: dto.email },
      });
      if (existingUser) {
        throw new ConflictException('Email already exists');
      }
    }

    if (dto.password) {
      dto.password = await bcrypt.hash(dto.password, 12);
      user.password_hash = dto.password;
    }

    if (dto.role_id) {
      const role = await this.roleRepository.findOne({
        where: { role_id: dto.role_id },
      });
      if (!role) {
        throw new BadRequestException('Invalid role ID');
      }
      user.role_id = dto.role_id;
    }

    if (dto.username) user.username = dto.username;
    if (dto.email) user.email = dto.email;
    if (dto.is_active !== undefined) user.is_active = dto.is_active;

    await this.userRepository.save(user);

    const { password_hash, ...result } = user;
    return result;
  }

  async deactivate(id: string) {
    const user = await this.userRepository.findOne({
      where: { user_id: id },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    user.is_active = false;
    await this.userRepository.save(user);

    return { message: 'User deactivated successfully' };
  }

  async assignRole(userId: string, roleId: string) {
    const user = await this.userRepository.findOne({
      where: { user_id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const role = await this.roleRepository.findOne({
      where: { role_id: roleId },
    });

    if (!role) {
      throw new NotFoundException('Role not found');
    }

    user.role_id = roleId;
    await this.userRepository.save(user);

    return { message: 'Role assigned successfully' };
  }

  async assignSpecialty(userId: string, specialtyId: string) {
    const user = await this.userRepository.findOne({
      where: { user_id: userId },
      relations: ['specialties'],
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const specialty = await this.specialtyRepository.findOne({
      where: { specialty_id: specialtyId },
    });

    if (!specialty) {
      throw new NotFoundException('Specialty not found');
    }

    if (!user.specialties) {
      user.specialties = [];
    }

    const alreadyAssigned = user.specialties.some(
      (s) => s.specialty_id === specialtyId,
    );

    if (alreadyAssigned) {
      throw new ConflictException('Specialty already assigned to user');
    }

    user.specialties.push(specialty);
    await this.userRepository.save(user);

    return { message: 'Specialty assigned successfully' };
  }

  async removeSpecialty(userId: string, specialtyId: string) {
    const user = await this.userRepository.findOne({
      where: { user_id: userId },
      relations: ['specialties'],
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    user.specialties = user.specialties.filter(
      (s) => s.specialty_id !== specialtyId,
    );

    await this.userRepository.save(user);

    return { message: 'Specialty removed successfully' };
  }
}

  async getRoles() {
    const roles = await this.roleRepository.find({
      order: { role_name: 'ASC' },
    });
    return roles;
  }

  async getSpecialties() {
    const specialties = await this.specialtyRepository.find({
      order: { specialty_name: 'ASC' },
    });
    return specialties;
  }

  async getPermissions() {
    // Get all roles with their permissions
    const roles = await this.roleRepository.find({
      relations: ['permissions'],
      order: { role_name: 'ASC' },
    });

    // Extract unique permissions
    const permissionsMap = new Map();
    roles.forEach(role => {
      if (role.permissions) {
        role.permissions.forEach(permission => {
          if (!permissionsMap.has(permission.permission_id)) {
            permissionsMap.set(permission.permission_id, permission);
          }
        });
      }
    });

    return Array.from(permissionsMap.values()).sort((a, b) => 
      a.permission_name.localeCompare(b.permission_name)
    );
  }
