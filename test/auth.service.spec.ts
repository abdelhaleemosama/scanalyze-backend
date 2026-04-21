import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../src/modules/auth/auth.service';
import { User } from '../src/modules/users/entities/user.entity';
import { Role } from '../src/modules/users/entities/role.entity';
import * as bcrypt from 'bcrypt';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

describe('AuthService', () => {
  let service: AuthService;
  let userRepository: any;
  let roleRepository: any;
  let jwtService: jest.Mocked<JwtService>;
  let redisClient: any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Role),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn(),
            verify: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const config: Record<string, any> = {
                'jwt.secret': 'test-secret',
                'jwt.accessExpiry': '15m',
                'jwt.refreshExpiry': '7d',
              };
              return config[key];
            }),
          },
        },
        {
          provide: 'REDIS_CLIENT',
          useValue: {
            setex: jest.fn(),
            get: jest.fn(),
            del: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    userRepository = module.get(getRepositoryToken(User));
    roleRepository = module.get(getRepositoryToken(Role));
    jwtService = module.get(JwtService) as jest.Mocked<JwtService>;
    redisClient = module.get('REDIS_CLIENT');
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('login', () => {
    it('should return tokens on successful login', async () => {
      const mockUser = {
        user_id: '123',
        username: 'testuser',
        password_hash: await bcrypt.hash('password', 12),
        is_active: true,
        role: { role_name: 'doctor' },
      };

      userRepository.findOne.mockResolvedValue(mockUser);
      jwtService.sign.mockReturnValue('mock-token');
      redisClient.setex.mockResolvedValue('OK');

      const result = await service.login({
        username: 'testuser',
        password: 'password',
      });

      expect(result).toHaveProperty('accessToken');
      expect(result).toHaveProperty('refreshToken');
      expect(result.user.username).toBe('testuser');
    });

    it('should throw UnauthorizedException for invalid credentials', async () => {
      userRepository.findOne.mockResolvedValue(null);

      await expect(
        service.login({ username: 'invalid', password: 'wrong' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException for inactive user', async () => {
      const mockUser = {
        user_id: '123',
        username: 'testuser',
        password_hash: await bcrypt.hash('password', 12),
        is_active: false,
        role: { role_name: 'doctor' },
      };

      userRepository.findOne.mockResolvedValue(mockUser);

      await expect(
        service.login({ username: 'testuser', password: 'password' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('logout', () => {
    it('should delete session and refresh token from Redis', async () => {
      redisClient.del.mockResolvedValue(1);

      const result = await service.logout('user-id', 'jti');

      expect(redisClient.del).toHaveBeenCalledWith('session:user-id:jti', 'refresh:user-id');
      expect(result.message).toBe('Logged out successfully');
    });
  });
});
