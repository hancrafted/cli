import { MODULE_SET } from '../../module-set.ts';
import { moduleScopedArgv } from '../argv/module-flags.pure.ts';
import { parseArgv } from '../argv/parse-argv.pure.ts';
import { DEFAULT_CONFIG, DEFAULT_ROOT } from '../argv/usage.pure.ts';
import { moduleCommands } from '../run/module-answers.pure.ts';

const EACH_COMMANDS: readonly string[] = ['check', 'audit'];

export function eachRefusal(rest: readonly string[]): string | undefined {
  const parsed = parseArgv(
    [...moduleScopedArgv(rest), '--root', DEFAULT_ROOT, '--config', DEFAULT_CONFIG],
    moduleCommands(MODULE_SET),
  );
  if (parsed.kind === 'refused') return parsed.reason;
  const { command, paths } = parsed.invocation;
  if (!EACH_COMMANDS.includes(command)) return `--each runs check or audit, not ${command}`;
  return paths === undefined ? undefined : '--each takes no path: each folder is checked whole';
}
