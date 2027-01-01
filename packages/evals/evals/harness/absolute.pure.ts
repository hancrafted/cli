import path from 'node:path';

import type { AbsolutePath, AssetId } from '@hancrafted/kernel';

export const under = (base: AbsolutePath, ...segments: string[]): AbsolutePath =>
  path.join(base, ...segments) as AbsolutePath;

export const relativeTo = (base: string, file: string): string => path.relative(base, file);

export const inside = (base: AbsolutePath, candidate: string): AbsolutePath =>
  (path.isAbsolute(candidate) ? path.normalize(candidate) : path.join(base, candidate)) as AbsolutePath;

export const assetId = (id: string): AssetId => id as AssetId;

export function ancestors(folder: AbsolutePath): AbsolutePath[] {
  const parent = path.dirname(folder) as AbsolutePath;
  return parent === folder ? [folder] : [folder, ...ancestors(parent)];
}
