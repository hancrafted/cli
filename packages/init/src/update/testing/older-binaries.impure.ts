import type { AssetId } from '@hancrafted/kernel';

import { assetsWith } from './shipped-assets.impure.ts';

export const GRADER_ASSET = 'packages/init/assets/grader-kit/graders/verdict.pure.ts.asset';

const SEED_ASSET = 'packages/adr/packs/rules.d.ts';

export const PACK_ADR_ASSET = 'packages/adr/packs/adrs/HCODE-005-naming.md' as AssetId;

export const OLDER_SEED = assetsWith({ [SEED_ASSET]: (text) => `${text}declare const older: 1;\n` });

export const OLDER_PACK = assetsWith({ [PACK_ADR_ASSET]: (text) => `${text}An older sentence.\n` });

export const OLDER_BOTH = assetsWith({
  [GRADER_ASSET]: (text) => `${text}export const older = 1;\n`,
  [SEED_ASSET]: (text) => `${text}declare const older: 1;\n`,
});
