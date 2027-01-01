import type { AbsolutePath, Ports } from '@hancrafted/kernel';

import { under } from '../absolute.pure.ts';
import { suiteFolder } from './suite-folder.pure.ts';

export const CONFIG_FILE = 'promptfooconfig.yaml';

export const suiteFolderIn = (fs: Ports['fs'], repo: AbsolutePath, suite: string): AbsolutePath =>
  suiteFolder(repo, suite, (folder) => fs.kindOf(under(folder, CONFIG_FILE), true) === 'file');
