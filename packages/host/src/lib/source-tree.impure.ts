import { resolve } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';

export function sourceTreeRoot(): AbsolutePath {
  return resolve(import.meta.dirname, '..', '..', '..', '..') as AbsolutePath;
}
