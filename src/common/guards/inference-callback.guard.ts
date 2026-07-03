import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Guard for AI worker → backend callbacks.
 *
 * Primary auth: an HMAC-SHA256 signature over `${timestamp}.${rawBody}` sent
 * as `X-Inference-Signature: t=<unix-seconds>,v1=<hex-hmac>`, computed with
 * INFERENCE_CALLBACK_SECRET. Verified in constant time, with a 5-minute
 * timestamp skew window to bound replays.
 *
 * Migration fallback: if INFERENCE_CALLBACK_ALLOW_LEGACY_KEY=true, also
 * accept the legacy `x-inference-api-key: <secret>` header using a
 * constant-time compare, with a deprecation warning per request. Defaults
 * to false so the legacy path is closed unless an operator opts in.
 */
@Injectable()
export class InferenceCallbackGuard implements CanActivate {
  private readonly logger = new Logger(InferenceCallbackGuard.name);
  private static readonly MAX_SKEW_SECONDS = 300;

  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<
      Request & { rawBody?: Buffer }
    >();
    const secret = this.configService.get<string>('INFERENCE_CALLBACK_SECRET');

    if (!secret || secret.length < 16) {
      this.logger.error(
        'INFERENCE_CALLBACK_SECRET is missing or too short; rejecting callback',
      );
      throw new UnauthorizedException('Callback authentication unavailable');
    }

    const signatureHeader = this.getHeader(req, 'x-inference-signature');
    if (signatureHeader) {
      return this.verifyHmac(req, signatureHeader, secret);
    }

    if (this.legacyKeyAllowed()) {
      const legacyKey = this.getHeader(req, 'x-inference-api-key');
      if (legacyKey && this.constantTimeEqualString(legacyKey, secret)) {
        this.logger.warn(
          'Inference callback authenticated with deprecated x-inference-api-key header; migrate worker to X-Inference-Signature HMAC',
        );
        return true;
      }
      this.logger.error(
        `DEBUG InferenceCallbackGuard: legacy key present=${!!legacyKey}, match=false`,
      );
    } else {
      this.logger.error(
        'DEBUG InferenceCallbackGuard: no HMAC signature header AND legacy key NOT allowed — rejecting',
      );
    }

    throw new UnauthorizedException('Invalid inference callback signature');
  }

  private legacyKeyAllowed(): boolean {
    return (
      (this.configService.get<string>('INFERENCE_CALLBACK_ALLOW_LEGACY_KEY') ||
        'false').toLowerCase() === 'true'
    );
  }

  private verifyHmac(
    req: Request & { rawBody?: Buffer },
    signatureHeader: string,
    secret: string,
  ): boolean {
    const parsed = this.parseSignatureHeader(signatureHeader);
    if (!parsed) {
      throw new UnauthorizedException('Malformed inference callback signature');
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - parsed.timestamp) > InferenceCallbackGuard.MAX_SKEW_SECONDS) {
      throw new UnauthorizedException('Inference callback timestamp outside allowed window');
    }

    const rawBody = req.rawBody;
    if (!rawBody) {
      // Without the raw bytes we can't reproduce the worker's HMAC; treat
      // this as a server-side configuration bug rather than as auth success.
      this.logger.error(
        'rawBody not captured for inference callback; check express body-parser verify hook',
      );
      throw new UnauthorizedException('Unable to verify inference callback');
    }

    const payload = `${parsed.timestamp}.${rawBody.toString('utf8')}`;
    const expected = createHmac('sha256', secret).update(payload).digest();

    let provided: Buffer;
    try {
      provided = Buffer.from(parsed.hexSignature, 'hex');
    } catch {
      throw new UnauthorizedException('Invalid inference callback signature');
    }

    if (provided.length !== expected.length) {
      throw new UnauthorizedException('Invalid inference callback signature');
    }

    if (!timingSafeEqual(provided, expected)) {
      throw new UnauthorizedException('Invalid inference callback signature');
    }

    return true;
  }

  private parseSignatureHeader(
    header: string,
  ): { timestamp: number; hexSignature: string } | null {
    let t: number | undefined;
    let v1: string | undefined;
    for (const part of header.split(',')) {
      const [k, v] = part.split('=').map((s) => s?.trim());
      if (!k || !v) continue;
      if (k === 't') {
        const parsed = Number.parseInt(v, 10);
        if (Number.isFinite(parsed)) t = parsed;
      } else if (k === 'v1') {
        v1 = v;
      }
    }
    if (t === undefined || !v1) return null;
    return { timestamp: t, hexSignature: v1 };
  }

  private constantTimeEqualString(a: string, b: string): boolean {
    const aBuf = Buffer.from(a);
    const bBuf = Buffer.from(b);
    if (aBuf.length !== bBuf.length) return false;
    return timingSafeEqual(aBuf, bBuf);
  }

  private getHeader(req: Request, name: string): string | undefined {
    const v = req.headers[name];
    if (Array.isArray(v)) return v[0];
    return v;
  }
}
