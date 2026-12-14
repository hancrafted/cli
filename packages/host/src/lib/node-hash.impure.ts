import { createHash } from 'node:crypto';
import type { Hash } from '@hancrafted/kernel';

export const nodeHash = {
  sha256: (text) => createHash('sha256').update(text, 'utf8').digest('hex'),
} satisfies Hash;
