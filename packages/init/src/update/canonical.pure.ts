import { extract } from './extract.pure.ts';
import { inject } from './inject.pure.ts';
import { partKey } from './locator.pure.ts';
import type { Locator } from './part.types.ts';

export function canonical(locator: Locator, text: string): string {
  if (locator.kind === 'yaml') return text;
  const readBack = extract(locator, inject(locator, undefined, text));
  if (readBack === undefined) throw new Error(`${partKey(locator)}: the shipped text does not read back`);
  return readBack;
}
