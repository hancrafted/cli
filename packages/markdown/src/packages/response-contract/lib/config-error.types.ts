import type { ConfigFault } from './config-fault.types.ts';

export interface ConfigErrorResult {
  error: 'CONFIG_REJECTED';
  faults: readonly ConfigFault<string>[];
}
