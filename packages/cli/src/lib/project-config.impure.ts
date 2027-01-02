import { join } from 'node:path';

import type { ConfigText } from '@hancrafted/adr';
import { CONFIG_FILE, createConfig, type OlderSections } from '@hancrafted/config';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import { absoluteFrom } from './absolute-path.pure.ts';
import { markdownReader } from './markdown-reader.impure.ts';
import { OLD_CONFIG_FILE, sectionsFromOldFile } from './old-files.pure.ts';
import { callConfigOf } from './project-config.pure.ts';
import type { CallConfig, ConfigCall, Sections } from './project-config.types.ts';

function readOldFile(fs: Fs, cwd: AbsolutePath): unknown {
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

export function configTextAt(fs: Fs, cwd: AbsolutePath, file: string = CONFIG_FILE): ConfigText {
  const path = absoluteFrom(cwd, file);
  const content = fs.read(path);
  return { file, path, text: content.kind === 'text' ? content.text : undefined };
}

const mayBeOld = ({ refusal, markdown }: CallConfig, named: string | undefined): boolean =>
  named !== undefined || (refusal.length === 0 && markdown?.settings === undefined);

async function markdownCall(call: CallConfig, { fs, cwd, named }: ConfigCall, sections: Sections): Promise<CallConfig> {
  const old = mayBeOld(call, named) ? await markdownReader(fs, cwd, sections).readOldOf(named) : undefined;
  const markdown = old ?? call.markdown;
  return { ...call, markdown, refusal: markdown?.lines ?? [] };
}

export async function readCallConfig(asked: ConfigCall, sections: Sections): Promise<CallConfig> {
  const { fs, cwd, command, named } = asked;
  const names = sections.map(({ name }) => name);
  const older = named === undefined ? olderSections(fs, cwd, names) : undefined;
  const readAt = async (path: string) => fs.read(absoluteFrom(cwd, path));
  const reading = await createConfig(sections).read(named, readAt, older);
  const call = callConfigOf(reading, { named, configText: configTextAt(fs, cwd, named) });
  return command === 'markdown' ? markdownCall(call, asked, sections) : call;
}
