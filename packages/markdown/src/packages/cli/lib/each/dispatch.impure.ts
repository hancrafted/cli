import { moduleScopedArgv } from '../argv/module-flags.pure.ts';
import { usageRefusal } from '../argv/usage.pure.ts';
import { run } from '../run/invocation-run.impure.ts';
import { eachArgv } from './each-argv.pure.ts';
import { runEach } from './each-run.impure.ts';
import type { EachTermination } from './each.types.ts';

const CANNOT_REPORT = 2;

export function dispatch(argv: readonly string[], cwd: string): EachTermination {
  const each = eachArgv(argv);
  if (each.kind === 'refused') return { stdout: '', stderr: usageRefusal(each.reason), code: CANNOT_REPORT };
  if (each.kind === 'each') return runEach(moduleScopedArgv(each.rest), each.folder, cwd);
  return run(moduleScopedArgv(argv), cwd);
}
