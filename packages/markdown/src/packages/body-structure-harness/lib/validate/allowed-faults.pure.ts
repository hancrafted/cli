import { intentFaults } from '../../../foundation/lib/config/intent-faults.pure.ts';
import { invalidValue, unrecognisedKeys } from '../../../foundation/lib/config/selector-faults.pure.ts';
import { isMapping } from '../../../foundation/lib/yaml/yaml-mapping.pure.ts';
import type { AllowedTitle } from '../../section.ts';
import { fault } from './fault.pure.ts';
import type { BodyStructureFault } from './fault.types.ts';

const ITEM_KEYS: Record<keyof AllowedTitle, true> = { title: true, intent: true };

function isTitle(value: unknown): value is string {
  return typeof value === 'string' && value !== '' && value === value.trim();
}

function titleOf(item: unknown): string | undefined {
  return isMapping(item) && isTitle(item.title) ? item.title : undefined;
}

function itemFaults(item: unknown, at: string): readonly BodyStructureFault[] {
  if (!isMapping(item)) return [invalidValue(at)];
  return [
    ...unrecognisedKeys(item, ITEM_KEYS, at),
    ...(isTitle(item.title) ? [] : [invalidValue(`${at}.title`)]),
    ...intentFaults(item, at),
  ];
}

function repeatedTitleFaults(items: readonly unknown[], at: string): readonly BodyStructureFault[] {
  const seen = new Set<string>();
  return items.flatMap((item, index) => {
    const title = titleOf(item);
    if (title === undefined) return [];
    const again = seen.has(title);
    seen.add(title);
    return again ? [fault('CONFIG_DUPLICATE_VOCABULARY_TITLE', `${at}.allowed[${index}].title`)] : [];
  });
}

export function writesAllowedList(entry: Record<string, unknown>): boolean {
  return Array.isArray(entry.allowed) && entry.allowed.length > 0;
}

export function allowedFaults(entry: Record<string, unknown>, at: string): readonly BodyStructureFault[] {
  if (!('allowed' in entry)) return [];
  const items = entry.allowed;
  if (!Array.isArray(items)) return [invalidValue(`${at}.allowed`)];
  if (items.length === 0) return [fault('CONFIG_EMPTY_CONSTRAINT', `${at}.allowed`)];
  return [
    ...items.flatMap((item, index) => itemFaults(item, `${at}.allowed[${index}]`)),
    ...repeatedTitleFaults(items, at),
  ];
}
