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
import { createHash, timingSafeEqual } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import Redis from 'ioredis';
import { User } from '../users/entities/user.entity';
import { Role } from '../users/entities/role.entity';
import { RoleEnum } from '../../common/enums/role.enum';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';

/** SHA-256 hex of a refresh JWT, used as its Redis fingerprint. */
function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Constant-time compare of two equal-length hex strings. */
function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  return timingSafeEqual(aBuf, bBuf);
}

/**
 * Parse a duration string like '15m', '12h', '7d', '900s', or a numeric
 * literal in seconds into a number of seconds. Throws on unparseable input
 * so a typo in JWT_ACCESS_EXPIRY can never silently fall back to 0.
 */
function parseDurationToSeconds(input: string | number | undefined): number {
  if (input === undefined || input === null || input === '') {
    throw new Error('Duration is required');
  }
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input <= 0) throw new Error(`Invalid duration: ${input}`);
    return Math.floor(input);
  }
  const m = input.trim().match(/^(\d+)\s*([smhd])?$/i);
  if (!m) throw new Error(`Invalid duration format: ${input}`);
  const n = Number.parseInt(m[1], 10);
  const unit = (m[2] || 's').toLowerCase();
  switch (unit) {
    case 's': return n;
    case 'm': return n * 60;
    case 'h': return n * 60 * 60;
    case 'd': return n * 60 * 60 * 24;
    default: throw new Error(`Unknown duration unit: ${unit}`);
  }
}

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
      accessTtlSeconds: tokens.accessTtlSeconds,
      refreshTtlSeconds: tokens.refreshTtlSeconds,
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
    await this.revokeSession(userId, jti);
    return { message: 'Logged out successfully' };
  }

  private async revokeSession(userId: string, jti: string): Promise<void> {
    await this.redisClient.del(
      `session:${userId}:${jti}`,
      `refresh:${userId}:${jti}`,
    );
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
    let payload: { sub: string; jti: string };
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

    if (!payload.jti) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const refreshKey = `refresh:${payload.sub}:${payload.jti}`;
    const storedToken = await this.redisClient.get(refreshKey);

    if (!storedToken) {
      // No matching record — either the token already rotated, the session
      // was logged out, or someone is replaying a stale token. Treat as a
      // potential reuse and refuse without further detail.
      this.logger.warn(`Refresh token reuse or stale for user ${payload.sub}`);
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (!constantTimeHexEqual(hashRefreshToken(dto.refreshToken), storedToken)) {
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

    // Rotation: now that the new pair is issued, invalidate the previous
    // jti's session and refresh record. The old access token (carrying the
    // old jti) will fail JwtStrategy's session lookup on its next use.
    await this.revokeSession(payload.sub, payload.jti);

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      accessTtlSeconds: tokens.accessTtlSeconds,
      refreshTtlSeconds: tokens.refreshTtlSeconds,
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

    const sessionTtl = parseDurationToSeconds(
      this.configService.get('jwt.accessExpiry'),
    );
    const refreshTtl = parseDurationToSeconds(
      this.configService.get('jwt.refreshExpiry'),
    );

    const sessionKey = `session:${user.user_id}:${jti}`;
    const sessionData = {
      userId: user.user_id,
      role: user.role.role_name,
      isActive: true,
    };

    // Session TTL deliberately mirrors the access-token TTL so the JWT can
    // never outlive its server-side session anchor. Refresh records are
    // keyed by jti so multiple devices coexist and a rotated jti can be
    // revoked individually.
    await this.redisClient.setex(sessionKey, sessionTtl, JSON.stringify(sessionData));

    const refreshKey = `refresh:${user.user_id}:${jti}`;
    // SHA-256 of the JWT is sufficient here: the input is already high-
    // entropy and server-only, so the expensive properties of bcrypt
    // (slow KDF, salt) buy nothing. SHA-256 avoids spending ~100 ms of
    // CPU per refresh.
    await this.redisClient.setex(refreshKey, refreshTtl, hashRefreshToken(refreshToken));

    return {
      accessToken,
      refreshToken,
      accessTtlSeconds: sessionTtl,
      refreshTtlSeconds: refreshTtl,
    };
  }
}
