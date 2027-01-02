import {
  absoluteHostPath,
  hostPathOf,
  parentHostPath,
  relativeHostPath,
  useHostBase,
} from '../../../foundation/lib/platform/node-host.impure.ts';
import { hookFile, hookNotice, hookOutput } from './assess-hook.pure.ts';
import type { MarkdownConfigs } from './config-reading.types.ts';
import { run } from './invocation-run.impure.ts';

interface ConfiguredRoot {
  readonly root: string;
  readonly config: string;
}

function rootHolding(file: string, fileIn: MarkdownConfigs['fileIn']): ConfiguredRoot | undefined {
  let directory = parentHostPath(file);
  for (;;) {
    const config = fileIn(directory);
    if (config !== undefined) return { root: directory, config: hostPathOf(directory, [config]) };
    const parent = parentHostPath(directory);
    if (parent === directory) return undefined;
    directory = parent;
  }
}

async function notice(stdin: string, cwd: string, configs: MarkdownConfigs): Promise<string | undefined> {
  useHostBase(cwd);
  const read = hookFile(stdin);
  if (read === undefined) return undefined;
  const file = absoluteHostPath(read);
  const found = rootHolding(file, configs.fileIn);
  if (found === undefined) return undefined;
  const { root, config } = found;
  const reading = await configs.read(config);
  return hookNotice(run(['assess', relativeHostPath(root, file).split('\\').join('/')], root, reading).stdout);
}

export async function assessHook(stdin: string, cwd: string, configs: MarkdownConfigs): Promise<string> {
  try {
    const context = await notice(stdin, cwd, configs);
    return context === undefined ? '' : hookOutput(context);
  } catch {
    return '';
  }
}
