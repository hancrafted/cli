import { CONFIG_FILE, createConfig, type ReadAt } from '@hancrafted/config';
import type { FsRead } from '@hancrafted/kernel';

import { absoluteFrom } from './absolute-path.pure.ts';
import { callConfigOf, configTextOf, verifySettingsOf } from './project-config.pure.ts';
import type { CallConfig, ConfigCall, Sections } from './project-config.types.ts';

const WAY_OUT_OF_AN_OLD_FILE = 'init';
const NO_FILE: ReadAt = async () => ({ kind: 'missing' });

const isNewConfig = ({ cwd, creatable }: ConfigCall, file: string, content: FsRead | undefined): boolean =>
  absoluteFrom(cwd, file) === creatable && content?.kind === 'missing';

export async function readCallConfig(call: ConfigCall, sections: Sections): Promise<CallConfig> {
  const { fs, cwd, command, named } = call;
  const file = named ?? CONFIG_FILE;
  const config = createConfig(sections);
  const contents = new Map<string, FsRead>();
  const readHere: ReadAt = async (path) => {
    const content = fs.read(absoluteFrom(cwd, path));
    contents.set(path, content);
    return content;
  };
  const found = await config.read(named, readHere, command === WAY_OUT_OF_AN_OLD_FILE ? 'ignored' : 'refused');
  const reading = isNewConfig(call, file, contents.get(file)) ? await config.read(undefined, NO_FILE) : found;
  return callConfigOf(reading, {
    call,
    configText: configTextOf(cwd, named, contents.get(file)),
    readVerifySettings: async (readAt) =>
      verifySettingsOf(readAt === undefined || named !== undefined ? reading : await config.read(undefined, readAt)),
  });
}
