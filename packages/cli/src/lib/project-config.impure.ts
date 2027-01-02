import type { ConfigText } from '@hancrafted/adr';
import { CONFIG_FILE, createConfig, type ReadAt } from '@hancrafted/config';
import type { AbsolutePath, Fs } from '@hancrafted/kernel';

import { absoluteFrom } from './absolute-path.pure.ts';
import { callConfigOf, verifySettingsOf } from './project-config.pure.ts';
import type { CallConfig, ConfigCall, Sections } from './project-config.types.ts';

const WAY_OUT_OF_AN_OLD_FILE = 'init';

export function configTextAt(fs: Fs, cwd: AbsolutePath, file: string = CONFIG_FILE): ConfigText {
  const path = absoluteFrom(cwd, file);
  const content = fs.read(path);
  return { file, path, text: content.kind === 'text' ? content.text : undefined };
}

export async function readCallConfig(call: ConfigCall, sections: Sections): Promise<CallConfig> {
  const { fs, cwd, command, named } = call;
  const config = createConfig(sections);
  const readHere: ReadAt = async (path) => fs.read(absoluteFrom(cwd, path));
  const reading = await config.read(named, readHere, command === WAY_OUT_OF_AN_OLD_FILE ? 'ignored' : 'refused');
  return callConfigOf(reading, {
    call,
    configText: configTextAt(fs, cwd, named),
    readVerifySettings: async (readAt) =>
      verifySettingsOf(readAt === undefined || named !== undefined ? reading : await config.read(undefined, readAt)),
  });
}
