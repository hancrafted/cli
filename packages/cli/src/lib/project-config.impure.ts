import { join } from 'node:path';

import { createConfig, type OlderSections } from '@hancrafted/config';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import { absoluteFrom } from './absolute-path.pure.ts';
import { OLD_CONFIG_FILE, sectionsFromOldFile } from './old-files.pure.ts';
import { callConfigOf, SECTIONS } from './project-config.pure.ts';
import type { CallConfig, ConfigCall } from './project-config.types.ts';

export function readOldFile(fs: Fs, cwd: AbsolutePath): unknown {
  const file = fs.read(join(cwd, OLD_CONFIG_FILE) as AbsolutePath);
  if (file.kind !== 'text') return undefined;
  try {
    return JSON.parse(file.text);
  } catch {
    return undefined;
  }
}

export function olderSections(fs: Fs, cwd: AbsolutePath, names: readonly string[]): OlderSections {
  return { file: OLD_CONFIG_FILE, values: sectionsFromOldFile(readOldFile(fs, cwd), names) };
}

export async function readCallConfig({ fs, cwd, command, named }: ConfigCall): Promise<CallConfig> {
  const names = SECTIONS.map(({ name }) => name);
  const older = named === undefined ? olderSections(fs, cwd, names) : undefined;
  const readAt = async (path: string) => fs.read(absoluteFrom(cwd, path));
  return callConfigOf(await createConfig(SECTIONS).read(named, readAt, older), command, named);
}
