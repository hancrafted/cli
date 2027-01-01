import type { AbsolutePath, Ports } from '@hancrafted/kernel';

import { under } from '../absolute.pure.ts';
import { CONFIG_FILE, suiteFolder } from './suite-folder.pure.ts';
import type { SuitePlaces } from './suite-folder.types.ts';

export const suiteFolderIn = (fs: Ports['fs'], places: SuitePlaces, suite: string): AbsolutePath =>
  suiteFolder(places, suite, (folder) => fs.kindOf(under(folder, CONFIG_FILE), true) === 'file');
