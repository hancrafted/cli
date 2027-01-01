import { delimiter, join } from 'node:path';

import type { AbsolutePath, Lease } from '@hancrafted/kernel';

import { parseVitestReport } from '../budget/budget.pure.ts';
import { testArgs } from '../budget/load.pure.ts';
import { hookIndex } from '../facts/git-facts.pure.ts';
import type { Step, StepRun, VitestJsonReport } from '../plan/plan.types.ts';
import type { OutputProblem, RunContext, StepResult } from './schedule.types.ts';

type ExecContext = Pick<RunContext, 'ports' | 'root'>;

const TIMEOUT_SCALE_VARIABLE = 'HANCRAFTED_TIMEOUT_SCALE';
const OUTPUTS_RETRY_PREFIX = '⚠ outputs retry:';
const TIMESTAMP_SLACK_MILLISECONDS = 2_000;

const PROBLEM_TEXT: Record<
  OutputProblem['reason'],
  { brief: (output: string) => string; line: (output: string) => string }
> = {
  missing: {
    brief: (output) => `left no ${output}`,
    line: (output) => `left no ${output}, a file it declares in outputs`,
  },
  stale: {
    brief: (output) => `left ${output} from before it started`,
    line: (output) => `left ${output} from before it started, a file it declares in outputs`,
  },
  directory: {
    brief: (output) => `left ${output} as a directory`,
    line: (output) => `left ${output}, a path it declares in outputs, and ${output} is a directory, not a file`,
  },
};

function readReport({ ports }: ExecContext, file: AbsolutePath): VitestJsonReport | undefined {
  const text = ports.fs.read(file);
  return text.kind === 'text' ? parseVitestReport(text.text) : undefined;
}

function binPath(context: ExecContext): string {
  const inherited = context.ports.machine.variables.PATH ?? '';
  return `${join(context.root, 'node_modules', '.bin')}${delimiter}${inherited}`;
}

function reportSlot({ ports }: ExecContext, step: Step): { directory: AbsolutePath; file: AbsolutePath } | undefined {
  if (step.test?.suite !== 'fast') return undefined;
  const directory = ports.fs.makeTemporaryDirectory('harness-verify-');
  return { directory, file: join(directory, 'report.json') as AbsolutePath };
}

function stepEnvironment(step: Step, lease: Lease, context: ExecContext) {
  const { machine } = context.ports;
  return machine.baseEnvironment({
    PATH: binPath(context),
    [TIMEOUT_SCALE_VARIABLE]: String(lease.timeoutScale),
    ...lease.environment,
    ...(step.beforeSnapshot === true ? hookIndex(machine.variables) : {}),
  });
}

function problemOf(output: string, since: number, { ports, root }: ExecContext): OutputProblem | undefined {
  const path = join(root, output) as AbsolutePath;
  const kind = ports.fs.kindOf(path, true);
  if (kind === 'directory') return { output, reason: 'directory' };
  if (kind !== 'file') return { output, reason: 'missing' };
  const modified = ports.fs.modifiedAt(path) ?? 0;
  return modified + TIMESTAMP_SLACK_MILLISECONDS < since ? { output, reason: 'stale' } : undefined;
}

export function outputProblems({ step, run }: StepResult, since: number, context: ExecContext): OutputProblem[] {
  if (run.code !== 0) return [];
  return (step.outputs ?? []).flatMap((output) => problemOf(output, since, context) ?? []);
}

export function failedOnOutputs(step: Step, run: StepRun, problems: readonly OutputProblem[]): StepRun {
  if (problems.length === 0) return run;
  const lines = problems.map(
    ({ output, reason }) => `${step.name} exited 0 but ${PROBLEM_TEXT[reason].line(output)}\n`,
  );
  return { ...run, code: 1, output: `${run.output}${lines.join('')}` };
}

function retryWarning(step: Step, problems: readonly OutputProblem[]): string {
  const briefs = problems.map(({ output, reason }) => PROBLEM_TEXT[reason].brief(output));
  return `${OUTPUTS_RETRY_PREFIX} ${step.name} exited 0 but ${briefs.join(', ')}; ran it once more`;
}

async function runOnce(step: Step, lease: Lease, context: ExecContext): Promise<StepRun> {
  const { fs, proc, clock } = context.ports;
  const slot = reportSlot(context, step);
  const reportFile = slot?.file;
  const extra = step.test === undefined ? [] : testArgs(lease, reportFile);
  const started = clock.now();
  try {
    const result = await proc.run({
      command: step.command,
      args: [...step.args, ...extra],
      cwd: context.root,
      environment: stepEnvironment(step, lease, context),
      output: 'capture',
    });
    const run: StepRun = {
      code: result.code ?? 1,
      output: result.stdout + result.stderr,
      milliseconds: clock.now() - started,
      timeoutScale: lease.timeoutScale,
    };
    if (reportFile !== undefined) run.report = readReport(context, reportFile);
    return run;
  } finally {
    if (slot !== undefined) fs.remove(slot.directory);
  }
}

async function runChecked(step: Step, lease: Lease, context: ExecContext) {
  const started = context.ports.clock.now();
  const run = await runOnce(step, lease, context);
  return { run, problems: outputProblems({ step, run }, started, context) };
}

export async function rerunStep(
  { step, problems }: { step: Step; problems: readonly OutputProblem[] },
  lease: Lease,
  context: ExecContext,
): Promise<StepRun> {
  const second = await runChecked(step, lease, context);
  return { ...failedOnOutputs(step, second.run, second.problems), warning: retryWarning(step, problems) };
}

export async function execStep(step: Step, lease: Lease, context: ExecContext): Promise<StepRun> {
  const first = await runChecked(step, lease, context);
  if (first.problems.length === 0) return first.run;
  const second = await rerunStep({ step, problems: first.problems }, lease, context);
  return { ...second, milliseconds: first.run.milliseconds + second.milliseconds };
}
