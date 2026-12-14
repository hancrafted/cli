import type { Recorded } from './manifest.types.ts';
import type { Digest } from './part.types.ts';

export function withTree(recorded: Recorded | undefined, tree: Digest | undefined): Recorded | undefined {
  if (recorded === undefined || recorded.policy === 'kept') return recorded;
  const { policy, digest, comment } = recorded;
  const plain = { policy, digest, ...(comment === undefined ? {} : { comment }) };
  return tree === undefined ? plain : { ...plain, tree };
}

export const treeOf = (recorded: Recorded | undefined): Digest | undefined =>
  recorded === undefined || recorded.policy === 'kept' ? undefined : recorded.tree;
