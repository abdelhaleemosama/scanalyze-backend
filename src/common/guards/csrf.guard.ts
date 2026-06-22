import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Request } from 'express';
import { timingSafeEqual } from 'crypto';
import { CSRF_COOKIE } from '../../modules/auth/cookies';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Double-submit-cookie CSRF defense. Enforced ONLY on requests that were
 * authenticated via the access_token cookie; bearer-token requests don't
 * need it because browsers won't auto-send a bearer header cross-site.
 *
 * Clients must echo the csrf_token cookie back in the X-CSRF-Token header
 * on every unsafe method (POST/PUT/PATCH/DELETE).
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request & {
      cookies?: Record<string, string>;
      authVia?: 'cookie' | 'bearer';
    }>();

    if (SAFE_METHODS.has(req.method.toUpperCase())) return true;
    // Only cookie-authenticated requests need CSRF protection. Bearer tokens
    // aren't auto-sent by the browser on cross-site requests.
    if (req.authVia !== 'cookie') return true;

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
