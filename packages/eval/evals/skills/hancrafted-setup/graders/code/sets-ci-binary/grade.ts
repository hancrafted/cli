import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { isRecord } from '../../../../../harness/guards.pure.ts';
import { firstProblem } from '../../lib/commands.pure.ts';

const CONFIG_FILE = 'harness.config.json';
const NEEDS_CONFIG = 'the assertion needs config.script and config.path, the build script and the binary it writes';

interface CiBinary {
  readonly command: string;
  readonly path: string;
}

const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

const ciBinaryOf = (text: string | undefined): CiBinary => {
  const config = text === undefined ? undefined : parsed(text);
  const binary = isRecord(config) ? config.ciBinary : undefined;
  return isRecord(binary) ? { command: textOf(binary.command), path: textOf(binary.path) } : { command: '', path: '' };
};

const commandProblem = ({ command }: CiBinary, script: string): string | undefined =>
  command.includes(script) && !command.includes('\n')
    ? undefined
    : `ciBinary.command "${command}" is not one line that runs ${script}`;

const grade: Grader = (_output, context) => {
  const script = textOf(context.config?.script);
  const expectedPath = textOf(context.config?.path);
  const binary = ciBinaryOf(context.metadata?.files?.[CONFIG_FILE]);
  const problem = firstProblem([
    () => (script === '' || expectedPath === '' ? NEEDS_CONFIG : undefined),
    () => (binary.command === '' ? `the run left no ciBinary object in a changed ${CONFIG_FILE}` : undefined),
    () => commandProblem(binary, script),
    () => (binary.path === expectedPath ? undefined : `ciBinary.path is "${binary.path}", not ${expectedPath}`),
  ]);
  return verdict(problem === undefined, problem ?? `ciBinary runs "${binary.command}" and names ${binary.path}`);
};

export default grade;
