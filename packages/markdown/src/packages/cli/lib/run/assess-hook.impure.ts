import {
  absoluteHostPath,
  hostPathOf,
  parentHostPath,
  relativeHostPath,
  resolvedKindOf,
  useHostBase,
} from '../../../foundation/lib/platform/node-host.impure.ts';
import { hookFile, hookNotice, hookOutput } from './assess-hook.pure.ts';
import { run } from './invocation-run.impure.ts';

const CONFIG_NAME = 'markdown-harness.config.yaml';

function rootHolding(file: string): string | undefined {
  let directory = parentHostPath(file);
  for (;;) {
    if (resolvedKindOf(hostPathOf(directory, [CONFIG_NAME])) === 'file') return directory;
    const parent = parentHostPath(directory);
    if (parent === directory) return undefined;
    directory = parent;
  }
}

function notice(stdin: string, cwd: string): string | undefined {
  useHostBase(cwd);
  const read = hookFile(stdin);
  if (read === undefined) return undefined;
  const file = absoluteHostPath(read);
  const root = rootHolding(file);
  if (root === undefined) return undefined;
  return hookNotice(run(['assess', relativeHostPath(root, file).split('\\').join('/')], root).stdout);
}

export function assessHook(stdin: string, cwd: string): string {
  try {
    const context = notice(stdin, cwd);
    return context === undefined ? '' : hookOutput(context);
  } catch {
    return '';
  }
}
