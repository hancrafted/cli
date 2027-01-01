import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import { isStringList } from '../catalog/guards.pure.ts';
import { InvalidCall } from './invalid-call.pure.ts';
import { parseJsonObject } from './json-object.pure.ts';
import { PROJECT_CONFIG } from './pack-choice.pure.ts';
import { readInput } from './read-input.impure.ts';
import type { ProjectConfigRead } from './sync.types.ts';

export function readProjectConfig(fs: Fs, cwd: AbsolutePath): ProjectConfigRead {
  const read = readInput(fs, cwd, PROJECT_CONFIG);
  if (read.kind === 'unreadable') return read;
  if (read.kind === 'missing') return { kind: 'config', text: undefined, packs: undefined };
  const { adrPacks: packs } = parseJsonObject(read.text, PROJECT_CONFIG);
  if (packs !== undefined && !isStringList(packs)) {
    throw new InvalidCall(`${PROJECT_CONFIG}: adrPacks must be a list of pack ids`);
  }
  return { kind: 'config', text: read.text, packs };
}
