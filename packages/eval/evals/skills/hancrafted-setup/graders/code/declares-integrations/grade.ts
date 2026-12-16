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

const NEEDS_CONFIG = 'the assertion needs config.present or config.absent, lists of integration ids';

interface Wanted {
  readonly present: readonly string[];
  readonly absent: readonly string[];
}

const listProblem = (write: HancraftedCall | undefined, { present, absent }: Wanted): string | undefined => {
  const declared = write === undefined ? [] : flagValues(write, 'integrations');
  const lacking = present.filter((id) => !declared.includes(id));
  const extra = absent.filter((id) => declared.includes(id));
  return firstProblem([
    () => (declared.length === 0 ? 'the init run declares no --integrations=' : undefined),
    () => (lacking.length > 0 ? `the init run leaves out ${lacking.join(', ')}` : undefined),
    () => (extra.length > 0 ? `the init run declares ${extra.join(', ')}` : undefined),
  ]);
};

const grade: Grader = (_output, context) => {
  const wanted = { present: stringListOf(context.config?.present), absent: stringListOf(context.config?.absent) };
  const text = commandsText(context.metadata?.files);
  const write = hancraftedCalls(text ?? '').find((call) => call.subcommand === 'init' && isSetupWrite(call));
  const problem = firstProblem([
    () => (wanted.present.length + wanted.absent.length === 0 ? NEEDS_CONFIG : undefined),
    () => (text === undefined ? `the run wrote no ${COMMANDS_FILE}` : undefined),
    () => (write === undefined ? 'the commands hold no init run that writes' : undefined),
    () => listProblem(write, wanted),
  ]);
  return verdict(problem === undefined, problem ?? `the init run declares ${wanted.present.join(', ')}`);
};

export default grade;
