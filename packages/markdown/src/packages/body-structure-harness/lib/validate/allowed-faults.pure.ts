import type { ConfigKey } from '@hancrafted/kernel';

import { intentFaults } from '../../../foundation/lib/config/intent-faults.pure.ts';
import { invalidValue, keyFault, noList, unrecognisedKeys } from '../../../foundation/lib/config/key-faults.pure.ts';
import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import type { AllowedTitle } from '../../section.ts';
import type { BodyStructureFault } from './fault.types.ts';

const ITEM_KEYS: Record<keyof AllowedTitle, true> = { value: true, intent: true };

function isTitle(value: unknown): value is string {
  return typeof value === 'string' && value !== '' && value === value.trim();
}

function titleOf(item: unknown): string | undefined {
  return isMapping(item) && isTitle(item.value) ? item.value : undefined;
}

function itemFaults(item: unknown, at: ConfigKey): readonly BodyStructureFault[] {
  if (!isMapping(item)) return [invalidValue(at, 'must be a map with a value, such as { value: Summary }')];
  return [
    ...unrecognisedKeys(item, ITEM_KEYS, at),
    ...(isTitle(item.value) ? [] : [invalidValue([...at, 'value'], 'must be a heading text without spaces around it')]),
    ...intentFaults(item, at),
  ];
}

function repeatedTitleFaults(items: readonly unknown[], at: ConfigKey): readonly BodyStructureFault[] {
  const seen = new Set<string>();
  return items.flatMap((item, index) => {
    const title = titleOf(item);
    if (title === undefined) return [];
    const again = seen.has(title);
    seen.add(title);
    const wayOut = `"${title}" is in the list already; remove one`;
    return again ? [keyFault('CONFIG_DUPLICATE_VOCABULARY_TITLE', [...at, index, 'value'], wayOut)] : [];
  });
}

export function writesAllowedList(entry: Record<string, unknown>): boolean {
  return Array.isArray(entry.allowed) && entry.allowed.length > 0;
}

export function allowedFaults(entry: Record<string, unknown>, at: ConfigKey): readonly BodyStructureFault[] {
  if (!('allowed' in entry)) return [];
  const key = [...at, 'allowed'];
  const items = entry.allowed;
  if (!Array.isArray(items)) return [noList(key)];
  if (items.length === 0) return [keyFault('CONFIG_EMPTY_CONSTRAINT', key, 'must name at least one heading text')];
  return [...items.flatMap((item, index) => itemFaults(item, [...key, index])), ...repeatedTitleFaults(items, key)];
}
