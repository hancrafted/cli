import { join } from 'node:path';

import { CONFIG_FILE, createConfig } from '@hancrafted/config';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import type { MarkdownConfigs } from '@hancrafted/markdown';

import { absoluteFrom } from './absolute-path.pure.ts';
import { markdownReadingIn, markdownReadingOf } from './project-config.pure.ts';
import type { Sections } from './project-config.types.ts';

export function markdownReader(fs: Fs, cwd: AbsolutePath, sections: Sections): Omit<MarkdownConfigs, 'ofCall'> {
  const config = createConfig(sections);
  return {
    fileIn: (folder) =>
      fs.kindOf(absoluteFrom(cwd, join(folder, CONFIG_FILE)), true) === 'file' ? CONFIG_FILE : undefined,
    read: async (file) =>
      markdownReadingOf(await config.read(file, async (path) => fs.read(absoluteFrom(cwd, path))), file),
    readIn: async (folder) => {
      const file = `${folder}/${CONFIG_FILE}`;
      const content = fs.read(absoluteFrom(cwd, file));
      const reading =
        content.kind === 'missing'
          ? await config.read(undefined, async (path) => fs.read(absoluteFrom(cwd, join(folder, path))))
          : await config.read(file, async () => content);
      return markdownReadingIn(reading, file);
    },
  };
}
