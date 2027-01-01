import { join } from 'node:path';

import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import { UpdateStop } from '../update/update-stop.pure.ts';

const CONFIG = 'harness.config.json';

export function readHarnessConfig(fs: Pick<Fs, 'read'>, cwd: AbsolutePath): string | undefined {
  const read = fs.read(join(cwd, CONFIG) as AbsolutePath);
  if (read.kind === 'failed')
    throw new UpdateStop(
      `${CONFIG} cannot be read (${read.code}). Nothing was changed. Repair it and run the command again.`,
    );
  return read.kind === 'text' ? read.text : undefined;
}
