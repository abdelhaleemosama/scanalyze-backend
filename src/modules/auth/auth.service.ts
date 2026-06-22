import {
  Injectable,
  Logger,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import Redis from 'ioredis';
import { User } from '../users/entities/user.entity';
import { Role } from '../users/entities/role.entity';
import { RoleEnum } from '../../common/enums/role.enum';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(Role)
    private roleRepository: Repository<Role>,
    private jwtService: JwtService,
    private configService: ConfigService,
    @Inject('REDIS_CLIENT')
    private redisClient: Redis,
  ) {}

  async register(dto: RegisterDto) {
    const existingUser = await this.userRepository.findOne({
      where: [{ username: dto.username }, { email: dto.email }],
    });

    if (existingUser) {
      throw new ConflictException('Username or email already exists');
    }

    // Public self-registration is always assigned the default doctor role.
    // Privileged roles (admin, ai_engineer) must be granted by an admin via
    // POST /users/:id/role. Never trust a client-supplied role_id here.
    const defaultRole = await this.roleRepository.findOne({
      where: { role_name: RoleEnum.DOCTOR },
    });

    if (!defaultRole) {
      throw new BadRequestException('Default role is not configured');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 12);

    const user = this.userRepository.create({
      username: dto.username,
      email: dto.email,
      password_hash: hashedPassword,
      role_id: defaultRole.role_id,
      is_active: true,
    });

    await this.userRepository.save(user);

    const { password_hash, ...result } = user;
    return result;
  }

  async login(dto: LoginDto) {
    const user = await this.userRepository.findOne({
      where: { username: dto.username },
      relations: ['role'],
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.is_active) {
      throw new UnauthorizedException('User account is inactive');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password_hash);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const tokens = await this.generateTokens(user);

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: this.configService.get('jwt.accessExpiry'),
      user: {
        user_id: user.user_id,
        username: user.username,
        email: user.email,
        role: user.role.role_name,
      },
    };
  }

  async logout(userId: string, jti: string) {
    const sessionKey = `session:${userId}:${jti}`;
    const refreshKey = `refresh:${userId}`;
    await this.redisClient.del(sessionKey, refreshKey);
    return { message: 'Logged out successfully' };
  }

  async getCurrentUserProfile(userId: string) {
    const user = await this.userRepository.findOne({
      where: { user_id: userId },
      relations: ['role', 'specialties'],
    });

    if (!user || !user.is_active) {
      throw new UnauthorizedException('User not found or inactive');
    }

    return {
      user_id: user.user_id,
      role_id: user.role_id,
      username: user.username,
      email: user.email,
      is_active: user.is_active,
      created_at: user.created_at,
      updated_at: user.updated_at,
      deleted_at: user.deleted_at,
      role: user.role,
      specialties: user.specialties || [],
    };
  }

  async refreshToken(dto: RefreshTokenDto) {
    let payload: { sub: string };
    try {
      payload = this.jwtService.verify(dto.refreshToken, {
        secret: this.configService.get('jwt.refreshSecret'),
        algorithms: [this.configService.get('jwt.algorithm') || 'HS256'],
        issuer: this.configService.get('jwt.issuer'),
        audience: this.configService.get('jwt.audience'),
      });
    } catch (error) {
      // Log without ever emitting the token itself.
      this.logger.warn(
        `Refresh token verification failed: ${(error as Error).name}`,
      );
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const refreshKey = `refresh:${payload.sub}`;
    const storedToken = await this.redisClient.get(refreshKey);

    if (!storedToken) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const isValid = await bcrypt.compare(dto.refreshToken, storedToken);

    if (!isValid) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await this.userRepository.findOne({
      where: { user_id: payload.sub },
      relations: ['role'],
    });

    if (!user || !user.is_active) {
      throw new UnauthorizedException('User not found or inactive');
    }

    const tokens = await this.generateTokens(user);

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: this.configService.get('jwt.accessExpiry'),
    };
  }

  async changePassword(userId: string, oldPassword: string, newPassword: string) {
    const user = await this.userRepository.findOne({
      where: { user_id: userId },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const isPasswordValid = await bcrypt.compare(oldPassword, user.password_hash);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);
    user.password_hash = hashedPassword;
    await this.userRepository.save(user);

    return { message: 'Password changed successfully' };
  }

  private async generateTokens(user: User) {
    const jti = uuidv4();
    const algorithm = this.configService.get('jwt.algorithm') || 'HS256';
    const issuer = this.configService.get('jwt.issuer');
    const audience = this.configService.get('jwt.audience');

    const payload = {
      sub: user.user_id,
      username: user.username,
      role: user.role.role_name,
      jti,
    };

    const accessToken = this.jwtService.sign(payload, {
      secret: this.configService.get('jwt.secret'),
      expiresIn: this.configService.get('jwt.accessExpiry'),
      algorithm,
      issuer,
      audience,
    });

    const refreshToken = this.jwtService.sign(
      { sub: user.user_id, jti },
      {
        secret: this.configService.get('jwt.refreshSecret'),
        expiresIn: this.configService.get('jwt.refreshExpiry'),
        algorithm,
        issuer,
        audience,
      },
    );

    const sessionKey = `session:${user.user_id}:${jti}`;
    const sessionData = {
      userId: user.user_id,
      role: user.role.role_name,
      isActive: true,
    };

    await this.redisClient.setex(sessionKey, 900, JSON.stringify(sessionData));

    const refreshKey = `refresh:${user.user_id}`;
    const hashedRefreshToken = await bcrypt.hash(refreshToken, 10);
    await this.redisClient.setex(refreshKey, 7 * 24 * 60 * 60, hashedRefreshToken);

    return { accessToken, refreshToken };
  }
}
