import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import {
  COMMANDS_FILE,
  commandsText,
  firstProblem,
  flagValues,
  type HancraftedCall,
  hancraftedCalls,
  isSetupWrite,
  stringListOf,
} from '../../lib/commands.pure.ts';

const NEEDS_CONFIG = 'the assertion needs config.subcommand and config.paths, the paths the run must keep';

const forcing = (writes: readonly HancraftedCall[]): string | undefined => {
  const forced = writes.find((call) => call.bare.has('force') || call.valued.has('force'));
  return forced === undefined ? undefined : `a run that should only keep forces: ${forced.line}`;
};

const keeping = (last: HancraftedCall | undefined, paths: readonly string[]): string | undefined => {
  const kept = last === undefined ? [] : flagValues(last, 'keep');
  const missing = paths.filter((path) => !kept.includes(path));
  return missing.length === 0 ? undefined : `${last?.line ?? 'the last run'} keeps no ${missing.join(', ')}`;
};

const subcommandOf = (value: unknown): string => (typeof value === 'string' ? value : '');

const grade: Grader = (_output, context) => {
  const subcommand = subcommandOf(context.config?.subcommand);
  const paths = stringListOf(context.config?.paths);
  const text = commandsText(context.metadata?.files);
  const writes = hancraftedCalls(text ?? '').filter((call) => call.subcommand === subcommand && isSetupWrite(call));
  const problem = firstProblem([
    () => (subcommand === '' || paths.length === 0 ? NEEDS_CONFIG : undefined),
    () => (text === undefined ? `the run wrote no ${COMMANDS_FILE}` : undefined),
    () => (writes.length === 0 ? `the commands hold no ${subcommand} run that writes` : undefined),
    () => forcing(writes),
    () => keeping(writes.at(-1), paths),
  ]);
  return verdict(problem === undefined, problem ?? `the last ${subcommand} run keeps ${paths.join(', ')}`);
};

export default grade;
