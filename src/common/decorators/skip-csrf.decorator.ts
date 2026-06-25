import { SetMetadata } from '@nestjs/common';

export const SKIP_CSRF_KEY = 'skipCsrf';

/**
 * Marks a route as exempt from the global CsrfGuard.
 */
export const SkipCsrf = () => SetMetadata(SKIP_CSRF_KEY, true);
