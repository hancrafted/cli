import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import { isStringList } from '../catalog/guards.pure.ts';
import { parseJsonObject } from './json-object.pure.ts';
import { absolute } from './observe.impure.ts';
import { PROJECT_CONFIG } from './pack-choice.pure.ts';
import type { ProjectConfig } from './sync.types.ts';

export function readProjectConfig(fs: Fs, cwd: AbsolutePath): ProjectConfig {
  const read = fs.read(absolute(cwd, PROJECT_CONFIG));
  if (read.kind !== 'text') return { text: undefined, packs: [] };
  const { adrPacks: packs } = parseJsonObject(read.text, PROJECT_CONFIG);
  if (packs === undefined) return { text: read.text, packs: [] };
  if (!isStringList(packs)) throw new Error(`${PROJECT_CONFIG}: adrPacks must be a list of pack ids`);
  return { text: read.text, packs };
}
