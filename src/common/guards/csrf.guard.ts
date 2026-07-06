import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { timingSafeEqual } from 'crypto';
import { ACCESS_COOKIE, CSRF_COOKIE } from '../../modules/auth/cookies';
import { SKIP_CSRF_KEY } from '../decorators/skip-csrf.decorator';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Double-submit-cookie CSRF defense. Enforced on any unsafe-method request
 * that presents the access_token cookie. Bearer-token requests are skipped
 * because browsers won't auto-send a bearer header cross-site.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) { }

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;

    const req = context.switchToHttp().getRequest<Request & {
      cookies?: Record<string, string>;
    }>();

    if (SAFE_METHODS.has(req.method.toUpperCase())) return true;

    // Endpoints that establish a new session (login, register) are exempt:
    // the browser may still carry a stale access_token cookie from a prior
    // session, but the request itself is unauthenticated and about to
    // replace that session entirely.
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_CSRF_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) return true;

    // If the request carries a Bearer token, the browser cannot forge that
    // header cross-site, so CSRF is not the relevant defense.
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) return true;

    const accessCookie = req.cookies?.[ACCESS_COOKIE];
    if (!accessCookie) {
      // No cookie session attached; unauthenticated request.
      return true;
    }

    const cookieToken = req.cookies?.[CSRF_COOKIE];
    const headerTokenRaw = req.headers['x-csrf-token'];
    const headerToken = Array.isArray(headerTokenRaw) ? headerTokenRaw[0] : headerTokenRaw;

    if (!cookieToken || !headerToken) {
      throw new ForbiddenException('Missing CSRF token');
    }

    const a = Buffer.from(cookieToken);
    const b = Buffer.from(headerToken);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new ForbiddenException('Invalid CSRF token');
    }

    return true;
  }
}
