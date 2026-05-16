import { randomBytes } from 'crypto';

export class CollaborationLinkHelper {
  private static readonly LINK_LENGTH = 32;
  private static readonly BASE_URL_PLACEHOLDER = '{BASE_URL}';

  static generateSecureToken(): string {
    return randomBytes(this.LINK_LENGTH).toString('hex');
  }

  static generateCollaborationLink(baseUrl: string, token: string): string {
    return `${baseUrl}/collaboration/${token}`;
  }

  static isLinkExpired(expiryTimestamp: Date): boolean {
    return new Date() > expiryTimestamp;
  }

  static calculateExpiryDate(hoursFromNow: number = 8): Date {
    const expiry = new Date();
    expiry.setHours(expiry.getHours() + hoursFromNow);
    return expiry;
  }

  static validateToken(token: string): boolean {
    return /^[a-f0-9]{64}$/.test(token);
  }
}
