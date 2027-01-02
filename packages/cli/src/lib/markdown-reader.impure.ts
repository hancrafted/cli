import { basename, join } from 'node:path';

import { CONFIG_FILE, createConfig, type ReadAt } from '@hancrafted/config';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';
import type { MarkdownConfigs, MarkdownReading } from '@hancrafted/markdown';

import { absoluteFrom } from './absolute-path.pure.ts';
import { markdownFromOldFile, OLD_MARKDOWN_FILE, OLD_MARKDOWN_SECTIONS } from './old-markdown.pure.ts';
import { markdownReadingOf } from './project-config.pure.ts';
import type { Sections } from './project-config.types.ts';

const isOldMarkdownFile = (file: string): boolean => basename(file) === OLD_MARKDOWN_FILE;

async function readOld(file: string, readAt: ReadAt, sections: Sections): Promise<MarkdownReading> {
  const old = await createConfig(OLD_MARKDOWN_SECTIONS).read(file, readAt);
  if (old.kind === 'refused') return { ...markdownReadingOf(old, file), lines: [] };
  const names = OLD_MARKDOWN_SECTIONS.map(({ name }) => name);
  const written = Object.fromEntries(
    Object.entries(old.value).filter(([name, value]) => names.includes(name) && value !== undefined),
  );
  const nothing: ReadAt = () => Promise.resolve({ kind: 'missing' });
  const older = { file, values: { markdown: markdownFromOldFile(written) } };
  return {
    ...markdownReadingOf(await createConfig(sections).read(undefined, nothing, older), file),
    lines: [],
  };
}

interface MarkdownReader extends Pick<MarkdownConfigs, 'fileIn' | 'read'> {
  readonly readOldOf: (named: string | undefined) => Promise<MarkdownReading | undefined>;
}

export function markdownReader(fs: Fs, cwd: AbsolutePath, sections: Sections): MarkdownReader {
  const readAt: ReadAt = async (path) => fs.read(absoluteFrom(cwd, path));
  const isFile = (path: string): boolean => fs.kindOf(absoluteFrom(cwd, path), true) === 'file';
  return {
    fileIn: (folder) => [CONFIG_FILE, OLD_MARKDOWN_FILE].find((name) => isFile(join(folder, name))),
    read: async (file) =>
      isOldMarkdownFile(file)
        ? readOld(file, readAt, sections)
        : markdownReadingOf(await createConfig(sections).read(file, readAt), file),
    readOldOf: async (named = OLD_MARKDOWN_FILE) =>
      isOldMarkdownFile(named) && isFile(named) ? readOld(named, readAt, sections) : undefined,
  };
}
