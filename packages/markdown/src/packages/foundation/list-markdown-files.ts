import { inTreeOrder } from './lib/tree/tree-path.pure.ts';
import { walkTree } from './lib/tree/tree-walk.impure.ts';

export function listMarkdownFiles(root: string): readonly string[] | undefined {
  const found = walkTree(root);
  if (found === undefined) return undefined;
  return inTreeOrder(found);
}
