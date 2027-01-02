import type { ConfigKey } from '@hancrafted/kernel';

import type { KeyFault } from '../../../response-contract/lib/config-fault.types.ts';
import { invalidValue, keyFault } from './key-faults.pure.ts';

export function intentFaults(carrier: Record<string, unknown>, at: ConfigKey): readonly KeyFault[] {
  if (!('intent' in carrier)) return [];
  const key = [...at, 'intent'];
  const written = carrier.intent;
  if (written === '' || written === null) {
    return [keyFault('CONFIG_EMPTY_INTENT', key, 'is empty; write one sentence, or remove the key')];
  }
  return typeof written === 'string' ? [] : [invalidValue(key, 'must be text')];
}
