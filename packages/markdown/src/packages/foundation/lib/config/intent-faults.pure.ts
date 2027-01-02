import type { ConfigKey } from '@hancrafted/kernel';

import type { KeyFault } from '../../../response-contract/lib/config-fault.types.ts';
import { invalidValue, keyFault } from './key-faults.pure.ts';

const OPTIONAL = 'is empty; write one sentence, or remove the key';

export const RULE_INTENT = 'is empty; write one sentence that says why the rule exists';
export const PATTERN_INTENT = 'is empty; write one sentence that says the pattern in words';

export function intentFaults(
  carrier: Record<string, unknown>,
  at: ConfigKey,
  whenEmpty: string = OPTIONAL,
): readonly KeyFault[] {
  if (!('intent' in carrier)) return [];
  const key = [...at, 'intent'];
  const written = carrier.intent;
  if (written === '' || written === null) return [keyFault('CONFIG_EMPTY_INTENT', key, whenEmpty)];
  return typeof written === 'string' ? [] : [invalidValue(key, 'must be text')];
}
