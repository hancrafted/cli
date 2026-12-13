import { join } from 'node:path';
import type { AbsolutePath, ExitCode, Io, LeaseOwner, Ports, SlotPool } from '@hancrafted/kernel';
import { gitCommonDir, readChanges } from '../facts/git-facts.impure.ts';
import { readConfig } from '../facts/config.impure.ts';
import type { VerifyConfig } from '../plan/plan.types.ts';
import { cacheDirectory, invocation, outcome, RUNNER_CONFIG, type MutationMode } from './invocation.pure.ts';

export type MutationPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

export interface MutationContext {
  readonly ports: MutationPorts;
  readonly pool: SlotPool;
  readonly cwd: AbsolutePath;
  readonly io: Io;
}

async function mergeBaseOf(config: VerifyConfig, context: MutationContext): Promise<string | null> {
  const { ports, cwd } = context;
  const changes = await readChanges(ports, { name: 'push', cwd, baseBranch: config.baseBranch, pushStdin: '' });
  return changes.mergeBase ?? null;
}

async function runFallow(args: string[], context: MutationContext): Promise<number> {
  const { ports, pool, cwd } = context;
  const launcher = ports.proc.which('fallow', cwd);
  if (launcher === undefined) throw new Error('fallow is not installed: run npm install');
  const cache = cacheDirectory(await gitCommonDir(ports, cwd), Boolean(ports.machine.variables.CI));
  if (cache !== null) ports.fs.makeDirectory(cache as AbsolutePath, false);
  const available = Math.max(ports.machine.cores - 1, 1);
  const owner: LeaseOwner = { repo: cwd, worktree: cwd, label: 'mutation' };
  const lease = await pool.acquire({ kind: 'cpu', minimum: Math.min(2, available), maximum: available }, owner);
  try {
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

async function execute(mode: MutationMode, context: MutationContext): Promise<ExitCode> {
  const { ports, cwd, io } = context;
  const config = await readConfig(ports, cwd);
  const run = invocation(mode, config.mutation, {
    mergeBase: mode === 'advisory' ? await mergeBaseOf(config, context) : null,
    hasRunnerConfig: ports.fs.kindOf(join(cwd, RUNNER_CONFIG) as AbsolutePath, true) === 'file',
  });
  for (const note of run.notes) io.out(`${note}\n`);
  const result = outcome(mode, config.mutation, await runFallow(run.args, context));
  io.out(`${result.line}\n`);
  return result.code === 0 ? 0 : 1;
}

export async function runMutation(gate: boolean, context: MutationContext): Promise<ExitCode> {
  const mode: MutationMode = gate ? 'gate' : 'advisory';
  try {
    return await execute(mode, context);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    context.io.err(`✖ mutation${mode === 'advisory' ? ' (advisory): not run' : ' gate'}: ${message}\n`);
    return mode === 'advisory' ? 0 : 1;
  }
}
