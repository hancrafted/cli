import { join } from 'node:path';

import type { FsRead } from '@hancrafted/kernel';

import type { LocatedFault } from '../document/config-document.types.ts';
import type { ConfigPlace } from './reading.types.ts';

const CONFIG_FILE = 'hancrafted.config.yaml';

export const configPathOf = ({ folder, named }: ConfigPlace): string => named ?? join(folder, CONFIG_FILE);

export function unreadFault(content: Exclude<FsRead, { kind: 'text' }>): LocatedFault {
  const [code, wayOut] =
    content.kind === 'missing'
      ? ['CONFIG_NOT_FOUND', 'does not exist']
      : ['CONFIG_UNREADABLE', `cannot be read (${content.code})`];
  return { line: 1, fault: { code, key: [], wayOut } };
}
