import { isAbsolute, join } from 'node:path';
import type { AbsolutePath, Ports } from '@hancrafted/kernel';
import type { TreeState } from '../detect/tree.types.ts';
import type { Action } from '../plan/plan.types.ts';
import { plannedPaths } from './planned-paths.pure.ts';

type RollbackPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;

type Restore = () => Promise<void>;

type Prior =
  | { path: string; kind: 'missing' }
  | { path: string; kind: 'text'; text: string }
  | { path: string; kind: 'kept' };

async function git(ports: RollbackPorts, cwd: AbsolutePath, args: string[]): Promise<string> {
  const environment = ports.machine.baseEnvironment();
  const result = await ports.proc.run({ command: 'git', args, cwd, environment, output: 'capture' });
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

function putBack(ports: RollbackPorts, cwd: AbsolutePath, priors: readonly Prior[]): void {
  for (const prior of priors) {
    const absolute = join(cwd, prior.path) as AbsolutePath;
    if (prior.kind === 'missing') ports.fs.remove(absolute);
    if (prior.kind === 'text') ports.fs.write(absolute, prior.text);
  }
}

function emptyFolder(ports: RollbackPorts, cwd: AbsolutePath): Restore {
  return async () => {
    for (const entry of ports.fs.list(cwd) ?? []) ports.fs.remove(join(cwd, entry.name) as AbsolutePath);
  };
}

async function cleanRepository(ports: RollbackPorts, cwd: AbsolutePath, actions: readonly Action[]): Promise<Restore> {
  const { fs } = ports;
  const priors = plannedPaths(actions).map((path) => priorOf(ports, cwd, path));
  const before = new Set(await untracked(ports, cwd));
  const gitPath = (await git(ports, cwd, ['rev-parse', '--git-path', 'config'])).trim();
  const configPath = (isAbsolute(gitPath) ? gitPath : join(cwd, gitPath)) as AbsolutePath;
  const config = fs.read(configPath);
  return async () => {
    if (config.kind === 'text') fs.write(configPath, config.text);
    for (const entry of await untracked(ports, cwd)) {
      if (!before.has(entry)) fs.remove(join(cwd, entry) as AbsolutePath);
    }
    putBack(ports, cwd, priors);
    const changed = entries(await git(ports, cwd, ['diff', '--name-only', '--relative', '-z']));
    if (changed.length > 0) await git(ports, cwd, ['checkout', '--', ...changed]);
  };
}

interface Plan {
  tree: TreeState;
  actions: readonly Action[];
}

export async function checkpoint(ports: RollbackPorts, cwd: AbsolutePath, plan: Plan): Promise<Restore> {
  return plan.tree.kind === 'repository' ? cleanRepository(ports, cwd, plan.actions) : emptyFolder(ports, cwd);
}
