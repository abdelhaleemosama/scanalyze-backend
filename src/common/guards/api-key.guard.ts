import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import * as crypto from 'crypto';

export const API_KEY_HEADER = 'x-api-key';
export const API_KEY_METADATA = 'apiKey';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private configService: ConfigService,
    private reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const requiresApiKey = this.reflector.get<boolean>(
      API_KEY_METADATA,
      context.getHandler(),
    );

    if (!requiresApiKey) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const apiKey = request.headers[API_KEY_HEADER];

    if (!apiKey) {
      throw new UnauthorizedException('API key is required');
    }

    const validKeys = this.getValidApiKeys();
    const hashedKey = this.hashApiKey(apiKey);

    if (!validKeys.includes(hashedKey)) {
      throw new UnauthorizedException('Invalid API key');
    }

    return true;
  }

  private getValidApiKeys(): string[] {
    const keys = this.configService.get<string>('API_KEYS', '');
    return keys.split(',').filter(Boolean);
  }

  private hashApiKey(key: string): string {
    return crypto.createHash('sha256').update(key).digest('hex');
  }
}

export const RequireApiKey = () => {
  return (target: any, propertyKey: string, descriptor: PropertyDescriptor) => {
    Reflect.defineMetadata(API_KEY_METADATA, true, descriptor.value);
    return descriptor;
  };
};
