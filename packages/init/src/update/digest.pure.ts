import type { Hash } from '@hancrafted/kernel';

import type { Digester } from './digest.types.ts';
import type { Digest } from './part.types.ts';

export const digester =
  (hash: Hash): Digester =>
  (text) =>
    `sha256:${hash.sha256(text.replaceAll('\r\n', '\n'))}` as Digest;
