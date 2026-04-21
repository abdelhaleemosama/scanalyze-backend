import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class LoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction): void {
    const { method, originalUrl } = req;
    let errorMessage: string | undefined;

    const captureErrorMessage = (payload: unknown) => {
      if (res.statusCode < 400) {
        return;
      }

      if (typeof payload === 'string') {
        errorMessage = payload;
        return;
      }

      if (payload && typeof payload === 'object') {
        const payloadObject = payload as Record<string, unknown>;
        const message = payloadObject.message;
        const error = payloadObject.error;

        if (Array.isArray(message)) {
          errorMessage = message.join(', ');
          return;
        }

        if (typeof message === 'string') {
          errorMessage = message;
          return;
        }

        if (typeof error === 'string') {
          errorMessage = error;
        }
      }
    };

    const originalJson = res.json.bind(res);
    res.json = (body: unknown) => {
      captureErrorMessage(body);
      return originalJson(body);
    };

    const originalSend = res.send.bind(res);
    res.send = (body: unknown) => {
      captureErrorMessage(body);
      return originalSend(body);
    };

    res.on('finish', () => {
      const { statusCode } = res;

      if (statusCode >= 500) {
        const message = errorMessage || res.statusMessage;
        this.logger.error(`${method} ${originalUrl} ${statusCode}${message ? ` ${message}` : ''}`);
      } else if (statusCode >= 400) {
        const message = errorMessage || res.statusMessage;
        this.logger.error(`${method} ${originalUrl} ${statusCode}${message ? ` ${message}` : ''}`);
      } else {
        this.logger.log(`${method} ${originalUrl} ${statusCode}`);
      }
    });

    next();
  }
}
