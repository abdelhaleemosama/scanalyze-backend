import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import Redis from 'ioredis';
import { Inject } from '@nestjs/common';
import { ACCESS_COOKIE } from '../cookies';

export interface JwtPayload {
  sub: string;
  username: string;
  role: string;
  jti: string;
  iat: number;
  exp: number;
}

function extractFromCookie(req: Request): string | null {
  const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
  return cookies?.[ACCESS_COOKIE] || null;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private configService: ConfigService,
    @Inject('REDIS_CLIENT') private redisClient: Redis,
  ) {
    super({
      // Bearer header first — explicit token always wins over ambient cookie.
      // This lets API clients (Postman, mobile) pass an invalid Bearer to test
      // unauthenticated behaviour without the cookie jar silently authenticating.
      // Browser SPA: no Bearer header present → falls through to cookie.
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        extractFromCookie,
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('jwt.secret'),
      algorithms: [configService.get<string>('jwt.algorithm') || 'HS256'],
      issuer: configService.get<string>('jwt.issuer'),
      audience: configService.get<string>('jwt.audience'),
      passReqToCallback: true,
    });
  }

  async validate(req: Request, payload: JwtPayload) {
    const sessionKey = `session:${payload.sub}:${payload.jti}`;
    const session = await this.redisClient.get(sessionKey);

    if (!session) {
      throw new UnauthorizedException('Session expired or invalid');
    }

    const sessionData = JSON.parse(session);

    if (!sessionData.isActive) {
      throw new UnauthorizedException('User session is not active');
    }

    // Tag how the request authenticated so the CSRF guard can require the
    // double-submit token only on cookie-authenticated state-changing calls.
    const authedViaCookie = !!extractFromCookie(req);
    (req as Request & { authVia?: 'cookie' | 'bearer' }).authVia = authedViaCookie
      ? 'cookie'
      : 'bearer';

    return {
      sub: payload.sub,
      username: payload.username,
      role: payload.role,
      jti: payload.jti,
    };
  }
}
