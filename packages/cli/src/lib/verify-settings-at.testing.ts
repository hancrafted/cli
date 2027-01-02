import type { AbsolutePath, Ports } from '@hancrafted/kernel';

import { SECTIONS } from './compose.impure.ts';
import type { CallSettings } from './compose.types.ts';
import { readCallConfig } from './project-config.impure.ts';

export async function verifySettingsAt(
  { fs }: Pick<Ports, 'fs'>,
  cwd: AbsolutePath,
): Promise<Pick<CallSettings, 'readVerifySettings'>> {
  const { readVerifySettings } = await readCallConfig({ fs, cwd, command: 'verify', named: undefined }, SECTIONS);
  return { readVerifySettings };
}
