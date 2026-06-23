import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';
import { timingSafeEqual } from 'crypto';
import { ACCESS_COOKIE, CSRF_COOKIE } from '../../modules/auth/cookies';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Double-submit-cookie CSRF defense. Enforced on any unsafe-method request
 * that presents the access_token cookie. Bearer-token requests are skipped
 * because browsers won't auto-send a bearer header cross-site.
 *
 * NOTE: this is a GLOBAL APP_GUARD and runs BEFORE any route-level
 * JwtAuthGuard. We therefore can't rely on a downstream guard tagging the
 * request (e.g. req.authVia) — instead we look at the request itself to
 * decide if cookie auth was used, which is exactly what a CSRF attacker
 * would exploit. Presence of the access_token cookie is sufficient evidence
 * that the browser will attach session credentials, so we must demand the
 * CSRF token regardless of whether the JWT itself eventually validates.
 *
 * Clients must echo the csrf_token cookie back in the X-CSRF-Token header
 * on every unsafe method (POST/PUT/PATCH/DELETE).
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request & {
      cookies?: Record<string, string>;
    }>();

    if (SAFE_METHODS.has(req.method.toUpperCase())) return true;

    const accessCookie = req.cookies?.[ACCESS_COOKIE];
    if (!accessCookie) {
      // No cookie session attached; either bearer-authenticated or
      // unauthenticated. Either way, CSRF isn't the relevant defense.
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
