import {
  absoluteHostPath,
  enterHostDirectory,
  hostPathOf,
  parentHostPath,
  relativeHostPath,
  resolvedKindOf,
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

function notice(stdin: string): string | undefined {
  const read = hookFile(stdin);
  if (read === undefined) return undefined;
  const file = absoluteHostPath(read);
  const root = rootHolding(file);
  if (root === undefined) return undefined;
  enterHostDirectory(root);
  return hookNotice(run(['assess', relativeHostPath(root, file).split('\\').join('/')]).stdout);
}

/** The PostToolUse hook: stdout to print, empty whenever there is nothing to say or anything went wrong. */
export function assessHook(stdin: string): string {
  try {
    const context = notice(stdin);
    return context === undefined ? '' : hookOutput(context);
  } catch {
    return '';
  }
}
