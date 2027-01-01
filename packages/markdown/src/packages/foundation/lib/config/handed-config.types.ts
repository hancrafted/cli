import type { ConfigFault } from '../../../response-contract/lib/config-fault.types.ts';

export interface HandedConfig {
  readonly file: string;
  readonly section: unknown;
  readonly faults: readonly ConfigFault<string>[];
}
