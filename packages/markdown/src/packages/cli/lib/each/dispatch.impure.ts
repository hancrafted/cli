import type { HandedConfig } from '../../../foundation/lib/config/handed-config.types.ts';
import { moduleScopedArgv } from '../argv/module-flags.pure.ts';
import { usageRefusal } from '../argv/usage.pure.ts';
import { CANNOT_REPORT } from '../run/exit-codes.pure.ts';
import { run } from '../run/invocation-run.impure.ts';
import { eachArgv } from './each-argv.pure.ts';
import { eachRefusal } from './each-refusal.impure.ts';
import { runEach } from './each-run.impure.ts';
import type { EachTermination } from './each.types.ts';

const refusal = (reason: string): EachTermination => ({
  stdout: '',
  stderr: usageRefusal(reason),
  code: CANNOT_REPORT,
});

export function dispatch(argv: readonly string[], cwd: string, handed?: HandedConfig): EachTermination {
  const each = eachArgv(argv);
  if (each.kind === 'refused') return refusal(each.reason);
  if (each.kind === 'whole') return run(moduleScopedArgv(argv), cwd, handed);

  const reason = eachRefusal(each.rest);
  return reason === undefined ? runEach(moduleScopedArgv(each.rest), each.folder, cwd) : refusal(reason);
}
