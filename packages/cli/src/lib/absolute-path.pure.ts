import { isAbsolute, join } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';

const SLASHES_AT_THE_END = /(?<=.)\/+$/;

export const absoluteFrom = (cwd: AbsolutePath, path: string): AbsolutePath =>
  (isAbsolute(path) ? path : join(cwd, path)).replace(SLASHES_AT_THE_END, '') as AbsolutePath;
