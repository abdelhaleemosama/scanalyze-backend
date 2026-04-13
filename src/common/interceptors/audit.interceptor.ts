import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { CurrentUserPayload } from '../decorators/current-user.decorator';

export interface AuditMetadata {
  tableName: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'LOGIN' | 'LOGOUT' | 'ACCESS';
  recordId?: string;
}

export const AUDIT_METADATA_KEY = 'audit';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    const user = request.user as CurrentUserPayload | undefined;
    const metadata = Reflect.getMetadata(
      AUDIT_METADATA_KEY,
      context.getHandler(),
    ) as AuditMetadata | undefined;

    if (!metadata || !user) {
      return next.handle();
    }

    return next.handle().pipe(
      tap((response) => {
        setImmediate(() => {
          console.log('[AUDIT]', {
            userId: user.sub,
            tableName: metadata.tableName,
            action: metadata.action,
            recordId: metadata.recordId || (response as any)?.id,
            timestamp: new Date().toISOString(),
          });
        });
      }),
    );
  }
}
