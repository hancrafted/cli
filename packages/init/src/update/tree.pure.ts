import type { Digester } from './digest.types.ts';
import type { Digest } from './part.types.ts';
import type { TreeFile } from './tree.types.ts';

const byCodeUnit = (left: TreeFile, right: TreeFile): number => (left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0);

export const treeDigest = (files: readonly TreeFile[], digest: Digester): Digest =>
  digest(
    [...files]
      .sort(byCodeUnit)
      .map(([path, text]) => `${path}\0${text.replaceAll('\r\n', '\n')}\0`)
      .join(''),
  );

export const SKILLS_FOLDER = '.agents/skills';
