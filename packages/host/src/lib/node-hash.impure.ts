import { createHash } from 'node:crypto';

import type { Hash } from '@hancrafted/kernel';

export const nodeHash = {
  sha256: (data) =>
    (typeof data === 'string' ? createHash('sha256').update(data, 'utf8') : createHash('sha256').update(data)).digest(
      'hex',
    ),
} satisfies Hash;
