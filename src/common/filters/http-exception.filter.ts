import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

interface ErrorResponseBody {
  statusCode: number;
  timestamp: string;
  path: string;
  method: string;
  message: unknown;
  correlationId?: string;
  error?: string;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('HttpExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    if (host.getType() !== 'http') {
      this.logger.error(
        `Non-HTTP exception (context=${host.getType()}): ${exception instanceof Error ? exception.message : 'Unknown error'}`,
        exception instanceof Error ? exception.stack : undefined,
      );
      throw exception;
    }

    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const isProduction = process.env.NODE_ENV === 'production';
    const isHttpException = exception instanceof HttpException;

    // PostgreSQL "invalid input syntax for type uuid" → 400, not 500
    const isUuidSyntaxError =
      !isHttpException &&
      exception instanceof Error &&
      exception.message.includes('invalid input syntax for type uuid');

    // PostgreSQL foreign-key violation (23503) → referenced entity doesn't exist → 404
    const isFkViolation =
      !isHttpException &&
      exception instanceof Error &&
      (exception as Error & { code?: string }).code === '23503';

    const status = isHttpException
      ? exception.getStatus()
      : isUuidSyntaxError
        ? HttpStatus.BAD_REQUEST
        : isFkViolation
          ? HttpStatus.NOT_FOUND
          : HttpStatus.INTERNAL_SERVER_ERROR;

    const correlationId =
      (request.headers['x-correlation-id'] as string | undefined) ||
      (request as Request & { correlationId?: string }).correlationId;

    // Always log the full exception with stack server-side — never to the client.
    const logPayload = {
      statusCode: status,
      path: request.url,
      method: request.method,
      correlationId,
      stack: exception instanceof Error ? exception.stack : undefined,
      name: exception instanceof Error ? exception.name : undefined,
    };

    if (status >= 500) {
      this.logger.error(
        `${request.method} ${request.url} ${status}: ${this.describeException(exception)}`,
        exception instanceof Error ? exception.stack : undefined,
      );
      this.logger.error(JSON.stringify(logPayload));
    } else {
      this.logger.warn(
        `${request.method} ${request.url} ${status}: ${this.describeException(exception)}`,
      );
    }

    const body: ErrorResponseBody = {
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
      method: request.method,
      message: this.buildClientMessage(exception, status, isProduction, isUuidSyntaxError, isFkViolation),
      correlationId,
    };

    if (correlationId) {
      response.setHeader('X-Correlation-Id', correlationId);
    }

    response.status(status).json(body);
  }

  private describeException(exception: unknown): string {
    if (exception instanceof HttpException) {
      const r = exception.getResponse();
      if (typeof r === 'string') return r;
      const msg = (r as Record<string, unknown>).message;
      if (typeof msg === 'string') return msg;
      if (Array.isArray(msg)) return msg.join('; ');
      return exception.message;
    }
    if (exception instanceof Error) return `${exception.name}: ${exception.message}`;
    return 'Unknown error';
  }

  private buildClientMessage(
    exception: unknown,
    status: number,
    isProduction: boolean,
    isUuidSyntaxError = false,
    isFkViolation = false,
  ): unknown {
    // HttpException: payload is already client-safe (Nest exceptions, DTO errors, etc.)
    if (exception instanceof HttpException) {
      const r = exception.getResponse();
      if (typeof r === 'string') return r;
      const obj = r as Record<string, unknown>;
      // Keep validation message arrays intact for clients.
      return obj.message ?? obj;
    }

    // UUID syntax error promoted to 400 — safe to tell client.
    if (isUuidSyntaxError) return 'Invalid UUID format';

    // FK violation promoted to 404 — referenced entity does not exist.
    if (isFkViolation) return 'Referenced resource not found';

    // Non-HTTP exception: 5xx → never leak internals in production.
    if (status >= 500) {
      return isProduction
        ? 'Internal server error'
        : exception instanceof Error
          ? exception.message
          : 'Internal server error';
    }

    return 'Request failed';
  }
}
