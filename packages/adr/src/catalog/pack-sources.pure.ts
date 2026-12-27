import { MANIFEST_FILE } from './manifest.pure.ts';

export const PACKS_ROOT = 'packages/adr/packs';

export const PACK_CATALOG = `${PACKS_ROOT}/${MANIFEST_FILE}`;

export const holdsPackSources = (trackedPaths: readonly string[]): boolean => trackedPaths.includes(PACK_CATALOG);
