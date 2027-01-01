import type { LocatedFault } from '../document/config-document.types.ts';
import type { ConfigKey } from '../section/section.types.ts';

const shown = (key: ConfigKey): string =>
  key.map((part, index) => (typeof part === 'number' ? `[${part}]` : `${index === 0 ? '' : '.'}${part}`)).join('');

export function faultLines(file: string, faults: readonly LocatedFault[]): string[] {
  return faults.map(({ line, fault: { key, wayOut } }) =>
    [`${file}:${line}:`, ...(key.length === 0 ? [] : [shown(key)]), wayOut].join(' '),
  );
}
