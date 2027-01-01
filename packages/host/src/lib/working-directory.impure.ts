import { realpathSync } from 'node:fs';

import type { AbsolutePath } from '@hancrafted/kernel';

import { longWorkingDirectory } from './working-directory.pure.ts';

export const workingDirectory = (): AbsolutePath =>
  longWorkingDirectory(process.cwd(), { platform: process.platform, expand: realpathSync.native });
