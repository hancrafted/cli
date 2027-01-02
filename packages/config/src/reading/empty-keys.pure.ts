import type { ConfigFault, ConfigKey } from '@hancrafted/kernel';

import { foundAtOf } from './fault-report.pure.ts';
import type { AnySection } from './reading.types.ts';

const WAY_OUT = 'is empty; give it a value, or remove the key';

function emptyKeysIn(value: unknown, key: ConfigKey): ConfigKey[] {
  if (value === null) return [key];
  if (Array.isArray(value)) return value.flatMap((item: unknown, index) => emptyKeysIn(item, [...key, index]));
  if (typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([name, held]) => emptyKeysIn(held, [...key, name]));
}

const holds = (key: ConfigKey, other: ConfigKey): boolean => key.every((part, index) => part === other[index]);

// decision: ARCH-019 §3.1
export function emptyKeyFaults(
  written: unknown,
  { mayBeEmpty }: Pick<AnySection, 'mayBeEmpty'>,
  found: readonly ConfigFault[],
): ConfigFault[] {
  return emptyKeysIn(written, [])
    .filter((key) => !mayBeEmpty?.(key) && !found.some((fault) => holds(foundAtOf(fault), key)))
    .map((key) => ({ code: 'CONFIG_INVALID_VALUE', key, wayOut: WAY_OUT }));
}
