import { CookieOptions, Response } from 'express';
import { randomBytes } from 'crypto';

export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';
export const CSRF_COOKIE = 'csrf_token';

function baseCookieOptions(maxAgeSeconds: number): CookieOptions {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    // 'strict' in prod blocks cross-site CSRF cleanly; 'lax' in dev so
    // localhost:5173 -> localhost:3000 still works during development.
    sameSite: isProd ? 'strict' : 'lax',
    path: '/',
    maxAge: maxAgeSeconds * 1000,
  };
}

export function setAuthCookies(
  res: Response,
  tokens: { accessToken: string; refreshToken: string },
  ttls: { accessSeconds: number; refreshSeconds: number },
): string {
  res.cookie(ACCESS_COOKIE, tokens.accessToken, baseCookieOptions(ttls.accessSeconds));

  // Refresh cookie scoped to /auth so it's only sent to refresh/logout flows.
  res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
    ...baseCookieOptions(ttls.refreshSeconds),
    path: '/auth',
  });

  // CSRF cookie is intentionally NOT httpOnly so the SPA can echo it back
  // in the X-CSRF-Token header (double-submit pattern). Same lifetime as
  // the access cookie.
  const csrf = randomBytes(32).toString('hex');
  res.cookie(CSRF_COOKIE, csrf, {
    ...baseCookieOptions(ttls.accessSeconds),
    httpOnly: false,
  });
  return csrf;
}

export function clearAuthCookies(res: Response): void {
  const isProd = process.env.NODE_ENV === 'production';
  const opts: CookieOptions = {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    path: '/',
  };
  res.clearCookie(ACCESS_COOKIE, opts);
  res.clearCookie(REFRESH_COOKIE, { ...opts, path: '/auth' });
  res.clearCookie(CSRF_COOKIE, { ...opts, httpOnly: false });
}
