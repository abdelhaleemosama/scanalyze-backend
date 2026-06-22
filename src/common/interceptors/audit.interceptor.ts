import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { CurrentUserPayload } from '../decorators/current-user.decorator';
import { AuditService } from '../../modules/audit/audit.service';

export interface AuditMetadata {
  tableName: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'LOGIN' | 'LOGOUT' | 'ACCESS';
  recordId?: string;
}

export const AUDIT_METADATA_KEY = 'audit';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(private readonly auditService: AuditService) {}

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
        const recordId =
          metadata.recordId ||
          (typeof response === 'object' && response !== null
            ? ((response as Record<string, unknown>).id as string) ||
              ((response as Record<string, unknown>)[`${metadata.tableName}_id`] as string)
            : undefined) ||
          (request.params?.id as string | undefined);

        if (!recordId) {
          // Don't fail the request; just record that we couldn't pin the row.
          this.logger.warn(
            `Audit skipped: no recordId resolvable for ${metadata.action} on ${metadata.tableName}`,
          );
          return;
        }

        // Fire-and-forget; audit failure must never bring down a request.
        this.auditService
          .log({
            userId: user.sub,
            recordId,
            tableName: metadata.tableName,
            action: metadata.action,
          })
          .catch((err) =>
            this.logger.error(
              `Failed to persist audit row for ${metadata.action} ${metadata.tableName}:${recordId}: ${(err as Error).message}`,
            ),
          );
      }),
    );
  }
}
