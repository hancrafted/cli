import { isAbsolute, join } from 'node:path';
import type { AbsolutePath, Ports, ProcessResult } from '@hancrafted/kernel';
import type { TreeState } from '../detect/tree.types.ts';
import type { Action } from '../plan/plan.types.ts';
import { plannedPaths } from './planned-paths.pure.ts';

type RollbackPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

type Restore = () => Promise<void>;

type Prior =
  | { path: string; kind: 'missing' }
  | { path: string; kind: 'text'; text: string }
  | { path: string; kind: 'kept' };

async function gitResult(ports: RollbackPorts, cwd: AbsolutePath, args: string[]): Promise<ProcessResult> {
  const environment = ports.machine.baseEnvironment();
  return ports.proc.run({ command: 'git', args, cwd, environment, output: 'capture' });
}

async function git(ports: RollbackPorts, cwd: AbsolutePath, args: string[]): Promise<string> {
  const result = await gitResult(ports, cwd, args);
  if (result.code !== 0) throw new Error(`git ${args.join(' ')} exited with code ${result.code ?? 'null'}`);
  return result.stdout;
}

const entries = (output: string): string[] => output.split('\0').filter((entry) => entry !== '');

const untracked = async (ports: RollbackPorts, cwd: AbsolutePath): Promise<string[]> =>
  entries(await git(ports, cwd, ['ls-files', '--others', '--directory', '-z']));

function priorOf(ports: RollbackPorts, cwd: AbsolutePath, path: string): Prior {
  const absolute = join(cwd, path) as AbsolutePath;
  const kind = ports.fs.kindOf(absolute, false);
  if (kind === undefined) return { path, kind: 'missing' };
  if (kind !== 'file') return { path, kind: 'kept' };
  const read = ports.fs.read(absolute);
  if (read.kind !== 'text') throw new Error(`cannot read ${path} to keep a copy before init changes it`);
  return { path, kind: 'text', text: read.text };
}

function isRestored(ports: RollbackPorts, cwd: AbsolutePath, prior: Prior): boolean {
  const absolute = join(cwd, prior.path) as AbsolutePath;
  if (prior.kind === 'kept') return true;
  if (prior.kind === 'missing') return ports.fs.kindOf(absolute, false) === undefined;
  const read = ports.fs.kindOf(absolute, false) === 'file' ? ports.fs.read(absolute) : undefined;
  return read?.kind === 'text' && read.text === prior.text;
}

function succeeded(step: () => void): boolean {
  try {
    step();
    return true;
  } catch {
    return false;
  }
}

function putBack(ports: RollbackPorts, cwd: AbsolutePath, prior: Prior): void {
  const absolute = join(cwd, prior.path) as AbsolutePath;
  if (prior.kind === 'missing') ports.fs.remove(absolute);
  if (prior.kind === 'text') ports.fs.write(absolute, prior.text);
}

async function gitConfigKept(ports: RollbackPorts, cwd: AbsolutePath): Promise<() => void> {
  const result = await gitResult(ports, cwd, ['rev-parse', '--git-path', 'config']);
  if (result.code !== 0) return () => undefined;
  const gitPath = result.stdout.trim();
  const configPath = (isAbsolute(gitPath) ? gitPath : join(cwd, gitPath)) as AbsolutePath;
  const config = ports.fs.read(configPath);
  return () => {
    if (config.kind === 'text') ports.fs.write(configPath, config.text);
  };
}

function emptyFolder(ports: RollbackPorts, cwd: AbsolutePath): Restore {
  return async () => {
    for (const entry of ports.fs.list(cwd) ?? []) ports.fs.remove(join(cwd, entry.name) as AbsolutePath);
  };
}

async function leftOver(
  ports: RollbackPorts,
  cwd: AbsolutePath,
  { priors, before }: { priors: readonly Prior[]; before: ReadonlySet<string> },
): Promise<string[]> {
  const added = (await untracked(ports, cwd)).filter((entry) => !before.has(entry));
  const changed = entries(await git(ports, cwd, ['diff', '--name-only', '--relative', '-z']));
  const unrestored = priors.filter((prior) => !isRestored(ports, cwd, prior)).map(({ path }) => path);
  return [...new Set([...unrestored, ...added, ...changed])].sort();
}

async function cleanRepository(ports: RollbackPorts, cwd: AbsolutePath, actions: readonly Action[]): Promise<Restore> {
  const priors = plannedPaths(actions).map((path) => priorOf(ports, cwd, path));
  const before = new Set(await untracked(ports, cwd));
  return async () => {
    for (const entry of await untracked(ports, cwd)) {
      if (!before.has(entry)) succeeded(() => ports.fs.remove(join(cwd, entry) as AbsolutePath));
    }
    for (const prior of priors.filter((candidate) => !isRestored(ports, cwd, candidate))) {
      succeeded(() => putBack(ports, cwd, prior));
    }
    const changed = entries(await git(ports, cwd, ['diff', '--name-only', '--relative', '-z']));
    if (changed.length > 0) await gitResult(ports, cwd, ['checkout', '--', ...changed]);
    const left = await leftOver(ports, cwd, { priors, before });
    if (left.length > 0) throw new Error(`these paths could not be put back: ${left.join(', ')}`);
  };
}

interface Plan {
  tree: TreeState;
  actions: readonly Action[];
}

export async function checkpoint(ports: RollbackPorts, cwd: AbsolutePath, plan: Plan): Promise<Restore> {
  const restoreConfig = await gitConfigKept(ports, cwd);
  const restoreFiles =
    plan.tree.kind === 'repository' ? await cleanRepository(ports, cwd, plan.actions) : emptyFolder(ports, cwd);
  return async () => {
    restoreConfig();
    await restoreFiles();
  };
}
