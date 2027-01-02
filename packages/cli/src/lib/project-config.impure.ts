import type { ConfigText } from '@hancrafted/adr';
import { CONFIG_FILE, createConfig, type OlderSections, type ReadAt } from '@hancrafted/config';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import { absoluteFrom } from './absolute-path.pure.ts';
import { OLD_CONFIG_FILE, sectionsFromOldFile } from './old-files.pure.ts';
import { callConfigOf, type sectionsWith, verifySettingsOf } from './project-config.pure.ts';
import type { CallConfig, ConfigCall } from './project-config.types.ts';

async function readOldFile(readAt: ReadAt): Promise<unknown> {
  const file = await readAt(OLD_CONFIG_FILE);
  if (file.kind !== 'text') return undefined;
  try {
    return JSON.parse(file.text);
  } catch {
    return undefined;
  }
}

export async function olderSections(readAt: ReadAt, names: readonly string[]): Promise<OlderSections> {
  return { file: OLD_CONFIG_FILE, values: sectionsFromOldFile(await readOldFile(readAt), names) };
}

export function configTextAt(fs: Fs, cwd: AbsolutePath, file: string = CONFIG_FILE): ConfigText {
  const path = absoluteFrom(cwd, file);
  const content = fs.read(path);
  return { file, path, text: content.kind === 'text' ? content.text : undefined };
}

export async function readCallConfig(
  { fs, cwd, command, named }: ConfigCall,
  sections: ReturnType<typeof sectionsWith>,
): Promise<CallConfig> {
  const config = createConfig(sections);
  const names = ['project', ...sections.map(({ name }) => name)];
  const readUnnamed = async (readAt: ReadAt) => config.read(undefined, readAt, await olderSections(readAt, names));
  const readHere: ReadAt = async (path) => fs.read(absoluteFrom(cwd, path));
  const reading = named === undefined ? await readUnnamed(readHere) : await config.read(named, readHere);
  return callConfigOf(reading, {
    command,
    named,
    configText: configTextAt(fs, cwd, named),
    readVerifySettings: async (readAt) =>
      verifySettingsOf(readAt === undefined || named !== undefined ? reading : await readUnnamed(readAt)),
  });
}
