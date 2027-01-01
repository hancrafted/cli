import { join } from 'node:path';

import type { AbsolutePath, Fs } from '@hancrafted/kernel';

export function readHarnessConfig(fs: Fs, cwd: AbsolutePath): unknown {
  const file = fs.read(join(cwd, 'harness.config.json') as AbsolutePath);
  if (file.kind !== 'text') return undefined;
  try {
    return JSON.parse(file.text);
  } catch {
    return undefined;
  }
}
