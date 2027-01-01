import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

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

export function legacyHash(folder: string, locale?: string): string {
  const files = (dir: string, prefix: string): [string, Buffer][] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry): [string, Buffer][] => {
      if (entry.isDirectory()) {
        return ['.git', 'node_modules'].includes(entry.name)
          ? []
          : files(join(dir, entry.name), `${prefix}${entry.name}/`);
      }
      return entry.isFile() ? [[`${prefix}${entry.name}`, readFileSync(join(dir, entry.name))]] : [];
    });
  const hash = createHash('sha256');
  for (const [path, body] of files(folder, '').sort(([left], [right]) => left.localeCompare(right, locale))) {
    hash.update(path);
    hash.update(body);
  }
  return hash.digest('hex');
}
