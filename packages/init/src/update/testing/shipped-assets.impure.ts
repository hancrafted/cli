import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AssetId, Assets } from '@hancrafted/kernel';

import { withFakeHashes } from '../../testing.ts';

export const CURRENT = treeAssets(sourceTreeRoot());

export const HASH = nodePorts(CURRENT).hash;

const LOCK_ASSET = 'packages/init/assets/skills-lock.json';

const installable = (id: AssetId): string =>
  id === LOCK_ASSET ? withFakeHashes(CURRENT.text(id), HASH) : CURRENT.text(id);

export function assetsWith(overrides: Readonly<Record<string, (text: string) => string>>): Assets {
  return {
    list: (prefix) => CURRENT.list(prefix),
    text: (id: AssetId) => (overrides[id] ?? ((text: string) => text))(installable(id)),
  };
}

export const CURRENT_ASSETS: Assets = assetsWith({});

export const assetsWithout = (dropped: string): Assets => ({
  list: (prefix) => CURRENT.list(prefix).filter((id) => id !== dropped),
  text: installable,
});
