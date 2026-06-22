import { SetMetadata, UseInterceptors, applyDecorators } from '@nestjs/common';
import { AuditInterceptor, AUDIT_METADATA_KEY } from '../interceptors/audit.interceptor';

/**
 * Mark an endpoint as a PHI read so the AuditInterceptor records who
 * accessed which record. Use on every findOne / download-link / detail
 * endpoint that returns patient health information.
 *
 * Example:
 *   @AuditRead('scan')
 *   @Get(':id')
 *   findOne(@Param('id') id: string) { ... }
 */
export function AuditRead(tableName: string) {
  return applyDecorators(
    SetMetadata(AUDIT_METADATA_KEY, { tableName, action: 'ACCESS' }),
    UseInterceptors(AuditInterceptor),
  );
}
