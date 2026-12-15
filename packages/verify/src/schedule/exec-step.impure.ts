import { delimiter, join } from 'node:path';
import type { AbsolutePath, Lease } from '@hancrafted/kernel';
import { parseVitestReport } from '../budget/budget.pure.ts';
import { testArgs } from '../budget/load.pure.ts';
import { hookIndex } from '../facts/git-facts.pure.ts';
import type { Step, StepRun, VitestJsonReport } from '../plan/plan.types.ts';
import type { RunContext } from './schedule.types.ts';

type ExecContext = Pick<RunContext, 'ports' | 'root'>;

const TIMEOUT_SCALE_VARIABLE = 'HANCRAFTED_TIMEOUT_SCALE';
const OUTPUTS_RETRY_PREFIX = '⚠ outputs retry:';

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

function missingOutputs(step: Step, { ports, root }: ExecContext): string[] {
  return (step.outputs ?? []).filter((output) => ports.fs.kindOf(join(root, output) as AbsolutePath, true) !== 'file');
}

function withOutputsChecked(step: Step, run: StepRun, context: ExecContext): StepRun {
  if (run.code !== 0) return run;
  const missing = missingOutputs(step, context);
  if (missing.length === 0) return run;
  const lines = missing.map((output) => `${step.name} exited 0 but left no ${output}, a file it declares in outputs\n`);
  return { ...run, code: 1, output: `${run.output}${lines.join('')}` };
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

export async function execStep(step: Step, lease: Lease, context: ExecContext): Promise<StepRun> {
  const first = await runOnce(step, lease, context);
  const missing = first.code === 0 ? missingOutputs(step, context) : [];
  if (missing.length === 0) return first;
  const warning = `${OUTPUTS_RETRY_PREFIX} ${step.name} exited 0 but left no ${missing.join(', ')}; ran it once more`;
  const second = withOutputsChecked(step, await runOnce(step, lease, context), context);
  return { ...second, milliseconds: first.milliseconds + second.milliseconds, warning };
}
