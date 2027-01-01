import path from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';

import { under } from './absolute.pure.ts';

export function fixtureFolder(skillFolder: AbsolutePath, name: string): AbsolutePath {
  const folder = under(skillFolder, 'fixtures');
  const resolved = under(folder, name);
  if (name === '' || path.isAbsolute(name) || !resolved.startsWith(`${folder}${path.sep}`)) {
    throw new Error(`fixture "${name}" must name a folder under ${folder}`);
  }
  return resolved;
}
