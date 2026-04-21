import { registerAs } from '@nestjs/config';
// TODO - Adjust the default values and ensure that environment variables are set in production for security
export default registerAs('jwt', () => ({
  secret: process.env.JWT_SECRET || 'default-secret-change-in-production',
  accessExpiry: process.env.JWT_ACCESS_EXPIRY || '12h',
  refreshExpiry: process.env.JWT_REFRESH_EXPIRY || '7d',
}));
