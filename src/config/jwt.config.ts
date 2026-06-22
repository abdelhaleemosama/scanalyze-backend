import { registerAs } from '@nestjs/config';

function readSecret(name: string): string {
  const value = process.env[name];
  if (!value || value.length < 32) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        `${name} is required and must be at least 32 characters in production`,
      );
    }
    // Outside production we still require *some* value so that two distinct
    // secrets are configured for access and refresh; surface a loud warning
    // instead of silently sharing a default across deployments.
    // eslint-disable-next-line no-console
    console.warn(
      `[jwt.config] ${name} is missing or too short; using a development-only placeholder. Set ${name} (>= 32 chars) before deploying.`,
    );
    return `dev-only-${name.toLowerCase()}-do-not-use-in-production-${name}`;
  }
  return value;
}

export default registerAs('jwt', () => ({
  // Access tokens: short-lived, used on every API call.
  secret: readSecret('JWT_SECRET'),
  accessExpiry: process.env.JWT_ACCESS_EXPIRY || '15m',

  // Refresh tokens: distinct secret so an access-token leak can't be turned
  // into a forged refresh token (and vice versa).
  refreshSecret: readSecret('JWT_REFRESH_SECRET'),
  refreshExpiry: process.env.JWT_REFRESH_EXPIRY || '7d',

  // Pinned algorithm; defeats alg=none and key-confusion attacks.
  algorithm: 'HS256' as const,

  // Standard claims verified by JwtStrategy.
  issuer: process.env.JWT_ISSUER || 'scanalyze-api',
  audience: process.env.JWT_AUDIENCE || 'scanalyze-clients',
}));
