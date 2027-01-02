import { join } from 'node:path';

import type { AbsolutePath, LeaseOwner, Outcome, SlotRequest } from '@hancrafted/kernel';

import { readConfig } from '../facts/config.impure.ts';
import { changesSinceBase, gitCommonDir } from '../facts/git-facts.impure.ts';
import { errorText } from '../lib/error-text.pure.ts';
import { InvalidCall } from '../lib/invalid-call.pure.ts';
import type { VerifyConfig } from '../plan/plan.types.ts';
import { cpuRequest } from '../schedule/cpu-request.pure.ts';
import { loweredMinimumNote } from '../schedule/step-report.pure.ts';
import { cacheDirectory, invocation, RUNNER_CONFIG, verdictOf } from './invocation.pure.ts';
import type { MutationMode } from './invocation.types.ts';
import type { MutationContext } from './mutation.types.ts';

async function mergeBaseOf(config: VerifyConfig, context: MutationContext): Promise<string | null> {
  const { ports, cwd } = context;
  return (await changesSinceBase(ports, cwd, { baseBranch: config.baseBranch })).mergeBase;
}

const requestOf = ({ ports, stepSizes }: MutationContext): SlotRequest =>
  cpuRequest('test', 'other', { cores: ports.machine.cores, stepSizes: stepSizes?.() });

async function runFallow(args: string[], context: MutationContext): Promise<number> {
  const { ports, pool, cwd, io } = context;
  const launcher = ports.proc.which('fallow', cwd);
  if (launcher === undefined) throw new Error('fallow is not installed: run npm install');
  const commonDir = await gitCommonDir(ports, cwd);
  const cache = cacheDirectory(commonDir, ports.machine.continuousIntegration);
  if (cache !== null) ports.fs.makeDirectory(cache as AbsolutePath, false);
  const owner: LeaseOwner = { repo: commonDir ?? cwd, worktree: cwd, label: 'mutation' };
  const lease = await pool.acquire(requestOf(context), owner);
  const note = loweredMinimumNote(owner.label, lease);
  try {
    if (note !== undefined) io.out(note);
    const environment = ports.machine.baseEnvironment({
      ...(cache === null ? {} : { FALLOW_CACHE_DIR: cache }),
      ...lease.environment,
    });
    const result = await ports.proc.run({ command: launcher, args, cwd, environment, output: 'inherit' });
    return result.code ?? 1;
  } finally {
    lease.release();
  }
}

async function execute(mode: MutationMode, context: MutationContext): Promise<Outcome> {
  const { ports, cwd, io } = context;
  const config = await readConfig(context);
  const run = invocation(mode, config.mutation, {
    mergeBase: mode === 'advisory' ? await mergeBaseOf(config, context) : null,
    hasRunnerConfig: ports.fs.kindOf(join(cwd, RUNNER_CONFIG) as AbsolutePath, true) === 'file',
  });
  for (const note of run.notes) io.out(`${note}\n`);
  const { outcome, line } = verdictOf(mode, config.mutation, await runFallow(run.args, context));
  io.out(`${line}\n`);
  return outcome;
}

function outcomeOfFailure(error: unknown): Outcome {
  return error instanceof InvalidCall ? 'invalidCall' : 'environmentFailed';
}

export async function runMutation(gate: boolean, context: MutationContext): Promise<Outcome> {
  const mode: MutationMode = gate ? 'gate' : 'advisory';
  try {
    return await execute(mode, context);
  } catch (error) {
    context.io.err(`✖ mutation${mode === 'advisory' ? ' (advisory): not run' : ' gate'}: ${errorText(error)}\n`);
    return mode === 'advisory' ? 'succeeded' : outcomeOfFailure(error);
  }
}
