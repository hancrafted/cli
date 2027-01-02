import { moduleScopedArgv } from '../argv/module-flags.pure.ts';
import { DEFAULT_CONFIG, usageRefusal } from '../argv/usage.pure.ts';
import type { MarkdownConfigs, MarkdownReading } from '../run/config-reading.types.ts';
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

const WITHOUT_CONFIG: MarkdownReading = {
  file: DEFAULT_CONFIG,
  faults: [{ code: 'CONFIG_NOT_FOUND', location: DEFAULT_CONFIG }],
  lines: [],
};

export async function dispatch(
  argv: readonly string[],
  cwd: string,
  configs: MarkdownConfigs,
): Promise<EachTermination> {
  const each = eachArgv(argv);
  if (each.kind === 'refused') return refusal(each.reason);
  if (each.kind === 'whole') return run(moduleScopedArgv(argv), cwd, configs.ofCall ?? WITHOUT_CONFIG);

  const reason = eachRefusal(each.rest);
  return reason === undefined ? runEach(moduleScopedArgv(each.rest), each.folder, { cwd, configs }) : refusal(reason);
}
