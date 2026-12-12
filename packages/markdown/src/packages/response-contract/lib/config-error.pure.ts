import type { ConfigErrorResult } from './config-error.types';

export function isConfigError(result: object): result is ConfigErrorResult {
  return 'error' in result;
}
